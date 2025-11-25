// Resend API Client - Handles email sending via Resend

export interface SendEmailRequest {
  to: string | string[];
  from?: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  tags?: { name: string; value: string }[];
  userId?: string;
  category?: 'auth' | 'transactional' | 'marketing' | 'campaign';
}

export interface SendEmailResponse {
  id: string;
  success: boolean;
  error?: string;
}

export interface BatchEmailRequest {
  emails: SendEmailRequest[];
}

export class ResendClient {
  private apiKey: string;
  private baseUrl = 'https://api.resend.com';
  private fromEmail: string;
  private fromName: string;

  constructor() {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw new Error('RESEND_API_KEY environment variable is not set');
    }

    this.apiKey = apiKey;
    this.fromEmail = process.env.RESEND_FROM_EMAIL || 'noreply@paperswipe.com';
    this.fromName = process.env.RESEND_FROM_NAME || 'PaperSwipe';
  }

  // Send a single email
  async sendEmail(request: SendEmailRequest): Promise<SendEmailResponse> {
    try {
      const response = await fetch(`${this.baseUrl}/emails`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: request.from || `${this.fromName} <${this.fromEmail}>`,
          to: request.to,
          subject: request.subject,
          html: request.html,
          text: request.text,
          reply_to: request.replyTo,
          tags: request.tags,
          headers: {
            'X-Entity-Ref-ID': request.userId ? `user-${request.userId}` : 'system',
            'List-Unsubscribe': '<https://paperswipe.co/unsubscribe>',
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
            'X-Priority': '1',
            'Importance': 'high',
          },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('Resend API error:', data);
        return {
          id: '',
          success: false,
          error: data.message || 'Failed to send email',
        };
      }

      return {
        id: data.id,
        success: true,
      };
    } catch (error) {
      console.error('Error sending email via Resend:', error);
      return {
        id: '',
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  // Send batch emails (up to 100 at a time per Resend limits)
  async sendBatch(requests: SendEmailRequest[]): Promise<SendEmailResponse[]> {
    // Resend has a limit of 100 emails per batch request
    const batchSize = 100;
    const results: SendEmailResponse[] = [];

    for (let i = 0; i < requests.length; i += batchSize) {
      const batch = requests.slice(i, i + batchSize);

      try {
        const response = await fetch(`${this.baseUrl}/emails/batch`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            emails: batch.map(req => ({
              from: req.from || `${this.fromName} <${this.fromEmail}>`,
              to: req.to,
              subject: req.subject,
              html: req.html,
              text: req.text,
              reply_to: req.replyTo,
              tags: req.tags,
            })),
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          console.error('Resend batch API error:', data);
          // Add failed responses for all emails in this batch
          batch.forEach(() => {
            results.push({
              id: '',
              success: false,
              error: data.message || 'Failed to send batch',
            });
          });
          continue;
        }

        // Resend returns an array of {id, error} objects
        if (Array.isArray(data.data)) {
          data.data.forEach((item: any) => {
            results.push({
              id: item.id || '',
              success: !item.error,
              error: item.error?.message,
            });
          });
        }
      } catch (error) {
        console.error('Error sending batch via Resend:', error);
        // Add failed responses for all emails in this batch
        batch.forEach(() => {
          results.push({
            id: '',
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        });
      }

      // Rate limiting: Wait 1 second between batches
      if (i + batchSize < requests.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    return results;
  }

  // Verify domain is set up correctly
  async verifyDomain(domain: string): Promise<{ verified: boolean; records: any[] }> {
    try {
      const response = await fetch(`${this.baseUrl}/domains/${domain}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
        },
      });

      if (!response.ok) {
        console.error('Failed to verify domain');
        return { verified: false, records: [] };
      }

      const data = await response.json();
      return {
        verified: data.status === 'verified',
        records: data.records || [],
      };
    } catch (error) {
      console.error('Error verifying domain:', error);
      return { verified: false, records: [] };
    }
  }

  // Get email delivery statistics
  async getEmailStats(emailId: string): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/emails/${emailId}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
        },
      });

      if (!response.ok) {
        console.error('Failed to get email stats');
        return null;
      }

      return await response.json();
    } catch (error) {
      console.error('Error getting email stats:', error);
      return null;
    }
  }
}

// Singleton instance
let resendClient: ResendClient | null = null;

export function getResendClient(): ResendClient {
  if (!resendClient) {
    resendClient = new ResendClient();
  }
  return resendClient;
}
