import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// GET /api/admin/email/templates - List all templates
export async function GET(request: Request) {
  try {
    const supabase = await createClient();

    // Check if user is admin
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

    // Get query parameters
    const { searchParams } = new URL(request.url);
    const template_type = searchParams.get('type');
    const is_active = searchParams.get('active');

    // Build query
    let query = supabase
      .from('email_templates')
      .select('*')
      .order('created_at', { ascending: false });

    if (template_type) {
      query = query.eq('template_type', template_type);
    }

    if (is_active !== null) {
      query = query.eq('is_active', is_active === 'true');
    }

    const { data: templates, error } = await query;

    if (error) {
      console.error('Error fetching templates:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ templates });

  } catch (error) {
    console.error('Error in templates API:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/admin/email/templates - Create new template
export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    // Check if user is admin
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
    const {
      name,
      subject,
      html_content,
      text_content,
      template_type,
      variables,
      is_active
    } = body;

    // Validate required fields
    if (!name || !subject || !html_content || !template_type) {
      return NextResponse.json(
        { error: 'Missing required fields: name, subject, html_content, template_type' },
        { status: 400 }
      );
    }

    // Create template
    const { data: template, error } = await supabase
      .from('email_templates')
      .insert({
        name,
        subject,
        html_content,
        text_content,
        template_type,
        variables: variables || [],
        is_active: is_active !== undefined ? is_active : true,
        created_by: user.id
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating template:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Log admin action
    await supabase.from('admin_audit_log').insert({
      admin_user_id: user.id,
      action: 'create_email_template',
      target_table: 'email_templates',
      target_id: template.id,
      details: { template_name: name }
    });

    return NextResponse.json({ template }, { status: 201 });

  } catch (error) {
    console.error('Error in templates API:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
