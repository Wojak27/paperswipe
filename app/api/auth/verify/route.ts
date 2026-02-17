import { NextRequest, NextResponse } from 'next/server';
import { createClientFromRequest } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClientFromRequest(request);
    const { data: { user }, error } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json(
        { valid: false, user: null },
        { status: 401 }
      );
    }

    return NextResponse.json({
      valid: true,
      user: { id: user.id, email: user.email },
    });
  } catch (error) {
    console.error('Error in /api/auth/verify:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
