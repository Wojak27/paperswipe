import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// POST /api/admin/support/[id]/reply - Reply to a support ticket
export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();

    // User must be authenticated
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { message } = body;

    // Validate required fields
    if (!message) {
      return NextResponse.json(
        { error: 'Missing required field: message' },
        { status: 400 }
      );
    }

    // Check if ticket exists and user has permission
    const { data: ticket, error: ticketError } = await supabase
      .from('support_tickets')
      .select('*')
      .eq('id', params.id)
      .single();

    if (ticketError || !ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    // Check if user is admin or ticket owner
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('user_id', user.id)
      .single();

    const isAdmin = profile?.role === 'admin';
    const isTicketOwner = ticket.user_id === user.id;

    if (!isAdmin && !isTicketOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Create reply
    const { data: reply, error } = await supabase
      .from('support_ticket_replies')
      .insert({
        ticket_id: params.id,
        user_id: user.id,
        message,
        is_staff_reply: isAdmin
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating reply:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Update ticket's updated_at timestamp
    await supabase
      .from('support_tickets')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', params.id);

    // If admin replied, update status to in_progress if it was open
    if (isAdmin && ticket.status === 'open') {
      await supabase
        .from('support_tickets')
        .update({ status: 'in_progress' })
        .eq('id', params.id);
    }

    return NextResponse.json({ reply }, { status: 201 });

  } catch (error) {
    console.error('Error in support reply API:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
