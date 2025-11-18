'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, Loader2, Sparkles, Paperclip, X, FileText, ExternalLink, Bot, User } from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  urls?: string[];
}

export default function QueryChatbot() {
  const [messages, setMessages] = useState<Message[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const placeholders = [
    'Papers on quantum computing...',
    'Research about neural networks...',
    'Studies on climate change...',
    'Machine learning papers...',
    'Neuroscience research...',
    'Papers about AI safety...',
  ];

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Rotate placeholder text
  useEffect(() => {
    const interval = setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % placeholders.length);
    }, 3000);
    return () => clearInterval(interval);
  }, [placeholders.length]);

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

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (files && files[0]) {
      const file = files[0];
      if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
        setUploadedFile(file);
      } else {
        alert('Please upload a PDF file');
      }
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
    <div
      className="flex flex-col h-full max-h-[700px] bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-lg transition-all duration-300 relative"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Drag overlay */}
      {isDragging && (
        <div className="absolute inset-0 bg-blue-500/10 dark:bg-blue-400/10 backdrop-blur-sm z-50 flex items-center justify-center rounded-xl border-2 border-dashed border-blue-500 dark:border-blue-400">
          <div className="text-center">
            <FileText className="w-16 h-16 text-blue-600 dark:text-blue-400 mx-auto mb-3 animate-bounce" />
            <p className="text-lg font-semibold text-blue-700 dark:text-blue-300">Drop your PDF here</p>
            <p className="text-sm text-blue-600 dark:text-blue-400 mt-1">We'll analyze it and find similar papers</p>
          </div>
        </div>
      )}

      {/* Header section */}
      <div className="border-b border-gray-200 dark:border-gray-700 px-6 py-4 bg-gradient-to-r from-white to-gray-50 dark:from-gray-900 dark:to-gray-800">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-1">
          Discover Your Next Research Paper
        </h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Describe the papers you'd like to swipe through, upload a PDF you're interested in, or mention specific research topics. We'll generate personalized search queries to help you find relevant papers.
        </p>
      </div>

      {/* Chat messages */}
      <div className="flex-1 overflow-y-auto">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`group w-full border-b border-gray-100 dark:border-gray-800 ${
              msg.role === 'assistant'
                ? 'bg-white dark:bg-gray-900'
                : 'bg-gray-50 dark:bg-gray-800/50'
            }`}
          >
            <div className="max-w-3xl mx-auto px-4 py-6 md:px-6 flex gap-4 md:gap-6 animate-fadeIn">
              {/* Avatar */}
              <div className="flex-shrink-0">
                {msg.role === 'user' ? (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-md">
                    <User className="w-5 h-5 text-white" />
                  </div>
                ) : (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-md">
                    <Bot className="w-5 h-5 text-white" />
                  </div>
                )}
              </div>

              {/* Message content */}
              <div className="flex-1 space-y-2 overflow-hidden">
                <p className="text-[15px] leading-7 text-gray-800 dark:text-gray-100 whitespace-pre-wrap">{msg.content}</p>

                {/* Display URLs if present */}
                {msg.urls && msg.urls.length > 0 && (
                  <div className="mt-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <Sparkles className="w-4 h-4" />
                      {msg.urls.length} search queries
                    </div>
                    <div className="space-y-2">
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
                            className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 transition-all duration-200 text-sm group hover:shadow-md hover:border-blue-300 dark:hover:border-blue-600"
                          >
                            <span className="font-mono text-gray-700 dark:text-gray-300 flex-1">
                              {urlIdx + 1}. {decodedQuery.substring(0, 80)}{decodedQuery.length > 80 ? '...' : ''}
                            </span>
                            <ExternalLink className="w-4 h-4 text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-all group-hover:translate-x-0.5" />
                          </a>
                        );
                      })}
                    </div>
                    <button
                      onClick={() => {
                        msg.urls?.forEach((url, i) => {
                          setTimeout(() => window.open(url, '_blank'), i * 100);
                        });
                      }}
                      className="mt-3 w-full py-2.5 px-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:from-blue-700 hover:to-purple-700 transition-all duration-300 font-medium text-sm shadow-md hover:shadow-xl hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Open All Searches in New Tabs
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="group w-full border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900">
            <div className="max-w-3xl mx-auto px-4 py-6 md:px-6 flex gap-4 md:gap-6">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-md">
                  <Bot className="w-5 h-5 text-white" />
                </div>
              </div>
              <div className="flex-1">
                <Loader2 className="w-5 h-5 animate-spin text-gray-600 dark:text-gray-400" />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="border-t border-gray-200 dark:border-gray-700 p-4">
        {/* File upload preview */}
        {uploadedFile && (
          <div className="mb-3 animate-fadeIn">
            <div className="flex items-center gap-3 px-3 py-2 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg">
              <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span className="flex-1 text-sm text-blue-900 dark:text-blue-100 truncate font-medium">
                {uploadedFile.name}
              </span>
              <button
                onClick={removeFile}
                className="p-1 hover:bg-blue-100 dark:hover:bg-blue-800 rounded transition-all hover:scale-110"
              >
                <X className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              </button>
            </div>
          </div>
        )}

        <div className="flex items-end gap-3 max-w-4xl mx-auto">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf"
            onChange={handleFileUpload}
            className="hidden"
          />

          {/* Upload button */}
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className="p-3 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed group"
            title="Upload PDF"
          >
            <Paperclip className="w-5 h-5 text-gray-500 dark:text-gray-400 transition-transform group-hover:rotate-12 group-hover:text-gray-700 dark:group-hover:text-gray-200" />
          </button>

          {/* Input field */}
          <div className="flex-1 relative">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholders[placeholderIndex]}
              className="w-full px-4 py-3.5 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 transition-all duration-200 shadow-sm"
              disabled={isLoading}
            />
          </div>

          {/* Send button */}
          <button
            onClick={handleSend}
            disabled={(!input.trim() && !uploadedFile) || isLoading}
            className="p-3.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-blue-600 shadow-sm hover:shadow-md group"
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5" />
            )}
          </button>
        </div>

        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400 text-center max-w-4xl mx-auto">
          AI can make mistakes. Verify important information.
        </p>
      </div>
    </div>
  );
}
