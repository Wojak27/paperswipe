'use client';

import { useEffect, useState } from 'react';
import { Mail, Send, FileText, BarChart, Plus, Play, TestTube, Eye, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';

interface Campaign {
  id: string;
  name: string;
  subject: string;
  status: string;
  scheduled_at: string | null;
  sent_at: string | null;
  emails_sent: number;
  emails_delivered: number;
  emails_opened: number;
  emails_clicked: number;
  emails_bounced: number;
  recipient_count: number;
  target_audience: Record<string, any>;
  from_email: string;
  from_name: string;
  notes: string | null;
  created_at: string;
}

interface Template {
  id: string;
  name: string;
  subject: string;
  html_content: string;
  text_content: string | null;
  template_type: string;
  variables: string[];
  is_active: boolean;
  created_at: string;
}

export default function EmailAdminPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'campaigns' | 'templates'>('campaigns');
  const { showToast } = useToast();

  // Dialog states
  const [showCreateCampaign, setShowCreateCampaign] = useState(false);
  const [showCreateTemplate, setShowCreateTemplate] = useState(false);
  const [showTestEmail, setShowTestEmail] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [sendingCampaignId, setSendingCampaignId] = useState<string | null>(null);

  // Test email state
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testEmailSubject, setTestEmailSubject] = useState('');
  const [testEmailHtml, setTestEmailHtml] = useState('');
  const [sendingTest, setSendingTest] = useState(false);

  // Campaign form state
  const [campaignForm, setCampaignForm] = useState({
    name: '',
    subject: '',
    campaign_type: 'weekly_recommendations',
    template_id: '',
    from_email: 'noreply@paperswipe.com',
    from_name: 'PaperSwipe',
    notes: '',
  });
  const [creatingCampaign, setCreatingCampaign] = useState(false);

  // Template form state
  const [templateForm, setTemplateForm] = useState({
    name: '',
    subject: '',
    template_type: 'campaign',
    html_content: '',
    text_content: '',
    is_active: true,
  });
  const [creatingTemplate, setCreatingTemplate] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [campaignsRes, templatesRes] = await Promise.all([
        fetch('/api/admin/email/campaigns'),
        fetch('/api/admin/email/templates'),
      ]);

      if (campaignsRes.ok) {
        const data = await campaignsRes.json();
        setCampaigns(data.campaigns || []);
      }

      if (templatesRes.ok) {
        const data = await templatesRes.json();
        setTemplates(data.templates || []);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCampaign = async () => {
    if (!campaignForm.name || !campaignForm.subject) {
      showToast({ message: 'Name and subject are required', type: 'error' });
      return;
    }

    setCreatingCampaign(true);
    try {
      const res = await fetch('/api/admin/email/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: campaignForm.name,
          subject: campaignForm.subject,
          template_id: campaignForm.template_id || undefined,
          from_email: campaignForm.from_email,
          from_name: campaignForm.from_name,
          target_audience: { campaign_type: campaignForm.campaign_type },
          notes: campaignForm.notes || undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to create campaign');
      }

      showToast({ message: 'Campaign created successfully', type: 'success' });
      setShowCreateCampaign(false);
      setCampaignForm({
        name: '', subject: '', campaign_type: 'weekly_recommendations',
        template_id: '', from_email: 'noreply@paperswipe.com', from_name: 'PaperSwipe', notes: '',
      });
      fetchData();
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    } finally {
      setCreatingCampaign(false);
    }
  };

  const handleCreateTemplate = async () => {
    if (!templateForm.name || !templateForm.subject || !templateForm.html_content) {
      showToast({ message: 'Name, subject, and HTML content are required', type: 'error' });
      return;
    }

    setCreatingTemplate(true);
    try {
      const res = await fetch('/api/admin/email/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: templateForm.name,
          subject: templateForm.subject,
          template_type: templateForm.template_type,
          html_content: templateForm.html_content,
          text_content: templateForm.text_content || undefined,
          is_active: templateForm.is_active,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to create template');
      }

      showToast({ message: 'Template created successfully', type: 'success' });
      setShowCreateTemplate(false);
      setTemplateForm({
        name: '', subject: '', template_type: 'campaign',
        html_content: '', text_content: '', is_active: true,
      });
      fetchData();
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    } finally {
      setCreatingTemplate(false);
    }
  };

  const handleSendTest = async () => {
    if (!testEmailTo || !testEmailSubject || !testEmailHtml) {
      showToast({ message: 'All fields are required', type: 'error' });
      return;
    }

    setSendingTest(true);
    try {
      const res = await fetch('/api/admin/email/send-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: testEmailTo,
          subject: testEmailSubject,
          html: testEmailHtml,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to send test email');
      }

      showToast({ message: `Test email sent to ${testEmailTo}`, type: 'success' });
      setShowTestEmail(false);
      setTestEmailTo('');
      setTestEmailSubject('');
      setTestEmailHtml('');
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendCampaign = async (campaignId: string, campaignName: string) => {
    if (!confirm(`Are you sure you want to send the campaign "${campaignName}"? This will email all targeted users.`)) {
      return;
    }

    setSendingCampaignId(campaignId);
    try {
      const res = await fetch(`/api/admin/email/campaigns/${campaignId}/send`, {
        method: 'POST',
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to send campaign');
      }

      showToast({
        message: `Campaign sent — Targeted: ${data.stats.usersTargeted}, Sent: ${data.stats.emailsSent}, Failed: ${data.stats.emailsFailed}`,
        type: 'success',
      });
      fetchData();
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    } finally {
      setSendingCampaignId(null);
    }
  };

  const openTestEmailForCampaign = (campaign: Campaign) => {
    setTestEmailSubject(campaign.subject);
    setTestEmailHtml(`<html><body><h1>${campaign.name}</h1><p>Subject: ${campaign.subject}</p><p>This is a test send for campaign preview.</p></body></html>`);
    setShowTestEmail(true);
  };

  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      draft: 'bg-gray-100 text-gray-700',
      scheduled: 'bg-blue-100 text-blue-700',
      sending: 'bg-yellow-100 text-yellow-700',
      sent: 'bg-green-100 text-green-700',
      cancelled: 'bg-red-100 text-red-700',
    };

    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${colors[status] || 'bg-gray-100 text-gray-700'}`}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleString();
  };

  const formatEngagement = (campaign: Campaign) => {
    if (campaign.emails_sent === 0) return 'No sends yet';
    const openRate = ((campaign.emails_opened / campaign.emails_sent) * 100).toFixed(1);
    const clickRate = ((campaign.emails_clicked / campaign.emails_sent) * 100).toFixed(1);
    return `${openRate}% open, ${clickRate}% click`;
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">Email Management</h2>
          <p className="text-muted-foreground mt-2">
            Manage email campaigns, templates, and track engagement
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setShowTestEmail(true)} variant="outline" size="sm">
            <TestTube className="h-4 w-4 mr-2" />
            Send Test Email
          </Button>
          <Button onClick={() => setShowCreateCampaign(true)}>
            <Plus className="h-4 w-4 mr-2" />
            New Campaign
          </Button>
          <Button onClick={() => setShowCreateTemplate(true)} variant="outline">
            <Plus className="h-4 w-4 mr-2" />
            New Template
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard title="Total Campaigns" value={campaigns.length} icon={<Mail className="h-5 w-5" />} />
        <StatCard title="Sent Campaigns" value={campaigns.filter(c => c.status === 'sent').length} icon={<Send className="h-5 w-5" />} />
        <StatCard title="Templates" value={templates.length} icon={<FileText className="h-5 w-5" />} />
        <StatCard title="Active Templates" value={templates.filter(t => t.is_active).length} icon={<BarChart className="h-5 w-5" />} />
      </div>

      {/* Tabs */}
      <div className="border-b border-border">
        <div className="flex gap-6">
          <button
            onClick={() => setActiveTab('campaigns')}
            className={`pb-3 px-1 border-b-2 transition-colors ${
              activeTab === 'campaigns'
                ? 'border-primary text-primary font-medium'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Campaigns ({campaigns.length})
          </button>
          <button
            onClick={() => setActiveTab('templates')}
            className={`pb-3 px-1 border-b-2 transition-colors ${
              activeTab === 'templates'
                ? 'border-primary text-primary font-medium'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Templates ({templates.length})
          </button>
        </div>
      </div>

      {/* Content */}
      {activeTab === 'campaigns' ? (
        <div className="space-y-4">
          {campaigns.length === 0 ? (
            <div className="text-center py-12 border border-border rounded-lg">
              <Mail className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No campaigns yet</h3>
              <p className="text-muted-foreground mb-4">Create your first email campaign to get started</p>
              <Button onClick={() => setShowCreateCampaign(true)}>Create Campaign</Button>
            </div>
          ) : (
            <div className="space-y-3">
              {campaigns.map((campaign) => (
                <div key={campaign.id} className="border border-border rounded-lg p-6 hover:border-primary/50 transition-colors">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-lg font-semibold">{campaign.name}</h3>
                        {getStatusBadge(campaign.status)}
                      </div>
                      <p className="text-sm text-muted-foreground mb-1">
                        <strong>Subject:</strong> {campaign.subject}
                      </p>
                      {campaign.notes && (
                        <p className="text-sm text-muted-foreground">
                          <strong>Notes:</strong> {campaign.notes}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openTestEmailForCampaign(campaign)}
                      >
                        <TestTube className="h-3 w-3 mr-1" />
                        Test
                      </Button>
                      {(campaign.status === 'draft' || campaign.status === 'scheduled') && (
                        <Button
                          size="sm"
                          onClick={() => handleSendCampaign(campaign.id, campaign.name)}
                          disabled={sendingCampaignId === campaign.id}
                        >
                          {sendingCampaignId === campaign.id ? (
                            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                          ) : (
                            <Play className="h-3 w-3 mr-1" />
                          )}
                          Send Now
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground">Recipients</span>
                      <p className="font-medium">{campaign.recipient_count || 0}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Sent</span>
                      <p className="font-medium">{campaign.emails_sent.toLocaleString()}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Engagement</span>
                      <p className="font-medium">{formatEngagement(campaign)}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Sent At</span>
                      <p className="font-medium">{formatDate(campaign.sent_at)}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Created</span>
                      <p className="font-medium">{new Date(campaign.created_at).toLocaleDateString()}</p>
                    </div>
                  </div>

                  {campaign.emails_sent > 0 && (
                    <div className="mt-4 pt-4 border-t border-border">
                      <div className="grid grid-cols-4 gap-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">Delivered</span>
                          <p className="font-medium text-green-600">{campaign.emails_delivered}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Opened</span>
                          <p className="font-medium text-blue-600">{campaign.emails_opened}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Clicked</span>
                          <p className="font-medium text-purple-600">{campaign.emails_clicked}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Bounced</span>
                          <p className="font-medium text-red-600">{campaign.emails_bounced}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {templates.length === 0 ? (
            <div className="text-center py-12 border border-border rounded-lg">
              <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No templates yet</h3>
              <p className="text-muted-foreground mb-4">Create your first email template to get started</p>
              <Button onClick={() => setShowCreateTemplate(true)}>Create Template</Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {templates.map((template) => (
                <div key={template.id} className="border border-border rounded-lg p-6 hover:border-primary/50 transition-colors">
                  <div className="flex items-start justify-between mb-3">
                    <h3 className="text-lg font-semibold">{template.name}</h3>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setPreviewHtml(template.html_content);
                          setShowPreview(true);
                        }}
                      >
                        <Eye className="h-3 w-3" />
                      </Button>
                      {template.is_active ? (
                        <span className="px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">Active</span>
                      ) : (
                        <span className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">Inactive</span>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground mb-1">
                    <strong>Subject:</strong> {template.subject}
                  </p>
                  <p className="text-sm text-muted-foreground mb-2">
                    Type: <span className="font-medium">{template.template_type}</span>
                  </p>
                  {template.variables && template.variables.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-2">
                      {template.variables.map((v: string) => (
                        <span key={v} className="px-2 py-0.5 rounded bg-muted text-xs font-mono">
                          {`{{${v}}}`}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Created: {new Date(template.created_at).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Campaign Dialog */}
      <Dialog open={showCreateCampaign} onOpenChange={setShowCreateCampaign}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Email Campaign</DialogTitle>
            <DialogDescription>Set up a new email campaign to send to your users.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="campaign-name">Campaign Name *</Label>
              <Input
                id="campaign-name"
                placeholder="e.g. Weekly Recommendations - Jan 2026"
                value={campaignForm.name}
                onChange={(e) => setCampaignForm({ ...campaignForm, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="campaign-subject">Email Subject *</Label>
              <Input
                id="campaign-subject"
                placeholder="e.g. Your Weekly Paper Picks"
                value={campaignForm.subject}
                onChange={(e) => setCampaignForm({ ...campaignForm, subject: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="campaign-type">Campaign Type</Label>
              <select
                id="campaign-type"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={campaignForm.campaign_type}
                onChange={(e) => setCampaignForm({ ...campaignForm, campaign_type: e.target.value })}
              >
                <option value="weekly_recommendations">Weekly Recommendations</option>
                <option value="weekly_digest">Weekly Digest</option>
                <option value="re_engagement">Re-engagement</option>
              </select>
            </div>
            {templates.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="campaign-template">Template (optional)</Label>
                <select
                  id="campaign-template"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={campaignForm.template_id}
                  onChange={(e) => setCampaignForm({ ...campaignForm, template_id: e.target.value })}
                >
                  <option value="">No template</option>
                  {templates.filter(t => t.is_active).map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="campaign-from-email">From Email</Label>
                <Input
                  id="campaign-from-email"
                  value={campaignForm.from_email}
                  onChange={(e) => setCampaignForm({ ...campaignForm, from_email: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="campaign-from-name">From Name</Label>
                <Input
                  id="campaign-from-name"
                  value={campaignForm.from_name}
                  onChange={(e) => setCampaignForm({ ...campaignForm, from_name: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="campaign-notes">Notes</Label>
              <Textarea
                id="campaign-notes"
                placeholder="Internal notes about this campaign..."
                value={campaignForm.notes}
                onChange={(e) => setCampaignForm({ ...campaignForm, notes: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateCampaign(false)}>Cancel</Button>
            <Button onClick={handleCreateCampaign} disabled={creatingCampaign}>
              {creatingCampaign && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Create Campaign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Template Dialog */}
      <Dialog open={showCreateTemplate} onOpenChange={setShowCreateTemplate}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Email Template</DialogTitle>
            <DialogDescription>Create a reusable email template with HTML content.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="template-name">Template Name *</Label>
              <Input
                id="template-name"
                placeholder="e.g. Welcome Email"
                value={templateForm.name}
                onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="template-subject">Subject *</Label>
              <Input
                id="template-subject"
                placeholder="e.g. Welcome to PaperSwipe!"
                value={templateForm.subject}
                onChange={(e) => setTemplateForm({ ...templateForm, subject: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="template-type">Template Type</Label>
              <select
                id="template-type"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={templateForm.template_type}
                onChange={(e) => setTemplateForm({ ...templateForm, template_type: e.target.value })}
              >
                <option value="campaign">Campaign</option>
                <option value="recommendation">Recommendation</option>
                <option value="transactional">Transactional</option>
                <option value="support">Support</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="template-html">HTML Content *</Label>
              <Textarea
                id="template-html"
                placeholder="<html><body>Your email HTML here...</body></html>"
                className="font-mono text-sm min-h-[200px]"
                value={templateForm.html_content}
                onChange={(e) => setTemplateForm({ ...templateForm, html_content: e.target.value })}
              />
              {templateForm.html_content && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPreviewHtml(templateForm.html_content);
                    setShowPreview(true);
                  }}
                >
                  <Eye className="h-3 w-3 mr-1" />
                  Preview
                </Button>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="template-text">Plain Text Content (optional)</Label>
              <Textarea
                id="template-text"
                placeholder="Plain text fallback..."
                className="min-h-[100px]"
                value={templateForm.text_content}
                onChange={(e) => setTemplateForm({ ...templateForm, text_content: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="template-active"
                checked={templateForm.is_active}
                onChange={(e) => setTemplateForm({ ...templateForm, is_active: e.target.checked })}
                className="rounded"
              />
              <Label htmlFor="template-active">Active</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateTemplate(false)}>Cancel</Button>
            <Button onClick={handleCreateTemplate} disabled={creatingTemplate}>
              {creatingTemplate && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Create Template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Send Test Email Dialog */}
      <Dialog open={showTestEmail} onOpenChange={setShowTestEmail}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Send Test Email</DialogTitle>
            <DialogDescription>Send a test email to verify your content and delivery.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="test-to">Recipient Email *</Label>
              <Input
                id="test-to"
                type="email"
                placeholder="your@email.com"
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="test-subject">Subject *</Label>
              <Input
                id="test-subject"
                placeholder="Test email subject"
                value={testEmailSubject}
                onChange={(e) => setTestEmailSubject(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="test-html">HTML Content *</Label>
              <Textarea
                id="test-html"
                placeholder="<html><body>Your test email HTML...</body></html>"
                className="font-mono text-sm min-h-[150px]"
                value={testEmailHtml}
                onChange={(e) => setTestEmailHtml(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowTestEmail(false)}>Cancel</Button>
            <Button onClick={handleSendTest} disabled={sendingTest}>
              {sendingTest && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Send Test
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* HTML Preview Dialog */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh]">
          <DialogHeader>
            <DialogTitle>Email Preview</DialogTitle>
          </DialogHeader>
          <div className="border rounded-lg overflow-auto max-h-[70vh] bg-white">
            <iframe
              srcDoc={previewHtml}
              className="w-full min-h-[500px] border-0"
              sandbox="allow-same-origin"
              title="Email preview"
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({ title, value, icon }: { title: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="border border-border rounded-lg p-6 bg-card">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm text-muted-foreground">{title}</span>
        <div className="text-muted-foreground">{icon}</div>
      </div>
      <div className="text-3xl font-bold">{value.toLocaleString()}</div>
    </div>
  );
}
