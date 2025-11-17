/**
 * Individual Alert Management
 *
 * PATCH /api/alerts/[id] - Update alert
 * DELETE /api/alerts/[id] - Delete alert
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { AlertConfig } from '../route';

interface UpdateAlertRequest {
  name?: string;
  config?: AlertConfig;
  is_active?: boolean;
}

/**
 * PATCH /api/alerts/[id]
 * Update an existing alert
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();
    const alertId = params.id;

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Parse request body
    const body: UpdateAlertRequest = await request.json();
    const { name, config, is_active } = body;

    // Build update object
    const updates: any = {};
    if (name !== undefined) {
      if (!name.trim()) {
        return NextResponse.json(
          { error: 'Alert name cannot be empty' },
          { status: 400 }
        );
      }
      updates.name = name.trim();
    }
    if (config !== undefined) updates.config = config;
    if (is_active !== undefined) updates.is_active = is_active;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No updates provided' },
        { status: 400 }
      );
    }

    // Update alert (RLS ensures user owns this alert)
    const { data: updatedAlert, error } = await supabase
      .from('scholar_alerts')
      .update(updates)
      .eq('id', alertId)
      .eq('user_id', user.id) // Extra safety check
      .select()
      .single();

    if (error) {
      // Check if it's a tier limit error (when activating)
      if (error.message?.includes('Free tier limited')) {
        return NextResponse.json(
          {
            error: 'Free tier limited to 1 active alert',
            upgrade_required: true,
            hint: 'Disable another alert or upgrade to Pro'
          },
          { status: 403 }
        );
      }

      if (error.code === 'PGRST116') {
        return NextResponse.json(
          { error: 'Alert not found or access denied' },
          { status: 404 }
        );
      }

      console.error(`[Alerts API] Error updating alert ${alertId}:`, error);
      return NextResponse.json(
        { error: 'Failed to update alert' },
        { status: 500 }
      );
    }

    console.log(`[Alerts API] Updated alert ${alertId}`);

    return NextResponse.json({
      alert: updatedAlert,
      message: 'Alert updated successfully'
    });

  } catch (error) {
    console.error('[Alerts API] PATCH error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/alerts/[id]
 * Delete an alert
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();
    const alertId = params.id;

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Delete alert (RLS ensures user owns this alert)
    // Cascade delete will remove associated alert_papers and alert_feed_queue entries
    const { error } = await supabase
      .from('scholar_alerts')
      .delete()
      .eq('id', alertId)
      .eq('user_id', user.id);

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json(
          { error: 'Alert not found or access denied' },
          { status: 404 }
        );
      }

      console.error(`[Alerts API] Error deleting alert ${alertId}:`, error);
      return NextResponse.json(
        { error: 'Failed to delete alert' },
        { status: 500 }
      );
    }

    console.log(`[Alerts API] Deleted alert ${alertId}`);

    return NextResponse.json({
      message: 'Alert deleted successfully'
    });

  } catch (error) {
    console.error('[Alerts API] DELETE error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
