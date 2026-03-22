// Email Template System - Generates personalized HTML emails

import { PersonalizedRecommendation } from './recommendation-engine';

export interface EmailTemplateVariables {
  userName: string;
  userEmail: string;
  recommendations?: PersonalizedRecommendation[];
  tipOfTheWeek?: {
    title: string;
    content: string;
    category: string;
  };
  unsubscribeUrl?: string;
  preferencesUrl?: string;
  appUrl?: string;
}

export class EmailTemplates {
  private appUrl: string;

  constructor() {
    this.appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://paperswipe.co';
  }

  // Generate personalized weekly recommendations email
  generateWeeklyRecommendations(
    variables: EmailTemplateVariables
  ): { html: string; text: string; subject: string } {
    const { userName, recommendations = [], unsubscribeUrl, preferencesUrl } = variables;

    const subject = `${userName}'s Weekly Paper Picks - ${recommendations.length} Papers You'll Love`;

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Weekly Paper Recommendations</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
      background-color: #f5f5f5;
    }
    .container {
      background-color: white;
      border-radius: 8px;
      padding: 30px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .header {
      text-align: center;
      margin-bottom: 30px;
      padding-bottom: 20px;
      border-bottom: 2px solid #e0e0e0;
    }
    .header h1 {
      color: #1a1a1a;
      margin: 0 0 10px 0;
      font-size: 28px;
    }
    .header p {
      color: #666;
      margin: 0;
      font-size: 14px;
    }
    .paper {
      margin-bottom: 30px;
      padding: 20px;
      background-color: #fafafa;
      border-radius: 6px;
      border-left: 4px solid #4CAF50;
    }
    .paper-title {
      font-size: 18px;
      font-weight: 600;
      color: #1a1a1a;
      margin: 0 0 10px 0;
    }
    .paper-authors {
      font-size: 14px;
      color: #666;
      margin: 0 0 12px 0;
      font-style: italic;
    }
    .paper-reason {
      font-size: 14px;
      color: #444;
      margin: 0 0 12px 0;
      padding: 12px;
      background-color: #e8f5e9;
      border-radius: 4px;
    }
    .paper-insight {
      font-size: 14px;
      color: #555;
      margin: 0 0 12px 0;
    }
    .paper-categories {
      font-size: 12px;
      color: #888;
      margin: 0 0 12px 0;
    }
    .paper-category {
      display: inline-block;
      background-color: #e0e0e0;
      padding: 2px 8px;
      border-radius: 3px;
      margin-right: 5px;
    }
    .relevance-score {
      font-size: 12px;
      color: #4CAF50;
      font-weight: 600;
      margin-bottom: 12px;
    }
    .cta-button {
      display: inline-block;
      background-color: #4CAF50;
      color: white;
      text-decoration: none;
      padding: 10px 20px;
      border-radius: 5px;
      font-weight: 600;
      font-size: 14px;
      margin-top: 8px;
    }
    .cta-button:hover {
      background-color: #45a049;
    }
    .footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #e0e0e0;
      text-align: center;
      font-size: 12px;
      color: #888;
    }
    .footer a {
      color: #4CAF50;
      text-decoration: none;
    }
    .personalized-badge {
      display: inline-block;
      background-color: #2196F3;
      color: white;
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 11px;
      font-weight: 600;
      margin-bottom: 20px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>📚 Your Weekly Paper Picks</h1>
      <p>Hi ${this.escapeHtml(userName)}, we've curated ${recommendations.length} papers just for you</p>
      <div class="personalized-badge">✨ Personalized using AI</div>
    </div>

    ${recommendations
      .map(
        (paper, index) => `
    <div class="paper">
      <div class="paper-title">${index + 1}. ${this.escapeHtml(paper.title)}</div>
      <div class="paper-authors">${this.escapeHtml(paper.authors.slice(0, 3).join(', '))}${paper.authors.length > 3 ? ' et al.' : ''}</div>

      <div class="relevance-score">⭐ Relevance: ${paper.relevanceScore}/10</div>

      <div class="paper-reason">
        <strong>Why this matches your interests:</strong><br>
        ${this.escapeHtml(paper.relevanceReason)}
      </div>

      <div class="paper-insight">
        <strong>Key Insight:</strong> ${this.escapeHtml(paper.keyInsight)}
      </div>

      <div class="paper-categories">
        ${paper.categories.map(cat => `<span class="paper-category">${this.escapeHtml(cat)}</span>`).join('')}
      </div>

      <a href="${this.escapeHtml(paper.arxivUrl)}" class="cta-button">Read on arXiv →</a>
      <a href="${this.appUrl}/console/deck?highlight=${paper.paperId}" class="cta-button" style="background-color: #2196F3;">View in PaperSwipe →</a>
    </div>
    `
      )
      .join('')}

    <div style="text-align: center; margin: 30px 0;">
      <a href="${this.appUrl}/console/deck" class="cta-button" style="font-size: 16px; padding: 12px 30px;">
        Discover More Papers →
      </a>
    </div>

    <div class="footer">
      <p>You're receiving this because you subscribed to weekly recommendations on PaperSwipe.</p>
      <p>
        <a href="${preferencesUrl || this.appUrl + '/settings/email'}">Manage Preferences</a> ·
        <a href="${unsubscribeUrl || this.appUrl + '/unsubscribe'}">Unsubscribe</a>
      </p>
      <p style="margin-top: 15px; color: #aaa;">
        PaperSwipe - Swipe through research papers<br>
        © ${new Date().getFullYear()} PaperSwipe. All rights reserved.
      </p>
    </div>
  </div>
</body>
</html>
    `.trim();

    const text = `
Your Weekly Paper Picks

Hi ${userName}, we've curated ${recommendations.length} papers just for you:

${recommendations
  .map(
    (paper, index) => `
${index + 1}. ${paper.title}
   By: ${paper.authors.slice(0, 3).join(', ')}${paper.authors.length > 3 ? ' et al.' : ''}
   Relevance: ${paper.relevanceScore}/10

   Why this matches your interests:
   ${paper.relevanceReason}

   Key Insight: ${paper.keyInsight}

   Categories: ${paper.categories.join(', ')}

   Read on arXiv: ${paper.arxivUrl}
   View in PaperSwipe: ${this.appUrl}/console/deck?highlight=${paper.paperId}

`
  )
  .join('\n---\n')}

Discover more papers: ${this.appUrl}/console/deck

---
You're receiving this because you subscribed to weekly recommendations on PaperSwipe.
Manage Preferences: ${preferencesUrl || this.appUrl + '/settings/email'}
Unsubscribe: ${unsubscribeUrl || this.appUrl + '/unsubscribe'}

PaperSwipe © ${new Date().getFullYear()}
    `.trim();

    return { html, text, subject };
  }

  // Generate weekly digest with tip of the week
  generateWeeklyDigest(
    variables: EmailTemplateVariables
  ): { html: string; text: string; subject: string } {
    const { userName, tipOfTheWeek, unsubscribeUrl, preferencesUrl } = variables;

    if (!tipOfTheWeek) {
      throw new Error('tipOfTheWeek is required for weekly digest');
    }

    const subject = `Weekly Research Digest: ${tipOfTheWeek.title}`;

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Weekly Research Digest</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
      background-color: #f5f5f5;
    }
    .container {
      background-color: white;
      border-radius: 8px;
      padding: 30px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .header {
      text-align: center;
      margin-bottom: 30px;
    }
    .header h1 {
      color: #1a1a1a;
      margin: 0 0 10px 0;
      font-size: 28px;
    }
    .category-badge {
      display: inline-block;
      background-color: #FF9800;
      color: white;
      padding: 5px 15px;
      border-radius: 15px;
      font-size: 12px;
      font-weight: 600;
      margin-top: 10px;
    }
    .tip-content {
      background-color: #fff3cd;
      border-left: 4px solid #FF9800;
      padding: 20px;
      border-radius: 6px;
      margin: 30px 0;
    }
    .tip-content h2 {
      color: #1a1a1a;
      margin: 0 0 15px 0;
      font-size: 22px;
    }
    .tip-content p {
      color: #444;
      margin: 0;
      font-size: 15px;
    }
    .cta-button {
      display: inline-block;
      background-color: #FF9800;
      color: white;
      text-decoration: none;
      padding: 12px 30px;
      border-radius: 5px;
      font-weight: 600;
      font-size: 16px;
      margin: 20px 0;
    }
    .footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #e0e0e0;
      text-align: center;
      font-size: 12px;
      color: #888;
    }
    .footer a {
      color: #FF9800;
      text-decoration: none;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>💡 Weekly Research Digest</h1>
      <p>Hi ${this.escapeHtml(userName)}</p>
      <span class="category-badge">${this.escapeHtml(tipOfTheWeek.category)}</span>
    </div>

    <div class="tip-content">
      <h2>${this.escapeHtml(tipOfTheWeek.title)}</h2>
      <p>${this.escapeHtml(tipOfTheWeek.content)}</p>
    </div>

    <div style="text-align: center;">
      <a href="${this.appUrl}/console/deck" class="cta-button">
        Explore Papers →
      </a>
    </div>

    <div class="footer">
      <p>You're receiving this weekly digest from PaperSwipe.</p>
      <p>
        <a href="${preferencesUrl || this.appUrl + '/settings/email'}">Manage Preferences</a> ·
        <a href="${unsubscribeUrl || this.appUrl + '/unsubscribe'}">Unsubscribe</a>
      </p>
      <p style="margin-top: 15px; color: #aaa;">
        PaperSwipe © ${new Date().getFullYear()}
      </p>
    </div>
  </div>
</body>
</html>
    `.trim();

    const text = `
Weekly Research Digest

Hi ${userName},

${tipOfTheWeek.title}
Category: ${tipOfTheWeek.category}

${tipOfTheWeek.content}

Explore more papers: ${this.appUrl}/console/deck

---
You're receiving this weekly digest from PaperSwipe.
Manage Preferences: ${preferencesUrl || this.appUrl + '/settings/email'}
Unsubscribe: ${unsubscribeUrl || this.appUrl + '/unsubscribe'}

PaperSwipe © ${new Date().getFullYear()}
    `.trim();

    return { html, text, subject };
  }

  // Generate re-engagement email for inactive users
  generateReEngagement(
    variables: EmailTemplateVariables
  ): { html: string; text: string; subject: string } {
    const { userName, recommendations = [], unsubscribeUrl, preferencesUrl } = variables;

    const subject = `We miss you! ${recommendations.length} papers waiting for you`;

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>We Miss You!</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
      background-color: #f5f5f5;
    }
    .container {
      background-color: white;
      border-radius: 8px;
      padding: 30px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .header {
      text-align: center;
      margin-bottom: 30px;
    }
    .header h1 {
      color: #1a1a1a;
      margin: 0 0 10px 0;
      font-size: 28px;
    }
    .emoji {
      font-size: 48px;
      margin-bottom: 15px;
    }
    .message {
      text-align: center;
      font-size: 16px;
      color: #555;
      margin-bottom: 30px;
    }
    .paper-preview {
      background-color: #fafafa;
      padding: 15px;
      border-radius: 6px;
      margin-bottom: 15px;
      border-left: 3px solid #9C27B0;
    }
    .paper-preview h3 {
      margin: 0 0 8px 0;
      font-size: 16px;
      color: #1a1a1a;
    }
    .paper-preview p {
      margin: 0;
      font-size: 13px;
      color: #666;
    }
    .cta-button {
      display: inline-block;
      background-color: #9C27B0;
      color: white;
      text-decoration: none;
      padding: 14px 35px;
      border-radius: 5px;
      font-weight: 600;
      font-size: 16px;
      margin: 20px 0;
    }
    .footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #e0e0e0;
      text-align: center;
      font-size: 12px;
      color: #888;
    }
    .footer a {
      color: #9C27B0;
      text-decoration: none;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="emoji">👋</div>
      <h1>We Miss You!</h1>
    </div>

    <div class="message">
      <p>Hi ${this.escapeHtml(userName)},</p>
      <p>It's been a while since you've swiped through papers. We've kept ${recommendations.length} new papers waiting for you based on your interests!</p>
    </div>

    ${recommendations
      .slice(0, 3)
      .map(
        paper => `
    <div class="paper-preview">
      <h3>${this.escapeHtml(paper.title)}</h3>
      <p>${this.escapeHtml(paper.relevanceReason)}</p>
    </div>
    `
      )
      .join('')}

    <div style="text-align: center;">
      <a href="${this.appUrl}/console/deck" class="cta-button">
        Start Swiping Again →
      </a>
    </div>

    <div class="footer">
      <p>
        <a href="${preferencesUrl || this.appUrl + '/settings/email'}">Manage Preferences</a> ·
        <a href="${unsubscribeUrl || this.appUrl + '/unsubscribe'}">Unsubscribe</a>
      </p>
      <p style="margin-top: 15px; color: #aaa;">
        PaperSwipe © ${new Date().getFullYear()}
      </p>
    </div>
  </div>
</body>
</html>
    `.trim();

    const text = `
We Miss You!

Hi ${userName},

It's been a while since you've swiped through papers. We've kept ${recommendations.length} new papers waiting for you based on your interests!

Here are 3 papers you might love:

${recommendations
  .slice(0, 3)
  .map(
    (paper, index) => `
${index + 1}. ${paper.title}
   ${paper.relevanceReason}
`
  )
  .join('\n')}

Start swiping again: ${this.appUrl}/console/deck

---
Manage Preferences: ${preferencesUrl || this.appUrl + '/settings/email'}
Unsubscribe: ${unsubscribeUrl || this.appUrl + '/unsubscribe'}

PaperSwipe © ${new Date().getFullYear()}
    `.trim();

    return { html, text, subject };
  }

  // Helper: Escape HTML to prevent XSS
  private escapeHtml(text: string): string {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    };
    return text.replace(/[&<>"']/g, m => map[m]);
  }
}
