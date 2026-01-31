import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getResendClient } from '@/lib/email-campaigns/resend-client';

export async function POST(request: Request) {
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

    const body = await request.json();
    const { to, subject, html, text } = body;

    if (!to || !subject || !html) {
      return NextResponse.json(
        { error: 'Missing required fields: to, subject, html' },
        { status: 400 }
      );
    }

    const resend = getResendClient();
    const result = await resend.sendEmail({
      to,
      subject,
      html,
      text,
      category: 'transactional',
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Failed to send test email' },
        { status: 500 }
      );
    }

    // Log admin action
    await supabase.from('admin_audit_log').insert({
      admin_user_id: user.id,
      action: 'send_test_email',
      target_table: 'email_logs',
      details: { recipient: to, subject },
    });

    return NextResponse.json({ success: true, messageId: result.id });
  } catch (error) {
    console.error('Error sending test email:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
