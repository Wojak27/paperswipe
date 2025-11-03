import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, getAllUsers, searchUsersByEmail } from '@/lib/admin';

export const runtime = 'nodejs';

// GET /api/admin/users - List users with pagination and search
export async function GET(request: NextRequest) {
  const adminUserId = await requireAdmin();

  if (!adminUserId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const page = parseInt(searchParams.get('page') || '0');
    const pageSize = parseInt(searchParams.get('pageSize') || '50');
    const search = searchParams.get('search');

    // If search query provided, use search function
    if (search) {
      const users = await searchUsersByEmail(search);
      return NextResponse.json({
        users,
        total: users.length,
        page: 0,
        pageSize: users.length,
        totalPages: 1,
      });
    }

    // Otherwise use pagination
    const result = await getAllUsers(page, pageSize);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Error fetching users:', error);
    return NextResponse.json(
      { error: 'Failed to fetch users' },
      { status: 500 }
    );
  }
}
