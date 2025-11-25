// API Route for Scheduled Email Campaigns
// Triggered by Vercel Cron Jobs

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { CampaignSender } from '@/lib/email-campaigns/campaign-sender';

// Verify request is from Vercel Cron
function verifyCronRequest(request: NextRequest): boolean {
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    console.warn('CRON_SECRET not set, skipping verification');
    return true; // Allow in development
  }

  return authHeader === `Bearer ${cronSecret}`;
}

export async function GET(request: NextRequest) {
  // Verify this is a legitimate cron request
  if (!verifyCronRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const searchParams = request.nextUrl.searchParams;
  const campaignType = searchParams.get('type') || 'weekly_recommendations';

  console.log(`Cron job triggered for campaign type: ${campaignType}`);

  try {
    const supabase = await createClient();

    // Check if there's already a running execution for this type
    const { data: runningExecutions } = await supabase
      .from('campaign_executions')
      .select('id, campaign_id')
      .eq('status', 'running')
      .limit(1);

    if (runningExecutions && runningExecutions.length > 0) {
      console.log('Campaign already running, skipping');
      return NextResponse.json({
        success: false,
        message: 'Campaign already in progress',
      });
    }

    // Get or create campaign for this type
    let { data: campaign } = await supabase
      .from('email_campaigns')
      .select('id, name')
      .eq('name', `Automated ${campaignType}`)
      .single();

    if (!campaign) {
      // Create campaign if it doesn't exist
      const { data: newCampaign, error: createError } = await supabase
        .from('email_campaigns')
        .insert({
          name: `Automated ${campaignType}`,
          subject: `${campaignType} Campaign`,
          status: 'active',
          from_email: process.env.RESEND_FROM_EMAIL || 'noreply@paperswipe.com',
          from_name: process.env.RESEND_FROM_NAME || 'PaperSwipe',
        })
        .select()
        .single();

      if (createError || !newCampaign) {
        throw new Error(`Failed to create campaign: ${createError?.message}`);
      }

      campaign = newCampaign;
    }

    // Execute the campaign
    if (!campaign) {
      throw new Error('Campaign not found or failed to create');
    }

    const sender = new CampaignSender();
    const stats = await sender.executeCampaign({
      campaignId: campaign.id,
      campaignType: campaignType as any,
      papersPerUser: 10,
      maxUsersPerBatch: 10,
      batchDelayMs: 2000,
    });

    console.log('Campaign execution completed:', stats);

    return NextResponse.json({
      success: true,
      stats,
    });
  } catch (error) {
    console.error('Error executing campaign:', error);

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

// Also support POST for manual triggering
export async function POST(request: NextRequest) {
  return GET(request);
}
