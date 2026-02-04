import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { Webhook } from 'svix';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ResendWebhookEvent {
  type: string;
  created_at: string;
  data: {
    email_id: string;
    from: string;
    to: string[];
    subject: string;
    created_at: string;
    [key: string]: unknown;
  };
}

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error('[Resend Webhook] RESEND_WEBHOOK_SECRET not configured');
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
  }

  const body = await request.text();

  // Verify webhook signature
  const svixId = request.headers.get('svix-id');
  const svixTimestamp = request.headers.get('svix-timestamp');
  const svixSignature = request.headers.get('svix-signature');

  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json({ error: 'Missing signature headers' }, { status: 400 });
  }

  let event: ResendWebhookEvent;
  try {
    const wh = new Webhook(webhookSecret);
    event = wh.verify(body, {
      'svix-id': svixId,
      'svix-timestamp': svixTimestamp,
      'svix-signature': svixSignature,
    }) as ResendWebhookEvent;
  } catch (err) {
    console.error('[Resend Webhook] Signature verification failed:', err);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const supabase = await createServiceClient();
  const messageId = event.data.email_id;
  const now = new Date().toISOString();

  try {
    switch (event.type) {
      case 'email.delivered': {
        await supabase
          .from('email_logs')
          .update({ status: 'delivered', delivered_at: now })
          .eq('provider_message_id', messageId);
        break;
      }

      case 'email.opened': {
        // Update log
        await supabase
          .from('email_logs')
          .update({ status: 'opened', opened_at: now })
          .eq('provider_message_id', messageId);

        // Increment campaign counter
        const { data: log } = await supabase
          .from('email_logs')
          .select('campaign_id')
          .eq('provider_message_id', messageId)
          .single();

        if (log?.campaign_id) {
          await supabase.rpc('increment_campaign_stat', {
            p_campaign_id: log.campaign_id,
            p_field: 'emails_opened',
          });
        }
        break;
      }

      case 'email.clicked': {
        await supabase
          .from('email_logs')
          .update({ status: 'clicked', clicked_at: now })
          .eq('provider_message_id', messageId);

        const { data: log } = await supabase
          .from('email_logs')
          .select('campaign_id')
          .eq('provider_message_id', messageId)
          .single();

        if (log?.campaign_id) {
          await supabase.rpc('increment_campaign_stat', {
            p_campaign_id: log.campaign_id,
            p_field: 'emails_clicked',
          });
        }
        break;
      }

      case 'email.bounced': {
        await supabase
          .from('email_logs')
          .update({ status: 'bounced', bounced_at: now })
          .eq('provider_message_id', messageId);

        const { data: log } = await supabase
          .from('email_logs')
          .select('campaign_id')
          .eq('provider_message_id', messageId)
          .single();

        if (log?.campaign_id) {
          await supabase.rpc('increment_campaign_stat', {
            p_campaign_id: log.campaign_id,
            p_field: 'emails_bounced',
          });
        }
        break;
      }

      case 'email.complained': {
        // Auto-unsubscribe on spam complaint
        const { data: log } = await supabase
          .from('email_logs')
          .select('campaign_id, user_id')
          .eq('provider_message_id', messageId)
          .single();

        if (log?.user_id) {
          await supabase
            .from('user_email_preferences')
            .update({
              subscribed_to_newsletters: false,
              subscribed_to_recommendations: false,
              subscribed_to_product_updates: false,
              subscribed_to_research_highlights: false,
              unsubscribed_at: now,
              unsubscribe_reason: 'spam complaint',
              updated_at: now,
            })
            .eq('user_id', log.user_id);
        }

        if (log?.campaign_id) {
          await supabase.rpc('increment_campaign_stat', {
            p_campaign_id: log.campaign_id,
            p_field: 'emails_unsubscribed',
          });
        }
        break;
      }

      default:
        console.log(`[Resend Webhook] Unhandled event type: ${event.type}`);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[Resend Webhook] Processing error:', error);
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
}
