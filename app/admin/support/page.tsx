'use client';

import { useEffect, useState } from 'react';
import { MessageCircle, Clock, CheckCircle, XCircle, AlertCircle } from 'lucide-react';

interface Ticket {
  id: string;
  subject: string;
  email: string;
  status: string;
  priority: string;
  category: string | null;
  created_at: string;
  updated_at: string;
}

interface Reply {
  id: string;
  message: string;
  is_staff_reply: boolean;
  created_at: string;
}

export default function SupportAdminPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [replyMessage, setReplyMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sendingReply, setSendingReply] = useState(false);
  const [filter, setFilter] = useState<string>('all');

  useEffect(() => {
    fetchTickets();
  }, [filter]);

  const fetchTickets = async () => {
    try {
      const url = filter === 'all'
        ? '/api/admin/support'
        : `/api/admin/support?status=${filter}`;

      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        setTickets(data.tickets || []);
      }
    } catch (error) {
      console.error('Error fetching tickets:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchTicketDetails = async (ticketId: string) => {
    try {
      const response = await fetch(`/api/admin/support/${ticketId}`);
      if (response.ok) {
        const data = await response.json();
        setSelectedTicket(data.ticket);
        setReplies(data.replies || []);
      }
    } catch (error) {
      console.error('Error fetching ticket details:', error);
    }
  };

  const handleSendReply = async () => {
    if (!selectedTicket || !replyMessage.trim()) return;

    setSendingReply(true);
    try {
      const response = await fetch(`/api/admin/support/${selectedTicket.id}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: replyMessage }),
      });

      if (response.ok) {
        setReplyMessage('');
        fetchTicketDetails(selectedTicket.id);
        fetchTickets(); // Refresh ticket list
      }
    } catch (error) {
      console.error('Error sending reply:', error);
    } finally {
      setSendingReply(false);
    }
  };

  const handleUpdateStatus = async (ticketId: string, newStatus: string) => {
    try {
      const response = await fetch(`/api/admin/support/${ticketId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });

      if (response.ok) {
        fetchTickets();
        if (selectedTicket?.id === ticketId) {
          fetchTicketDetails(ticketId);
        }
      }
    } catch (error) {
      console.error('Error updating ticket:', error);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'open':
        return <AlertCircle className="h-4 w-4" />;
      case 'in_progress':
        return <Clock className="h-4 w-4" />;
      case 'resolved':
        return <CheckCircle className="h-4 w-4" />;
      case 'closed':
        return <XCircle className="h-4 w-4" />;
      default:
        return <MessageCircle className="h-4 w-4" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      open: 'bg-yellow-100 text-yellow-700',
      in_progress: 'bg-blue-100 text-blue-700',
      resolved: 'bg-green-100 text-green-700',
      closed: 'bg-gray-100 text-gray-700',
    };

    return (
      <span className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${colors[status] || 'bg-gray-100 text-gray-700'}`}>
        {getStatusIcon(status)}
        {status.replace('_', ' ').charAt(0).toUpperCase() + status.slice(1).replace('_', ' ')}
      </span>
    );
  };

  const getPriorityBadge = (priority: string) => {
    const colors: Record<string, string> = {
      low: 'bg-blue-100 text-blue-700',
      medium: 'bg-yellow-100 text-yellow-700',
      high: 'bg-orange-100 text-orange-700',
      urgent: 'bg-red-100 text-red-700',
    };

    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${colors[priority] || 'bg-gray-100 text-gray-700'}`}>
        {priority.charAt(0).toUpperCase() + priority.slice(1)}
      </span>
    );
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-bold">Support Tickets</h2>
        <p className="text-muted-foreground mt-2">
          Manage and respond to user support requests
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard
          title="Total Tickets"
          value={tickets.length}
          icon={<MessageCircle className="h-5 w-5" />}
        />
        <StatCard
          title="Open"
          value={tickets.filter(t => t.status === 'open').length}
          icon={<AlertCircle className="h-5 w-5" />}
        />
        <StatCard
          title="In Progress"
          value={tickets.filter(t => t.status === 'in_progress').length}
          icon={<Clock className="h-5 w-5" />}
        />
        <StatCard
          title="Resolved"
          value={tickets.filter(t => t.status === 'resolved').length}
          icon={<CheckCircle className="h-5 w-5" />}
        />
      </div>

      {/* Filters */}
      <div className="flex gap-2">
        {['all', 'open', 'in_progress', 'resolved', 'closed'].map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              filter === status
                ? 'bg-primary text-primary-foreground'
                : 'bg-card border border-border hover:bg-accent'
            }`}
          >
            {status === 'all' ? 'All' : status.replace('_', ' ').charAt(0).toUpperCase() + status.slice(1).replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ticket List */}
        <div className="space-y-3">
          <h3 className="font-semibold text-lg">Tickets</h3>
          {tickets.length === 0 ? (
            <div className="text-center py-12 border border-border rounded-lg">
              <MessageCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No tickets found</p>
            </div>
          ) : (
            <div className="space-y-2">
              {tickets.map((ticket) => (
                <div
                  key={ticket.id}
                  onClick={() => fetchTicketDetails(ticket.id)}
                  className={`border border-border rounded-lg p-4 cursor-pointer transition-colors ${
                    selectedTicket?.id === ticket.id
                      ? 'bg-accent border-primary'
                      : 'hover:bg-accent/50'
                  }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <h4 className="font-medium line-clamp-1">{ticket.subject}</h4>
                    {getStatusBadge(ticket.status)}
                  </div>
                  <p className="text-sm text-muted-foreground mb-2">{ticket.email}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {getPriorityBadge(ticket.priority)}
                    {ticket.category && (
                      <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded-full">
                        {ticket.category}
                      </span>
                    )}
                    <span>{new Date(ticket.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Ticket Details */}
        <div className="border border-border rounded-lg p-6 bg-card">
          {selectedTicket ? (
            <div className="space-y-6">
              {/* Ticket Header */}
              <div>
                <div className="flex items-start justify-between mb-3">
                  <h3 className="font-semibold text-lg">{selectedTicket.subject}</h3>
                  {getStatusBadge(selectedTicket.status)}
                </div>
                <p className="text-sm text-muted-foreground">
                  From: <span className="font-medium">{selectedTicket.email}</span>
                </p>
                <p className="text-sm text-muted-foreground">
                  Created: {new Date(selectedTicket.created_at).toLocaleString()}
                </p>
              </div>

              {/* Status Actions */}
              <div className="flex gap-2 pb-4 border-b border-border">
                <button
                  onClick={() => handleUpdateStatus(selectedTicket.id, 'in_progress')}
                  className="px-3 py-1.5 text-sm border border-border rounded hover:bg-accent transition-colors"
                  disabled={selectedTicket.status === 'in_progress'}
                >
                  Mark In Progress
                </button>
                <button
                  onClick={() => handleUpdateStatus(selectedTicket.id, 'resolved')}
                  className="px-3 py-1.5 text-sm border border-border rounded hover:bg-accent transition-colors"
                  disabled={selectedTicket.status === 'resolved'}
                >
                  Mark Resolved
                </button>
                <button
                  onClick={() => handleUpdateStatus(selectedTicket.id, 'closed')}
                  className="px-3 py-1.5 text-sm border border-border rounded hover:bg-accent transition-colors"
                  disabled={selectedTicket.status === 'closed'}
                >
                  Close
                </button>
              </div>

              {/* Replies */}
              <div className="space-y-4 max-h-96 overflow-y-auto">
                {replies.map((reply) => (
                  <div
                    key={reply.id}
                    className={`p-4 rounded-lg ${
                      reply.is_staff_reply
                        ? 'bg-blue-50 border border-blue-200'
                        : 'bg-gray-50 border border-gray-200'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium">
                        {reply.is_staff_reply ? 'Staff' : 'User'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(reply.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm whitespace-pre-wrap">{reply.message}</p>
                  </div>
                ))}
              </div>

              {/* Reply Input */}
              <div className="space-y-3">
                <textarea
                  value={replyMessage}
                  onChange={(e) => setReplyMessage(e.target.value)}
                  placeholder="Type your reply..."
                  className="w-full px-3 py-2 border border-border rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={4}
                />
                <button
                  onClick={handleSendReply}
                  disabled={sendingReply || !replyMessage.trim()}
                  className="w-full px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                  {sendingReply ? 'Sending...' : 'Send Reply'}
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <MessageCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">Select a ticket to view details</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
}) {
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
