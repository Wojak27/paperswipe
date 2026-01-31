import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { CampaignSender } from '@/lib/email-campaigns/campaign-sender';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('user_id', user.id)
      .single();

    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id } = await params;

    // Fetch the campaign
    const { data: campaign, error: campaignError } = await supabase
      .from('email_campaigns')
      .select('*')
      .eq('id', id)
      .single();

    if (campaignError || !campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
    }

    if (campaign.status !== 'draft' && campaign.status !== 'scheduled') {
      return NextResponse.json(
        { error: `Campaign cannot be sent (current status: ${campaign.status})` },
        { status: 400 }
      );
    }

    // Update campaign status to sending
    await supabase
      .from('email_campaigns')
      .update({ status: 'sending', updated_at: new Date().toISOString() })
      .eq('id', id);

    // Determine campaign type from target_audience or default
    const campaignType = campaign.target_audience?.campaign_type || 'weekly_recommendations';

    // Execute the campaign
    const sender = new CampaignSender();
    const stats = await sender.executeCampaign({
      campaignId: id,
      campaignType,
      papersPerUser: 10,
      maxUsersPerBatch: 10,
      batchDelayMs: 2000,
    });

    // Update campaign with final status
    const finalStatus = stats.status === 'completed' ? 'sent' : 'draft';
    await supabase
      .from('email_campaigns')
      .update({
        status: finalStatus,
        sent_at: stats.status === 'completed' ? new Date().toISOString() : null,
        emails_sent: stats.emailsSent,
        recipient_count: stats.usersTargeted,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    // Log admin action
    await supabase.from('admin_audit_log').insert({
      admin_user_id: user.id,
      action: 'send_email_campaign',
      target_table: 'email_campaigns',
      target_id: id,
      details: {
        campaign_name: campaign.name,
        users_targeted: stats.usersTargeted,
        emails_sent: stats.emailsSent,
        emails_failed: stats.emailsFailed,
        status: stats.status,
      },
    });

    return NextResponse.json({
      success: stats.status === 'completed',
      stats: {
        usersTargeted: stats.usersTargeted,
        emailsSent: stats.emailsSent,
        emailsFailed: stats.emailsFailed,
        status: stats.status,
        errorMessage: stats.errorMessage,
      },
    });
  } catch (error) {
    console.error('Error sending campaign:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
