'use client';

import QueryChatbot from './QueryChatbot';

export default function ModeTabs() {
  return (
    <div className="w-full">
      <div className="mb-6 text-center">
        <h2 className="text-2xl font-bold text-foreground mb-2">
          Discover Papers with AI
        </h2>
        <p className="text-muted-foreground">
          Tell me about your research interests, upload a PDF, or mention a paper you like
        </p>
      </div>
      <QueryChatbot />
    </div>
  );
}
