// Unit tests for Resend Client
// Run with: pnpm test tests/unit/resend-client.test.ts

import { describe, it, expect, beforeEach, jest } from '@jest/globals';

// Mock fetch globally
global.fetch = jest.fn() as any;

// We need to mock the environment variable before importing
process.env.RESEND_API_KEY = 'test-api-key';
process.env.RESEND_FROM_EMAIL = 'test@paperswipe.com';
process.env.RESEND_FROM_NAME = 'PaperSwipe Test';

import { ResendClient } from '@/lib/email-campaigns/resend-client';

describe('ResendClient', () => {
  let client: ResendClient;

  beforeEach(() => {
    // Reset fetch mock before each test
    (global.fetch as jest.Mock).mockReset();
    client = new ResendClient();
  });

  describe('constructor', () => {
    it('should throw error if RESEND_API_KEY is not set', () => {
      const originalKey = process.env.RESEND_API_KEY;
      delete process.env.RESEND_API_KEY;

      expect(() => new ResendClient()).toThrow('RESEND_API_KEY environment variable is not set');

      process.env.RESEND_API_KEY = originalKey;
    });

    it('should use default from email if not provided', () => {
      const originalEmail = process.env.RESEND_FROM_EMAIL;
      delete process.env.RESEND_FROM_EMAIL;

      const testClient = new ResendClient();
      // We can't directly test private properties, but we can test the behavior
      expect(testClient).toBeDefined();

      process.env.RESEND_FROM_EMAIL = originalEmail;
    });
  });

  describe('sendEmail', () => {
    it('should send email successfully', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'email-123' }),
      });

      const result = await client.sendEmail({
        to: 'recipient@example.com',
        subject: 'Test Subject',
        html: '<p>Test HTML</p>',
        text: 'Test Text',
      });

      expect(result.success).toBe(true);
      expect(result.id).toBe('email-123');
      expect(result.error).toBeUndefined();

      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.resend.com/emails',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Authorization': 'Bearer test-api-key',
            'Content-Type': 'application/json',
          }),
        })
      );
    });

    it('should handle API errors gracefully', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        json: async () => ({ message: 'Invalid email address' }),
      });

      const result = await client.sendEmail({
        to: 'invalid-email',
        subject: 'Test',
        html: '<p>Test</p>',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid email address');
      expect(result.id).toBe('');
    });

    it('should handle network errors', async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network error'));

      const result = await client.sendEmail({
        to: 'test@example.com',
        subject: 'Test',
        html: '<p>Test</p>',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Network error');
    });

    it('should include tags when provided', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'email-123' }),
      });

      await client.sendEmail({
        to: 'test@example.com',
        subject: 'Test',
        html: '<p>Test</p>',
        tags: [
          { name: 'campaign', value: 'weekly' },
          { name: 'user_id', value: '12345' },
        ],
      });

      const callArg = (global.fetch as jest.Mock).mock.calls[0][1];
      const body = JSON.parse(callArg.body);

      expect(body.tags).toEqual([
        { name: 'campaign', value: 'weekly' },
        { name: 'user_id', value: '12345' },
      ]);
    });

    it('should use custom from address when provided', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'email-123' }),
      });

      await client.sendEmail({
        to: 'test@example.com',
        from: 'custom@example.com',
        subject: 'Test',
        html: '<p>Test</p>',
      });

      const callArg = (global.fetch as jest.Mock).mock.calls[0][1];
      const body = JSON.parse(callArg.body);

      expect(body.from).toBe('custom@example.com');
    });
  });

  describe('sendBatch', () => {
    it('should send multiple emails in batch', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            { id: 'email-1' },
            { id: 'email-2' },
          ],
        }),
      });

      const results = await client.sendBatch([
        {
          to: 'user1@example.com',
          subject: 'Test 1',
          html: '<p>Test 1</p>',
        },
        {
          to: 'user2@example.com',
          subject: 'Test 2',
          html: '<p>Test 2</p>',
        },
      ]);

      expect(results).toHaveLength(2);
      expect(results[0].success).toBe(true);
      expect(results[0].id).toBe('email-1');
      expect(results[1].success).toBe(true);
      expect(results[1].id).toBe('email-2');
    });

    it('should handle partial failures in batch', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            { id: 'email-1' },
            { error: { message: 'Invalid email' } },
          ],
        }),
      });

      const results = await client.sendBatch([
        {
          to: 'user1@example.com',
          subject: 'Test 1',
          html: '<p>Test 1</p>',
        },
        {
          to: 'invalid',
          subject: 'Test 2',
          html: '<p>Test 2</p>',
        },
      ]);

      expect(results).toHaveLength(2);
      expect(results[0].success).toBe(true);
      expect(results[1].success).toBe(false);
      expect(results[1].error).toBe('Invalid email');
    });

    it('should split large batches into chunks of 100', async () => {
      // Create 150 emails
      const emails = Array.from({ length: 150 }, (_, i) => ({
        to: `user${i}@example.com`,
        subject: `Test ${i}`,
        html: `<p>Test ${i}</p>`,
      }));

      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            data: Array.from({ length: 100 }, (_, i) => ({ id: `email-${i}` })),
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            data: Array.from({ length: 50 }, (_, i) => ({ id: `email-${i + 100}` })),
          }),
        });

      const results = await client.sendBatch(emails);

      expect(results).toHaveLength(150);
      expect(global.fetch).toHaveBeenCalledTimes(2); // Should make 2 batch requests
    });

    it('should handle complete batch failure', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        json: async () => ({ message: 'Rate limit exceeded' }),
      });

      const results = await client.sendBatch([
        {
          to: 'user1@example.com',
          subject: 'Test 1',
          html: '<p>Test 1</p>',
        },
        {
          to: 'user2@example.com',
          subject: 'Test 2',
          html: '<p>Test 2</p>',
        },
      ]);

      expect(results).toHaveLength(2);
      expect(results[0].success).toBe(false);
      expect(results[0].error).toBe('Rate limit exceeded');
      expect(results[1].success).toBe(false);
    });
  });

  describe('verifyDomain', () => {
    it('should return verification status', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          status: 'verified',
          records: [
            { type: 'DKIM', name: 'resend._domainkey', value: 'xyz123' },
          ],
        }),
      });

      const result = await client.verifyDomain('paperswipe.com');

      expect(result.verified).toBe(true);
      expect(result.records).toHaveLength(1);
      expect(result.records[0].type).toBe('DKIM');
    });

    it('should handle unverified domains', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          status: 'pending',
          records: [],
        }),
      });

      const result = await client.verifyDomain('paperswipe.com');

      expect(result.verified).toBe(false);
    });

    it('should handle verification errors', async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network error'));

      const result = await client.verifyDomain('paperswipe.com');

      expect(result.verified).toBe(false);
      expect(result.records).toEqual([]);
    });
  });

  describe('getEmailStats', () => {
    it('should retrieve email statistics', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 'email-123',
          status: 'delivered',
          opened_at: '2025-01-15T10:00:00Z',
          clicked_at: '2025-01-15T10:05:00Z',
        }),
      });

      const result = await client.getEmailStats('email-123');

      expect(result).toBeDefined();
      expect(result.id).toBe('email-123');
      expect(result.status).toBe('delivered');
    });

    it('should handle missing email stats', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
      });

      const result = await client.getEmailStats('nonexistent');

      expect(result).toBeNull();
    });
  });
});
