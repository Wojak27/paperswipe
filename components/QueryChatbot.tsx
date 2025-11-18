'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Send, Loader2, Sparkles, Paperclip, X, FileText, ExternalLink } from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  urls?: string[];
}

export default function QueryChatbot() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: 'Hi! I\'m your arXiv research assistant. I can help you discover papers in several ways:\n\n• Tell me about your research interests\n• Upload a PDF of a paper you like\n• Mention a paper title or author\n\nI\'ll generate targeted search queries to find similar papers!'
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const extractPdfText = async (file: File): Promise<string> => {
    // For now, just return filename and basic info
    // In production, you'd use pdf.js or a backend service
    return `PDF: ${file.name} (${(file.size / 1024).toFixed(2)} KB)`;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.includes('pdf')) {
      alert('Please upload a PDF file');
      return;
    }
    setUploadedFile(file);
  };

  const removeFile = () => {
    setUploadedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSend = async () => {
    if ((!input.trim() && !uploadedFile) || isLoading) return;

    const userMessage = input.trim();
    let messageContent = userMessage;

    // If there's a PDF, extract text and append
    if (uploadedFile) {
      const pdfText = await extractPdfText(uploadedFile);
      messageContent = userMessage ? `${userMessage}\n\n${pdfText}` : pdfText;
    }

    setInput('');
    const fileToRemove = uploadedFile;
    setUploadedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setIsLoading(true);

    // Add user message to chat
    const newMessages: Message[] = [...messages, {
      role: 'user' as const,
      content: userMessage + (fileToRemove ? ` [PDF: ${fileToRemove.name}]` : '')
    }];
    setMessages(newMessages);

    console.log('[QueryChatbot] Sending message:', messageContent);

    try {
      console.log('[QueryChatbot] Making API request...');
      const response = await fetch('/api/generate-query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: messageContent,
          conversationHistory: messages.slice(1),
        }),
      });

      console.log('[QueryChatbot] Response status:', response.status);

      const data = await response.json();

      console.log('[QueryChatbot] API Response data:', data);

      if (!response.ok) {
        console.error('[QueryChatbot] API error:', data);
        throw new Error(data.error || 'Failed to generate response');
      }

      // Add assistant message with URLs
      const updatedMessages: Message[] = [...newMessages, {
        role: 'assistant' as const,
        content: data.message,
        urls: data.urls || []
      }];
      console.log('[QueryChatbot] Updating messages with assistant response');
      setMessages(updatedMessages);

    } catch (error) {
      console.error('[QueryChatbot] Error caught:', error);
      setMessages([...newMessages, {
        role: 'assistant' as const,
        content: 'Sorry, I encountered an error. Please try again.'
      }]);
    } finally {
      console.log('[QueryChatbot] Setting loading to false');
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full max-h-[700px] bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-lg transition-all duration-300">
      {/* Chat messages */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-fadeIn`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-5 py-3 transition-all duration-200 hover:scale-[1.02] ${
                msg.role === 'user'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 shadow-sm'
              }`}
            >
              <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>

              {/* Display URLs if present */}
              {msg.urls && msg.urls.length > 0 && (
                <div className="mt-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-green-700 dark:text-green-400">
                    <Sparkles className="w-4 h-4" />
                    Generated {msg.urls.length} arXiv search queries
                  </div>
                  <div className="space-y-1.5">
                    {msg.urls.map((url, urlIdx) => {
                      // Extract query from URL for display
                      const urlObj = new URL(url);
                      const query = urlObj.searchParams.get('query') || 'Search';
                      const decodedQuery = decodeURIComponent(query).replace(/\+/g, ' ');

                      return (
                        <a
                          key={urlIdx}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 transition-all duration-200 text-xs group hover:shadow-md hover:scale-[1.01]"
                          style={{ animationDelay: `${urlIdx * 50}ms` }}
                        >
                          <span className="font-mono text-blue-600 dark:text-blue-400 flex-1 transition-colors">
                            {urlIdx + 1}. {decodedQuery.substring(0, 60)}{decodedQuery.length > 60 ? '...' : ''}
                          </span>
                          <ExternalLink className="w-3 h-3 opacity-50 group-hover:opacity-100 transition-all group-hover:translate-x-0.5" />
                        </a>
                      );
                    })}
                  </div>
                  <button
                    onClick={() => {
                      // Open all URLs in new tabs
                      msg.urls?.forEach((url, i) => {
                        setTimeout(() => window.open(url, '_blank'), i * 100);
                      });
                    }}
                    className="mt-3 w-full py-2 px-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:from-blue-700 hover:to-purple-700 transition-all duration-300 font-semibold text-sm shadow-md hover:shadow-xl hover:scale-[1.02] active:scale-[0.98]"
                  >
                    🚀 Open All Searches in New Tabs
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-gray-100 dark:bg-gray-800 rounded-2xl px-5 py-3">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
            </div>
          </div>
        )}
      </div>

      {/* File upload preview */}
      {uploadedFile && (
        <div className="px-6 pb-2 animate-fadeIn">
          <div className="flex items-center gap-3 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg transition-all duration-200 hover:shadow-md">
            <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400 animate-pulse" />
            <span className="flex-1 text-sm text-blue-900 dark:text-blue-100 truncate">
              {uploadedFile.name}
            </span>
            <button
              onClick={removeFile}
              className="p-1 hover:bg-blue-100 dark:hover:bg-blue-800 rounded transition-colors hover:scale-110"
            >
              <X className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </button>
          </div>
        </div>
      )}

      {/* Input area */}
      <div className="p-4 border-t border-gray-200 dark:border-gray-700">
        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className="p-3 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed hover:scale-105 active:scale-95"
            title="Upload PDF"
          >
            <Paperclip className="w-5 h-5 text-gray-600 dark:text-gray-400 transition-transform hover:rotate-12" />
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message arXiv research assistant..."
            className="flex-1 px-4 py-3 bg-gray-100 dark:bg-gray-800 border-0 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 transition-all duration-200"
            disabled={isLoading}
          />
          <button
            onClick={handleSend}
            disabled={(!input.trim() && !uploadedFile) || isLoading}
            className="p-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-blue-600 hover:scale-105 active:scale-95 shadow-sm hover:shadow-md"
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5 transition-transform group-hover:translate-x-0.5" />
            )}
          </button>
        </div>
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400 text-center">
          Powered by AI • Upload PDFs or describe your research interests
        </p>
      </div>
    </div>
  );
}
