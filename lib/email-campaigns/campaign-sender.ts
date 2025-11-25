// Campaign Sender - Orchestrates the full campaign execution workflow

import { createClient } from '@/lib/supabase/server';
import { UserAnalyzer } from './user-analyzer';
import { RecommendationEngine } from './recommendation-engine';
import { EmailTemplates } from './email-templates';
import { getResendClient } from './resend-client';

export interface CampaignConfig {
  campaignId: string;
  campaignType: 'weekly_recommendations' | 'weekly_digest' | 're_engagement';
  papersPerUser?: number;
  maxUsersPerBatch?: number;
  batchDelayMs?: number;
}

export interface CampaignExecutionStats {
  executionId: string;
  usersTargeted: number;
  emailsQueued: number;
  emailsSent: number;
  emailsFailed: number;
  llmCalls: number;
  llmTokensUsed: number;
  llmCostUsd: number;
  startedAt: Date;
  completedAt?: Date;
  status: 'running' | 'completed' | 'failed';
  errorMessage?: string;
}

export class CampaignSender {
  private supabase;
  private userAnalyzer: UserAnalyzer;
  private recommendationEngine: RecommendationEngine;
  private emailTemplates: EmailTemplates;
  private resendClient;
  private appUrl: string;

  constructor() {
    this.supabase = createClient();
    this.userAnalyzer = new UserAnalyzer();
    this.recommendationEngine = new RecommendationEngine();
    this.emailTemplates = new EmailTemplates();
    this.resendClient = getResendClient();
    this.appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://paperswipe.com';
  }

  // Execute a complete campaign
  async executeCampaign(config: CampaignConfig): Promise<CampaignExecutionStats> {
    const supabase = await this.supabase;

    // Create campaign execution record
    const { data: execution, error: executionError } = await supabase
      .from('campaign_executions')
      .insert({
        campaign_id: config.campaignId,
        status: 'running',
        started_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (executionError || !execution) {
      throw new Error(`Failed to create campaign execution: ${executionError?.message}`);
    }

    const stats: CampaignExecutionStats = {
      executionId: execution.id,
      usersTargeted: 0,
      emailsQueued: 0,
      emailsSent: 0,
      emailsFailed: 0,
      llmCalls: 0,
      llmTokensUsed: 0,
      llmCostUsd: 0,
      startedAt: new Date(execution.started_at),
      status: 'running',
    };

    try {
      // Get target users based on campaign type
      const targetUsers = await this.getTargetUsers(config.campaignType);
      stats.usersTargeted = targetUsers.length;

      console.log(`Campaign ${config.campaignId}: Targeting ${targetUsers.length} users`);

      // Process users in batches
      const batchSize = config.maxUsersPerBatch || 10;
      const delayMs = config.batchDelayMs || 2000;

      for (let i = 0; i < targetUsers.length; i += batchSize) {
        const batch = targetUsers.slice(i, i + batchSize);
        console.log(`Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(targetUsers.length / batchSize)}`);

        try {
          const batchStats = await this.processBatch(batch, config, execution.id);

          stats.emailsQueued += batchStats.queued;
          stats.llmCalls += batchStats.llmCalls;
          stats.llmTokensUsed += batchStats.tokensUsed;
          stats.llmCostUsd += batchStats.cost;

          // Update execution stats in database
          await supabase
            .from('campaign_executions')
            .update({
              users_targeted: stats.usersTargeted,
              emails_queued: stats.emailsQueued,
              llm_calls: stats.llmCalls,
              llm_tokens_used: stats.llmTokensUsed,
              llm_cost_usd: stats.llmCostUsd,
            })
            .eq('id', execution.id);
        } catch (batchError) {
          console.error(`Error processing batch:`, batchError);
          // Continue with next batch
        }

        // Delay between batches to avoid rate limits
        if (i + batchSize < targetUsers.length) {
          await new Promise(resolve => setTimeout(resolve, delayMs));
        }
      }

      // Process the email queue
      const sendStats = await this.processEmailQueue(execution.id);
      stats.emailsSent = sendStats.sent;
      stats.emailsFailed = sendStats.failed;

      // Mark execution as completed
      stats.status = 'completed';
      stats.completedAt = new Date();

      await supabase
        .from('campaign_executions')
        .update({
          status: 'completed',
          completed_at: stats.completedAt.toISOString(),
          emails_sent: stats.emailsSent,
          emails_failed: stats.emailsFailed,
        })
        .eq('id', execution.id);

      console.log(`Campaign ${config.campaignId} completed:`, stats);

      return stats;
    } catch (error) {
      console.error(`Campaign execution failed:`, error);

      stats.status = 'failed';
      stats.errorMessage = error instanceof Error ? error.message : 'Unknown error';
      stats.completedAt = new Date();

      // Update execution record with error
      await supabase
        .from('campaign_executions')
        .update({
          status: 'failed',
          completed_at: stats.completedAt.toISOString(),
          error_message: stats.errorMessage,
        })
        .eq('id', execution.id);

      return stats;
    }
  }

  // Get target users based on campaign type
  private async getTargetUsers(campaignType: string): Promise<any[]> {
    const supabase = await this.supabase;

    // Get users with email preferences enabled
    let query = supabase
      .from('user_email_preferences')
      .select('user_id, auth.users!inner(id, email)');

    switch (campaignType) {
      case 'weekly_recommendations':
        query = query.eq('subscribed_to_recommendations', true);
        break;
      case 'weekly_digest':
        query = query.eq('subscribed_to_newsletters', true);
        break;
      case 're_engagement':
        // For re-engagement, target users who haven't been active in 14+ days
        const fourteenDaysAgo = new Date();
        fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

        // This would require a join with last interaction date
        // For now, we'll get all subscribed users
        query = query.eq('subscribed_to_recommendations', true);
        break;
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching target users:', error);
      return [];
    }

    return data || [];
  }

  // Process a batch of users
  private async processBatch(
    users: any[],
    config: CampaignConfig,
    executionId: string
  ): Promise<{ queued: number; llmCalls: number; tokensUsed: number; cost: number }> {
    const stats = {
      queued: 0,
      llmCalls: 0,
      tokensUsed: 0,
      cost: 0,
    };

    const supabase = await this.supabase;

    for (const userPref of users) {
      try {
        const user = userPref['auth.users'];
        if (!user || !user.email) continue;

        // Generate personalized content based on campaign type
        let emailContent: { html: string; text: string; subject: string } | null = null;

        if (config.campaignType === 'weekly_recommendations') {
          // Analyze user and generate recommendations
          const profile = await this.userAnalyzer.getOrAnalyzeProfile(userPref.user_id);
          stats.llmCalls += 1;
          // Note: tokensUsed and cost are tracked in the recommendation engine
          // stats.tokensUsed += profile.tokensUsed || 0;
          // stats.cost += profile.cost || 0;

          const recommendations = await this.recommendationEngine.generateRecommendations(
            profile,
            config.papersPerUser || 10
          );
          stats.llmCalls += 1;
          stats.tokensUsed += recommendations.tokensUsed;
          stats.cost += recommendations.llmCost;

          if (recommendations.recommendations.length === 0) {
            console.log(`No recommendations for user ${userPref.user_id}, skipping`);
            continue;
          }

          emailContent = this.emailTemplates.generateWeeklyRecommendations({
            userName: user.email?.split('@')[0] || 'there',
            userEmail: user.email,
            recommendations: recommendations.recommendations,
            unsubscribeUrl: `${this.appUrl}/unsubscribe?token=${userPref.user_id}`,
            preferencesUrl: `${this.appUrl}/settings/email`,
          });
        } else if (config.campaignType === 'weekly_digest') {
          // Generate tip of the week (could use LLM for this too)
          emailContent = this.emailTemplates.generateWeeklyDigest({
            userName: 'there',
            userEmail: user.email,
            tipOfTheWeek: {
              title: 'How to Get the Most Out of Research Papers',
              content: 'Focus on the abstract, introduction, and conclusion first. These sections give you the big picture without getting lost in technical details.',
              category: 'Reading Tips',
            },
            unsubscribeUrl: `${this.appUrl}/unsubscribe?token=${userPref.user_id}`,
            preferencesUrl: `${this.appUrl}/settings/email`,
          });
        } else if (config.campaignType === 're_engagement') {
          // Get recommendations for re-engagement
          const profile = await this.userAnalyzer.getOrAnalyzeProfile(userPref.user_id);
          const recommendations = await this.recommendationEngine.generateRecommendations(profile, 5);

          stats.llmCalls += 2;
          stats.tokensUsed += recommendations.tokensUsed;
          stats.cost += recommendations.llmCost;

          emailContent = this.emailTemplates.generateReEngagement({
            userName: user.email?.split('@')[0] || 'there',
            userEmail: user.email,
            recommendations: recommendations.recommendations,
            unsubscribeUrl: `${this.appUrl}/unsubscribe?token=${userPref.user_id}`,
            preferencesUrl: `${this.appUrl}/settings/email`,
          });
        }

        if (!emailContent) continue;

        // Queue the email
        const { error: queueError } = await supabase.from('email_queue').insert({
          campaign_execution_id: executionId,
          user_id: userPref.user_id,
          recipient_email: user.email,
          subject: emailContent.subject,
          html_content: emailContent.html,
          text_content: emailContent.text,
          status: 'pending',
          scheduled_for: new Date().toISOString(),
        });

        if (queueError) {
          console.error(`Error queueing email for user ${userPref.user_id}:`, queueError);
        } else {
          stats.queued += 1;
        }
      } catch (userError) {
        console.error(`Error processing user ${userPref.user_id}:`, userError);
      }
    }

    return stats;
  }

  // Process the email queue and send emails
  private async processEmailQueue(
    executionId: string
  ): Promise<{ sent: number; failed: number }> {
    const supabase = await this.supabase;
    const stats = { sent: 0, failed: 0 };

    // Get pending emails for this execution
    const { data: queuedEmails, error } = await supabase
      .from('email_queue')
      .select('*')
      .eq('campaign_execution_id', executionId)
      .eq('status', 'pending')
      .order('priority', { ascending: false })
      .order('scheduled_for', { ascending: true })
      .limit(100); // Process 100 at a time

    if (error || !queuedEmails) {
      console.error('Error fetching email queue:', error);
      return stats;
    }

    console.log(`Processing ${queuedEmails.length} queued emails`);

    // Send in batches via Resend
    const batchSize = 100; // Resend's batch limit

    for (let i = 0; i < queuedEmails.length; i += batchSize) {
      const batch = queuedEmails.slice(i, i + batchSize);

      const sendRequests = batch.map(email => ({
        to: email.recipient_email,
        subject: email.subject,
        html: email.html_content,
        text: email.text_content,
        tags: [
          { name: 'campaign_execution_id', value: executionId },
          { name: 'user_id', value: email.user_id },
        ],
      }));

      try {
        const results = await this.resendClient.sendBatch(sendRequests);

        // Update email queue with results
        for (let j = 0; j < results.length; j++) {
          const result = results[j];
          const queueItem = batch[j];

          if (result.success) {
            await supabase
              .from('email_queue')
              .update({
                status: 'sent',
                sent_at: new Date().toISOString(),
              })
              .eq('id', queueItem.id);

            // Log to email_logs
            await supabase.from('email_logs').insert({
              user_id: queueItem.user_id,
              recipient_email: queueItem.recipient_email,
              subject: queueItem.subject,
              status: 'sent',
              sent_at: new Date().toISOString(),
              provider_message_id: result.id,
            });

            stats.sent += 1;
          } else {
            // Update retry count
            const newRetryCount = (queueItem.retry_count || 0) + 1;
            const maxRetries = queueItem.max_retries || 3;

            if (newRetryCount >= maxRetries) {
              // Mark as failed
              await supabase
                .from('email_queue')
                .update({
                  status: 'failed',
                  last_error: result.error,
                  retry_count: newRetryCount,
                })
                .eq('id', queueItem.id);

              stats.failed += 1;
            } else {
              // Schedule for retry
              await supabase
                .from('email_queue')
                .update({
                  retry_count: newRetryCount,
                  last_error: result.error,
                  scheduled_for: new Date(Date.now() + 60000 * newRetryCount).toISOString(), // Exponential backoff
                })
                .eq('id', queueItem.id);
            }

            // Log failed attempt
            await supabase.from('email_logs').insert({
              user_id: queueItem.user_id,
              recipient_email: queueItem.recipient_email,
              subject: queueItem.subject,
              status: 'failed',
              error_message: result.error,
            });
          }
        }
      } catch (batchError) {
        console.error('Error sending batch:', batchError);
        stats.failed += batch.length;
      }

      // Rate limiting between batches
      if (i + batchSize < queuedEmails.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    console.log(`Email sending complete: ${stats.sent} sent, ${stats.failed} failed`);
    return stats;
  }

  // Retry failed emails
  async retryFailedEmails(executionId: string): Promise<{ sent: number; failed: number }> {
    const supabase = await this.supabase;

    // Reset failed emails with retries remaining back to pending
    await supabase
      .from('email_queue')
      .update({ status: 'pending' })
      .eq('campaign_execution_id', executionId)
      .eq('status', 'failed')
      .lt('retry_count', 3);

    // Process the queue again
    return this.processEmailQueue(executionId);
  }
}
