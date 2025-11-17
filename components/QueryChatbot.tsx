'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Send, Loader2, Sparkles } from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export default function QueryChatbot() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: 'Hi! I can help you find research papers. Tell me about your research interests, and I\'ll generate search queries to find relevant papers on arXiv.'
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [generatedQueries, setGeneratedQueries] = useState<string[] | null>(null);
  const router = useRouter();

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    setIsLoading(true);

    // Add user message to chat
    const newMessages: Message[] = [...messages, { role: 'user', content: userMessage }];
    setMessages(newMessages);

    console.log('[QueryChatbot] Sending message:', userMessage);
    console.log('[QueryChatbot] Conversation history:', messages.slice(1));

    try {
      console.log('[QueryChatbot] Making API request...');
      const response = await fetch('/api/generate-query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMessage,
          conversationHistory: messages.slice(1), // Exclude initial greeting
        }),
      });

      console.log('[QueryChatbot] Response status:', response.status);

      const data = await response.json();

      console.log('[QueryChatbot] API Response data:', data);
      console.log('[QueryChatbot] Message content:', data.message);
      console.log('[QueryChatbot] Has queries:', data.hasQueries);
      console.log('[QueryChatbot] Queries:', data.queries);

      if (!response.ok) {
        console.error('[QueryChatbot] API error:', data);
        throw new Error(data.error || 'Failed to generate response');
      }

      // Add assistant message
      const updatedMessages = [...newMessages, {
        role: 'assistant',
        content: data.message
      }];
      console.log('[QueryChatbot] Updating messages with assistant response');
      setMessages(updatedMessages);

      // If queries were generated, store them
      if (data.hasQueries && data.queries && data.queries.length > 0) {
        console.log('[QueryChatbot] Setting queries:', data.queries);
        setGeneratedQueries(data.queries);
      } else {
        console.log('[QueryChatbot] No queries detected in response');
        console.log('[QueryChatbot] Message includes QUERIES?:', data.message?.includes('QUERIES:'));
      }

    } catch (error) {
      console.error('[QueryChatbot] Error caught:', error);
      setMessages([...newMessages, {
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.'
      }]);
    } finally {
      console.log('[QueryChatbot] Setting loading to false');
      setIsLoading(false);
    }
  };

  const handleStartSwiping = () => {
    if (!generatedQueries || generatedQueries.length === 0) return;

    // Combine all queries with OR operator for broader search
    const combinedQuery = generatedQueries.join(' OR ');
    console.log('[QueryChatbot] Navigating to deck with query:', combinedQuery);
    router.push(`/deck?q=${encodeURIComponent(combinedQuery)}`);
  };

  return (
    <div className="flex flex-col h-full max-h-[600px]">
      {/* Chat messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50 rounded-lg">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[80%] rounded-lg px-4 py-2 ${
                msg.role === 'user'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-900'
              }`}
            >
              <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-2">
              <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
            </div>
          </div>
        )}
      </div>

      {/* Generated queries display */}
      {generatedQueries && generatedQueries.length > 0 && (
        <div className="mt-4 p-4 bg-gradient-to-r from-green-50 to-emerald-50 border-2 border-green-300 rounded-lg shadow-sm">
          <p className="text-sm font-bold text-green-900 mb-3 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-green-600" />
            Generated {generatedQueries.length} search {generatedQueries.length === 1 ? 'query' : 'queries'}:
          </p>
          <ul className="text-sm text-green-900 space-y-2 mb-4 bg-white/50 p-3 rounded">
            {generatedQueries.map((query, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-green-600 font-bold">{idx + 1}.</span>
                <span className="font-medium">{query}</span>
              </li>
            ))}
          </ul>
          <button
            onClick={handleStartSwiping}
            className="w-full py-3 px-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-lg hover:from-indigo-700 hover:to-purple-700 transition-all font-bold text-base shadow-lg hover:shadow-xl transform hover:scale-[1.02]"
          >
            🔥 Start Swiping Papers
          </button>
        </div>
      )}

      {/* Input area */}
      <div className="mt-4 flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyPress={(e) => e.key === 'Enter' && handleSend()}
          placeholder="Describe your research interests..."
          className="flex-1 px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          disabled={isLoading}
        />
        <button
          onClick={handleSend}
          disabled={!input.trim() || isLoading}
          className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Send className="w-5 h-5" />
          )}
        </button>
      </div>

      <p className="mt-2 text-xs text-slate-500 text-center">
        Powered by AI • Generates queries based on your interests
      </p>
    </div>
  );
}
