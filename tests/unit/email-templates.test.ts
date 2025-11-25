// Unit tests for Email Templates
// Run with: pnpm test tests/unit/email-templates.test.ts

import { describe, it, expect, beforeEach } from '@jest/globals';
import { EmailTemplates } from '@/lib/email-campaigns/email-templates';
import { PersonalizedRecommendation } from '@/lib/email-campaigns/recommendation-engine';

describe('EmailTemplates', () => {
  let emailTemplates: EmailTemplates;
  let mockRecommendations: PersonalizedRecommendation[];

  beforeEach(() => {
    emailTemplates = new EmailTemplates();

    mockRecommendations = [
      {
        paperId: 'paper-1',
        title: 'Deep Learning for Computer Vision',
        authors: ['John Doe', 'Jane Smith', 'Bob Johnson'],
        abstract: 'This paper presents a novel approach to computer vision...',
        categories: ['cs.CV', 'cs.LG'],
        relevanceReason: 'Matches your interest in deep learning and computer vision',
        keyInsight: 'Introduces a new attention mechanism for object detection',
        relevanceScore: 9,
        arxivUrl: 'https://arxiv.org/abs/2501.01234',
      },
      {
        paperId: 'paper-2',
        title: 'Transformer Models for NLP',
        authors: ['Alice Brown'],
        abstract: 'We explore transformer architectures...',
        categories: ['cs.CL', 'cs.AI'],
        relevanceReason: 'Related to your work on natural language processing',
        keyInsight: 'Achieves state-of-the-art results on multiple benchmarks',
        relevanceScore: 8,
        arxivUrl: 'https://arxiv.org/abs/2501.05678',
      },
    ];
  });

  describe('generateWeeklyRecommendations', () => {
    it('should generate valid HTML and text email', () => {
      const result = emailTemplates.generateWeeklyRecommendations({
        userName: 'Test User',
        userEmail: 'test@example.com',
        recommendations: mockRecommendations,
        unsubscribeUrl: 'https://example.com/unsubscribe',
        preferencesUrl: 'https://example.com/preferences',
      });

      expect(result).toHaveProperty('html');
      expect(result).toHaveProperty('text');
      expect(result).toHaveProperty('subject');

      // Check HTML content
      expect(result.html).toContain('Test User');
      expect(result.html).toContain('Deep Learning for Computer Vision');
      expect(result.html).toContain('Transformer Models for NLP');
      expect(result.html).toContain('John Doe, Jane Smith, Bob Johnson');
      expect(result.html).toContain('Alice Brown');
      expect(result.html).toContain('⭐ Relevance: 9/10');
      expect(result.html).toContain('⭐ Relevance: 8/10');

      // Check text content
      expect(result.text).toContain('Test User');
      expect(result.text).toContain('Deep Learning for Computer Vision');
      expect(result.text).toContain('Relevance: 9/10');

      // Check subject
      expect(result.subject).toContain('Test User');
      expect(result.subject).toContain('2 Papers');
    });

    it('should escape HTML special characters', () => {
      const maliciousRecommendations: PersonalizedRecommendation[] = [
        {
          paperId: 'paper-3',
          title: 'Paper <script>alert("XSS")</script>',
          authors: ['Author & Co.'],
          abstract: 'Abstract with "quotes"',
          categories: ['cs.CV'],
          relevanceReason: 'Reason with <tags>',
          keyInsight: 'Insight with \'single quotes\'',
          relevanceScore: 7,
          arxivUrl: 'https://arxiv.org/abs/2501.09999',
        },
      ];

      const result = emailTemplates.generateWeeklyRecommendations({
        userName: 'Test & User',
        userEmail: 'test@example.com',
        recommendations: maliciousRecommendations,
      });

      // Should not contain unescaped special characters
      expect(result.html).not.toContain('<script>');
      expect(result.html).toContain('&lt;script&gt;');
      expect(result.html).toContain('&amp;');
      expect(result.html).toContain('&quot;');
    });

    it('should handle empty recommendations gracefully', () => {
      const result = emailTemplates.generateWeeklyRecommendations({
        userName: 'Test User',
        userEmail: 'test@example.com',
        recommendations: [],
      });

      expect(result.html).toContain('Test User');
      expect(result.subject).toContain('0 Papers');
    });

    it('should truncate long author lists', () => {
      const manyAuthors: PersonalizedRecommendation[] = [
        {
          ...mockRecommendations[0],
          authors: ['Author 1', 'Author 2', 'Author 3', 'Author 4', 'Author 5'],
        },
      ];

      const result = emailTemplates.generateWeeklyRecommendations({
        userName: 'Test User',
        userEmail: 'test@example.com',
        recommendations: manyAuthors,
      });

      expect(result.html).toContain('Author 1, Author 2, Author 3');
      expect(result.html).toContain('et al.');
    });

    it('should include all required links', () => {
      const result = emailTemplates.generateWeeklyRecommendations({
        userName: 'Test User',
        userEmail: 'test@example.com',
        recommendations: mockRecommendations,
        unsubscribeUrl: 'https://example.com/unsubscribe',
        preferencesUrl: 'https://example.com/preferences',
      });

      expect(result.html).toContain('href="https://arxiv.org/abs/2501.01234"');
      expect(result.html).toContain('href="https://example.com/unsubscribe"');
      expect(result.html).toContain('href="https://example.com/preferences"');
    });
  });

  describe('generateWeeklyDigest', () => {
    it('should generate valid weekly digest email', () => {
      const result = emailTemplates.generateWeeklyDigest({
        userName: 'Test User',
        userEmail: 'test@example.com',
        tipOfTheWeek: {
          title: 'How to Read Research Papers Efficiently',
          content: 'Start with the abstract, then read the introduction and conclusion...',
          category: 'Reading Tips',
        },
        unsubscribeUrl: 'https://example.com/unsubscribe',
        preferencesUrl: 'https://example.com/preferences',
      });

      expect(result).toHaveProperty('html');
      expect(result).toHaveProperty('text');
      expect(result).toHaveProperty('subject');

      expect(result.html).toContain('Test User');
      expect(result.html).toContain('How to Read Research Papers Efficiently');
      expect(result.html).toContain('Reading Tips');
      expect(result.subject).toContain('How to Read Research Papers Efficiently');
    });

    it('should throw error if tipOfTheWeek is missing', () => {
      expect(() => {
        emailTemplates.generateWeeklyDigest({
          userName: 'Test User',
          userEmail: 'test@example.com',
        });
      }).toThrow('tipOfTheWeek is required');
    });
  });

  describe('generateReEngagement', () => {
    it('should generate valid re-engagement email', () => {
      const result = emailTemplates.generateReEngagement({
        userName: 'Test User',
        userEmail: 'test@example.com',
        recommendations: mockRecommendations,
        unsubscribeUrl: 'https://example.com/unsubscribe',
        preferencesUrl: 'https://example.com/preferences',
      });

      expect(result).toHaveProperty('html');
      expect(result).toHaveProperty('text');
      expect(result).toHaveProperty('subject');

      expect(result.html).toContain('We Miss You');
      expect(result.html).toContain('Test User');
      expect(result.subject).toContain('We miss you');
      expect(result.subject).toContain('2 papers waiting');
    });

    it('should only show first 3 papers in preview', () => {
      const manyRecommendations = [
        ...mockRecommendations,
        {
          paperId: 'paper-3',
          title: 'Paper 3',
          authors: ['Author 3'],
          abstract: 'Abstract 3',
          categories: ['cs.AI'],
          relevanceReason: 'Reason 3',
          keyInsight: 'Insight 3',
          relevanceScore: 7,
          arxivUrl: 'https://arxiv.org/abs/2501.03333',
        },
        {
          paperId: 'paper-4',
          title: 'Paper 4',
          authors: ['Author 4'],
          abstract: 'Abstract 4',
          categories: ['cs.AI'],
          relevanceReason: 'Reason 4',
          keyInsight: 'Insight 4',
          relevanceScore: 6,
          arxivUrl: 'https://arxiv.org/abs/2501.04444',
        },
      ];

      const result = emailTemplates.generateReEngagement({
        userName: 'Test User',
        userEmail: 'test@example.com',
        recommendations: manyRecommendations,
      });

      // Should contain first 3 papers
      expect(result.text).toContain('Paper 3');
      // Should NOT contain 4th paper in preview
      expect(result.text).not.toContain('Paper 4');
    });
  });

  describe('HTML email validation', () => {
    it('should generate valid HTML structure', () => {
      const result = emailTemplates.generateWeeklyRecommendations({
        userName: 'Test User',
        userEmail: 'test@example.com',
        recommendations: mockRecommendations,
      });

      // Check for proper HTML structure
      expect(result.html).toMatch(/<!DOCTYPE html>/);
      expect(result.html).toMatch(/<html[^>]*>/);
      expect(result.html).toMatch(/<head>/);
      expect(result.html).toMatch(/<body>/);
      expect(result.html).toMatch(/<\/html>/);

      // Check for responsive meta tag
      expect(result.html).toContain('viewport');
    });

    it('should include email-safe CSS', () => {
      const result = emailTemplates.generateWeeklyRecommendations({
        userName: 'Test User',
        userEmail: 'test@example.com',
        recommendations: mockRecommendations,
      });

      // Should use inline styles (email-safe)
      expect(result.html).toContain('<style>');
      expect(result.html).toContain('font-family:');
      expect(result.html).toContain('max-width:');
    });
  });

  describe('Text email format', () => {
    it('should generate plain text without HTML tags', () => {
      const result = emailTemplates.generateWeeklyRecommendations({
        userName: 'Test User',
        userEmail: 'test@example.com',
        recommendations: mockRecommendations,
      });

      expect(result.text).not.toContain('<html>');
      expect(result.text).not.toContain('<div');
      expect(result.text).not.toContain('</div>');
      expect(result.text).not.toContain('<a href');
    });

    it('should include URLs in plain text', () => {
      const result = emailTemplates.generateWeeklyRecommendations({
        userName: 'Test User',
        userEmail: 'test@example.com',
        recommendations: mockRecommendations,
      });

      expect(result.text).toContain('https://arxiv.org/abs/2501.01234');
      expect(result.text).toContain('https://arxiv.org/abs/2501.05678');
    });
  });
});
