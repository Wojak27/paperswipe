/**
 * Alert Management API
 *
 * Handles CRUD operations for user alerts (keyword, author, category, related_papers)
 * Enforces tier limits: Free = 1 alert, Pro = unlimited
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export interface AlertConfig {
  // Keyword alert
  query?: string;
  categories?: string[];

  // Author alert
  author_name?: string;
  author_id?: string;

  // Related papers alert
  seed_paper_id?: string;
  seed_paper_title?: string;
}

export interface CreateAlertRequest {
  name: string;
  alert_type: 'keyword' | 'author' | 'category' | 'related_papers';
  config: AlertConfig;
}

/**
 * GET /api/alerts
 * List all alerts for the authenticated user
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Fetch user's alerts
    const { data: alerts, error } = await supabase
      .from('scholar_alerts')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[Alerts API] Error fetching alerts:', error);
      return NextResponse.json({ error: 'Failed to fetch alerts' }, { status: 500 });
    }

    return NextResponse.json({ alerts: alerts || [] });

  } catch (error) {
    console.error('[Alerts API] GET error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/alerts
 * Create a new alert
 *
 * Enforces tier limits automatically via database trigger
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Parse request body
    const body: CreateAlertRequest = await request.json();
    const { name, alert_type, config } = body;

    // Validate input
    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: 'Alert name is required' },
        { status: 400 }
      );
    }

    if (!['keyword', 'author', 'category', 'related_papers'].includes(alert_type)) {
      return NextResponse.json(
        { error: 'Invalid alert type' },
        { status: 400 }
      );
    }

    // Validate config based on alert type
    const validationError = validateAlertConfig(alert_type, config);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    // Create alert (database trigger will enforce tier limits)
    const { data: newAlert, error } = await supabase
      .from('scholar_alerts')
      .insert({
        user_id: user.id,
        alert_type,
        name: name.trim(),
        config,
        is_active: true,
      })
      .select()
      .single();

    if (error) {
      // Check if it's a tier limit error
      if (error.message?.includes('Free tier limited')) {
        return NextResponse.json(
          {
            error: 'Free tier limited to 1 active alert',
            upgrade_required: true,
            hint: 'Upgrade to Pro for unlimited alerts'
          },
          { status: 403 }
        );
      }

      console.error('[Alerts API] Error creating alert:', error);
      return NextResponse.json(
        { error: 'Failed to create alert', details: error.message },
        { status: 500 }
      );
    }

    console.log(`[Alerts API] Created ${alert_type} alert "${name}" for user ${user.id}`);

    return NextResponse.json(
      { alert: newAlert, message: 'Alert created successfully' },
      { status: 201 }
    );

  } catch (error) {
    console.error('[Alerts API] POST error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * Validate alert configuration based on type
 */
function validateAlertConfig(
  alertType: string,
  config: AlertConfig
): string | null {
  switch (alertType) {
    case 'keyword':
      if (!config.query || !config.query.trim()) {
        return 'Keyword query is required';
      }
      if (config.categories && !Array.isArray(config.categories)) {
        return 'Categories must be an array';
      }
      break;

    case 'author':
      if (!config.author_name || !config.author_name.trim()) {
        return 'Author name is required';
      }
      break;

    case 'category':
      if (!config.categories || !Array.isArray(config.categories) || config.categories.length === 0) {
        return 'At least one category is required';
      }
      break;

    case 'related_papers':
      if (!config.seed_paper_id || !config.seed_paper_id.trim()) {
        return 'Seed paper ID is required';
      }
      break;

    default:
      return 'Invalid alert type';
  }

  return null;
}
