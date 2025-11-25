// Integration test for user signup flow
// Tests that all database triggers work correctly
// Run with: pnpm test tests/integration/user-signup.test.ts

import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing Supabase environment variables');
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

describe('User Signup Flow', () => {
  const testEmails: string[] = [];

  afterAll(async () => {
    // Clean up all test users
    console.log(`Cleaning up ${testEmails.length} test users...`);
    for (const email of testEmails) {
      try {
        // Get user by email
        const { data: users } = await supabase.auth.admin.listUsers();
        const user = users?.users.find(u => u.email === email);

        if (user) {
          await supabase.auth.admin.deleteUser(user.id);
        }
      } catch (error) {
        console.error(`Failed to clean up ${email}:`, error);
      }
    }
  });

  it('should create user with profile and email preferences', async () => {
    const testEmail = `test-${Date.now()}@example.com`;
    testEmails.push(testEmail);

    // Create user via Supabase Auth Admin API
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: testEmail,
      password: 'TestPassword123!',
      email_confirm: true,
    });

    expect(authError).toBeNull();
    expect(authData.user).toBeDefined();
    expect(authData.user?.email).toBe(testEmail);

    const userId = authData.user!.id;

    // Wait a moment for triggers to fire
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Check that profile was created
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .single();

    expect(profileError).toBeNull();
    expect(profile).toBeDefined();
    expect(profile?.user_id).toBe(userId);
    expect(profile?.role).toBe('user');
    expect(profile?.subscription_tier).toBe('free');

    // Check that email preferences were created
    const { data: prefs, error: prefsError } = await supabase
      .from('user_email_preferences')
      .select('*')
      .eq('user_id', userId)
      .single();

    expect(prefsError).toBeNull();
    expect(prefs).toBeDefined();
    expect(prefs?.user_id).toBe(userId);
    expect(prefs?.subscribed_to_recommendations).toBe(true);
    expect(prefs?.subscribed_to_newsletters).toBe(true);
  });

  it('should grant admin role to whitelisted emails', async () => {
    const adminEmail = `admin-test-${Date.now()}@example.com`;
    testEmails.push(adminEmail);

    // Add email to admin whitelist
    const { error: insertError } = await supabase
      .from('admin_emails')
      .insert({
        email: adminEmail,
        notes: 'Test admin',
      });

    expect(insertError).toBeNull();

    // Create user
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: adminEmail,
      password: 'TestPassword123!',
      email_confirm: true,
    });

    expect(authError).toBeNull();
    expect(authData.user).toBeDefined();

    const userId = authData.user!.id;

    // Wait for triggers
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Check that user has admin role
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role')
      .eq('user_id', userId)
      .single();

    expect(profileError).toBeNull();
    expect(profile?.role).toBe('admin');

    // Clean up admin_emails entry
    await supabase.from('admin_emails').delete().eq('email', adminEmail);
  });

  it('should handle duplicate signups gracefully', async () => {
    const testEmail = `duplicate-${Date.now()}@example.com`;
    testEmails.push(testEmail);

    // Create user first time
    const { data: firstUser, error: firstError } = await supabase.auth.admin.createUser({
      email: testEmail,
      password: 'TestPassword123!',
      email_confirm: true,
    });

    expect(firstError).toBeNull();
    expect(firstUser.user).toBeDefined();

    await new Promise(resolve => setTimeout(resolve, 1000));

    // Try to create same user again (should fail at auth level, not trigger level)
    const { error: secondError } = await supabase.auth.admin.createUser({
      email: testEmail,
      password: 'DifferentPassword123!',
      email_confirm: true,
    });

    // Should get an error from Supabase Auth (user already exists)
    expect(secondError).toBeDefined();

    // But profile should still be intact
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', firstUser.user!.id)
      .single();

    expect(profileError).toBeNull();
    expect(profile).toBeDefined();
  });

  it('should have only one profile per user', async () => {
    const testEmail = `single-profile-${Date.now()}@example.com`;
    testEmails.push(testEmail);

    // Create user
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: testEmail,
      password: 'TestPassword123!',
      email_confirm: true,
    });

    expect(authError).toBeNull();
    const userId = authData.user!.id;

    await new Promise(resolve => setTimeout(resolve, 1000));

    // Count profiles for this user
    const { data: profiles, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', userId);

    expect(profileError).toBeNull();
    expect(profiles).toBeDefined();
    expect(profiles?.length).toBe(1);
  });

  it('should create all required tables during signup', async () => {
    const testEmail = `complete-${Date.now()}@example.com`;
    testEmails.push(testEmail);

    const { data: authData } = await supabase.auth.admin.createUser({
      email: testEmail,
      password: 'TestPassword123!',
      email_confirm: true,
    });

    const userId = authData.user!.id;
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Check all expected records exist
    const checks = await Promise.all([
      supabase.from('profiles').select('user_id').eq('user_id', userId).single(),
      supabase.from('user_email_preferences').select('user_id').eq('user_id', userId).single(),
    ]);

    // All should succeed
    checks.forEach((check, index) => {
      expect(check.error).toBeNull();
      expect(check.data).toBeDefined();
    });
  });
});

describe('Database Schema Validation', () => {
  it('should have all required tables', async () => {
    const requiredTables = [
      'profiles',
      'user_email_preferences',
      'user_interest_profiles',
      'email_campaigns',
      'email_templates',
      'email_logs',
      'email_queue',
      'campaign_executions',
      'admin_emails',
    ];

    for (const table of requiredTables) {
      const { error } = await supabase.from(table).select('*').limit(0);
      expect(error).toBeNull();
    }
  });

  it('should have correct profile columns', async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('user_id, display_name, role, subscription_tier, created_at')
      .limit(1);

    expect(error).toBeNull();
  });
});
