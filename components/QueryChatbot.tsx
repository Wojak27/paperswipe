"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Send,
  Loader2,
  Sparkles,
  Paperclip,
  X,
  FileText,
  ExternalLink,
  User,
} from "lucide-react";
import { TypewriterText } from "./TypewriterText";

interface Message {
  role: "user" | "assistant";
  content: string;
  urls?: string[];
}

interface QueryChatbotProps {
  onDeckCreated?: (queries: string[], name?: string) => void;
}

export default function QueryChatbot({
  onDeckCreated,
}: QueryChatbotProps = {}) {
  const router = useRouter();
  const isInDeckTab = !!onDeckCreated;
  const [messages, setMessages] = useState<Message[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragCounter = useRef(0);
  const [isFirstMessageAnimating, setIsFirstMessageAnimating] = useState(false);
  const [thinkingMessage, setThinkingMessage] = useState("");

  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const placeholders = [
    "Papers on quantum computing...",
    "Research about neural networks...",
    "Studies on climate change...",
    "Machine learning papers...",
    "Neuroscience research...",
    "Papers about AI safety...",
  ];

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  // Rotate placeholder text
  useEffect(() => {
    const interval = setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % placeholders.length);
    }, 3000);
    return () => clearInterval(interval);
  }, [placeholders.length]);

  const extractPdfText = async (file: File): Promise<string> => {
    try {
      // Extract PDF text directly in the browser using pdfjs-dist
      const pdfjsLib = await import("pdfjs-dist");

      // Set worker path
      pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

      // Read file as ArrayBuffer
      const arrayBuffer = await file.arrayBuffer();

      // Load PDF
      const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;

      let fullText = "";
      const maxPages = Math.min(20, pdf.numPages); // Limit to first 20 pages for performance

      // Extract text from each page
      for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();

        const pageText = textContent.items
          .map((item: any) => item.str)
          .join(" ");

        fullText += pageText + "\n\n";
      }

      // Extract title, authors, and abstract from the PDF
      const firstPart = fullText.substring(0, 3000);
      const lines = firstPart
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

      let title = file.name;
      let authors = "";
      let abstract = "";

      // Find title (first substantial line that's not too long)
      for (let i = 0; i < Math.min(10, lines.length); i++) {
        const line = lines[i];
        if (
          line.length >= 10 &&
          line.length <= 200 &&
          !line.toLowerCase().startsWith("abstract")
        ) {
          title = line;

          // Try to find authors in the next few lines
          // Authors are usually right after the title, before abstract
          for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
            const nextLine = lines[j];
            // Skip if it looks like an email or institution
            if (
              nextLine.includes("@") ||
              nextLine.includes("University") ||
              nextLine.includes("Institute")
            ) {
              continue;
            }
            // If we hit "Abstract", stop looking for authors
            if (nextLine.toLowerCase().startsWith("abstract")) {
              break;
            }
            // If it's a reasonable length and contains typical author patterns
            if (nextLine.length >= 5 && nextLine.length <= 150) {
              authors = nextLine;
              break;
            }
          }
          break;
        }
      }

      // Find abstract
      const abstractIndex = fullText.toLowerCase().indexOf("abstract");
      if (abstractIndex !== -1) {
        // Get text after "Abstract" keyword
        const afterAbstract = fullText.substring(abstractIndex + 8).trim();
        // Take up to 500 chars or until we hit "Introduction" or similar
        const introIndex = afterAbstract
          .toLowerCase()
          .search(/introduction|1\s+introduction|background/);
        if (introIndex !== -1) {
          abstract = afterAbstract
            .substring(0, Math.min(500, introIndex))
            .trim();
        } else {
          abstract = afterAbstract.substring(0, 500).trim();
        }
      }

      // Limit full text to 8000 chars for LLM
      const truncatedText = fullText.substring(0, 8000);

      // Build a comprehensive prompt with all extracted metadata
      let prompt = `I have a research paper`;

      if (title && title !== file.name) {
        prompt += ` titled: "${title}"`;
      }

      if (authors) {
        prompt += `\nAuthors: ${authors}`;
      }

      if (abstract) {
        prompt += `\n\nAbstract: ${abstract}`;
      }

      prompt += `\n\nFull content:\n\n${truncatedText}\n\nBased on this paper, please generate search queries to find similar papers on arXiv.`;

      return prompt;
    } catch (error) {
      console.error("[QueryChatbot] Error extracting PDF text:", error);
      // Fallback to filename on error
      return `PDF: ${file.name} (${(file.size / 1024).toFixed(2)} KB)`;
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.includes("pdf")) {
      alert("Please upload a PDF file");
      return;
    }
    setUploadedFile(file);
  };

  const removeFile = () => {
    setUploadedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current++;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current--;
    if (dragCounter.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounter.current = 0;

    const files = e.dataTransfer.files;
    if (files && files[0]) {
      const file = files[0];
      if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
        setUploadedFile(file);
      } else {
        alert("Please upload a PDF file");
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

    // Trigger animation for first message
    const isFirstMessage = messages.length === 0;
    if (isFirstMessage) {
      setIsFirstMessageAnimating(true);
      // Reset animation state after animation completes
      setTimeout(() => setIsFirstMessageAnimating(false), 500);
    }

    setInput("");
    const fileToRemove = uploadedFile;
    setUploadedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    setIsLoading(true);
    setThinkingMessage("Analyzing your interests...");

    // Add user message to chat
    const newMessages: Message[] = [
      ...messages,
      {
        role: "user" as const,
        content:
          userMessage + (fileToRemove ? ` [PDF: ${fileToRemove.name}]` : ""),
      },
    ];
    setMessages(newMessages);

    console.log("[QueryChatbot] Sending message:", messageContent);

    try {
      console.log("[QueryChatbot] Making API request...");
      setThinkingMessage("Crafting search queries...");
      const response = await fetch("/api/generate-query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: messageContent,
          conversationHistory: messages.slice(1),
        }),
      });

      console.log("[QueryChatbot] Response status:", response.status);

      const data = await response.json();
      setThinkingMessage("Finding relevant papers...");

      console.log("[QueryChatbot] API Response data:", data);

      if (!response.ok) {
        console.error("[QueryChatbot] API error:", data);
        throw new Error(data.error || "Failed to generate response");
      }

      // Add assistant message with URLs
      const updatedMessages: Message[] = [
        ...newMessages,
        {
          role: "assistant" as const,
          content: data.message,
          urls: data.urls || [],
        },
      ];
      console.log("[QueryChatbot] Updating messages with assistant response");
      setMessages(updatedMessages);
    } catch (error) {
      console.error("[QueryChatbot] Error caught:", error);
      setMessages([
        ...newMessages,
        {
          role: "assistant" as const,
          content: "Sorry, I encountered an error. Please try again.",
        },
      ]);
    } finally {
      console.log("[QueryChatbot] Setting loading to false");
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      className={`flex flex-col bg-white dark:bg-gray-900 transition-all duration-500 ease-out relative ${
        isInDeckTab
          ? messages.length === 0
            ? "h-full justify-center" // Vertically centered when empty
            : "h-full min-h-0" // Full height after first message, min-h-0 enables flex shrinking for scroll
          : "max-h-[700px] rounded-xl border border-gray-200 dark:border-gray-700 shadow-lg h-full"
      }`}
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
            <p className="text-lg font-semibold text-blue-700 dark:text-blue-300">
              Drop your PDF here
            </p>
            <p className="text-sm text-blue-600 dark:text-blue-400 mt-1">
              We'll analyze it and find similar papers
            </p>
          </div>
        </div>
      )}

      {/* Header section */}
      {messages.length === 0 && (
        <div className="relative px-6 py-8 overflow-hidden animate-fadeIn">
          {/* Subtle background pattern */}
          <div className="absolute inset-0 opacity-[0.03] dark:opacity-[0.05]">
            <div
              className="absolute inset-0"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 2px 2px, currentColor 1px, transparent 0)",
                backgroundSize: "32px 32px",
              }}
            ></div>
          </div>

          <div className="relative">
            <div className="flex items-center gap-3 mb-3">
              <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-r from-blue-500 to-purple-500 rounded-lg blur-md opacity-40"></div>
                <div className="relative w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
              </div>
              <h3 className="text-xl font-semibold bg-gradient-to-r from-gray-900 to-gray-700 dark:from-gray-100 dark:to-gray-300 bg-clip-text text-transparent">
                Discover Your Next Research Paper
              </h3>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed ml-[52px]">
              Describe the papers you'd like to add to your deck, upload a PDF
              you're interested in, or mention specific research topics.
            </p>
          </div>
        </div>
      )}

      {messages.length === 0 && (
        <div className="h-px bg-gradient-to-r from-transparent via-gray-200 dark:via-gray-700 to-transparent"></div>
      )}

      {/* Chat messages */}
      <div className={`flex-1 overflow-y-auto min-h-0 scrollbar-hidden-until-hover ${messages.length === 0 ? 'hidden' : ''}`}>
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`group w-full border-b border-gray-100 dark:border-gray-800 ${
              msg.role === "assistant"
                ? "bg-white dark:bg-gray-900"
                : "bg-gray-50 dark:bg-gray-800/50"
            } ${idx === 0 && isFirstMessageAnimating ? 'animate-slideUpFirst' : ''}`}
          >
            <div className={`max-w-3xl mx-auto px-4 py-6 md:px-6 flex gap-4 md:gap-6 ${idx === 0 && messages.length === 1 ? 'animate-slideUpFadeIn' : 'animate-fadeIn'}`}>
              {/* Avatar */}
              <div className="flex-shrink-0">
                {msg.role === "user" ? (
                  <div className="relative group">
                    <div className="absolute inset-0 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg blur opacity-25 group-hover:opacity-40 transition-opacity"></div>
                    <div className="relative w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-sm">
                      <User className="w-4 h-4 text-white" />
                    </div>
                  </div>
                ) : (
                  <div className="relative group">
                    <div className="absolute inset-0 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-lg blur opacity-25 group-hover:opacity-40 transition-opacity"></div>
                    <div className="relative w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-sm">
                      <Sparkles className="w-4 h-4 text-white" />
                    </div>
                  </div>
                )}
              </div>

              {/* Message content */}
              <div className="flex-1 space-y-2 overflow-hidden">
                <p className="text-[15px] leading-7 text-gray-800 dark:text-gray-100 whitespace-pre-wrap">
                  {msg.content}
                </p>

                {/* Display URLs if present */}
                {msg.urls && msg.urls.length > 0 && (
                  <div className="mt-5 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <div className="w-1 h-4 bg-gradient-to-b from-emerald-500 to-teal-500 rounded-full"></div>
                      {msg.urls.length} search queries generated
                    </div>
                    <div className="space-y-2">
                      {msg.urls.map((url, urlIdx) => {
                        // Extract query from URL for display
                        const urlObj = new URL(url);
                        const query =
                          urlObj.searchParams.get("query") || "Search";
                        const decodedQuery = decodeURIComponent(query).replace(
                          /\+/g,
                          " "
                        );

                        return (
                          <button
                            key={urlIdx}
                            onClick={() =>
                              router.push(
                                `/deck?query=${encodeURIComponent(
                                  decodedQuery
                                )}`
                              )
                            }
                            className="group relative flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-gray-800/50 hover:bg-gray-50 dark:hover:bg-gray-800 border border-gray-200/60 dark:border-gray-700/60 transition-all duration-200 text-sm hover:shadow-lg hover:shadow-blue-500/5 dark:hover:shadow-blue-400/5 hover:border-blue-200 dark:hover:border-blue-800 hover:-translate-y-0.5 w-full text-left"
                          >
                            <div className="absolute inset-0 bg-gradient-to-r from-blue-500/0 via-purple-500/0 to-blue-500/0 group-hover:from-blue-500/5 group-hover:via-purple-500/5 group-hover:to-blue-500/5 rounded-xl transition-all duration-300"></div>
                            <div className="relative w-6 h-6 rounded-md bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-600 flex items-center justify-center flex-shrink-0">
                              <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                                {urlIdx + 1}
                              </span>
                            </div>
                            <span className="relative flex-1 text-gray-700 dark:text-gray-300 group-hover:text-gray-900 dark:group-hover:text-gray-100 transition-colors">
                              {decodedQuery.substring(0, 80)}
                              {decodedQuery.length > 80 ? "..." : ""}
                            </span>
                            <ExternalLink className="relative w-4 h-4 text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-all group-hover:translate-x-0.5 flex-shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                    <button
                      onClick={() => {
                        // Extract all queries and navigate to deck with all of them
                        const queries =
                          msg.urls?.map((url) => {
                            const urlObj = new URL(url);
                            const query =
                              urlObj.searchParams.get("query") || "";
                            return decodeURIComponent(query).replace(
                              /\+/g,
                              " "
                            );
                          }) || [];

                        if (onDeckCreated) {
                          // If we're in modal mode, use the callback
                          onDeckCreated(queries);
                        } else {
                          // Otherwise navigate to deck page
                          router.push(
                            `/deck?queries=${encodeURIComponent(
                              JSON.stringify(queries)
                            )}`
                          );
                        }
                      }}
                      className="group relative mt-4 w-full py-3 px-4 bg-gradient-to-r from-blue-600 via-purple-600 to-blue-600 text-white rounded-xl hover:shadow-lg hover:shadow-blue-500/30 dark:hover:shadow-blue-400/20 transition-all duration-300 font-medium text-sm flex items-center justify-center gap-2 overflow-hidden"
                    >
                      <div
                        className="absolute inset-0 bg-gradient-to-r from-blue-600 via-purple-600 to-blue-600 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                        style={{
                          backgroundSize: "200% 100%",
                          animation: "shimmer 3s infinite",
                        }}
                      ></div>
                      <Sparkles className="relative w-4 h-4 group-hover:rotate-12 transition-transform" />
                      <span className="relative">
                        {onDeckCreated ? "Create Deck" : "View in Deck"}
                      </span>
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
                <div className="relative group">
                  <div className="absolute inset-0 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-lg blur opacity-25 animate-pulse"></div>
                  <div className="relative w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-sm">
                    <Sparkles className="w-4 h-4 text-white" />
                  </div>
                </div>
              </div>
              <div className="flex-1 flex items-center">
                <TypewriterText
                  text={thinkingMessage || "Analyzing your interests..."}
                  speed={30}
                  className="text-sm font-medium text-emerald-600 dark:text-emerald-400"
                />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="relative border-t border-gray-200 dark:border-gray-700 p-5 bg-gradient-to-b from-white to-gray-50/50 dark:from-gray-900 dark:to-gray-900/50">
        {/* File upload preview */}
        {uploadedFile && (
          <div className="mb-3 animate-fadeIn max-w-4xl mx-auto">
            <div className="relative group flex items-center gap-3 px-3 py-2.5 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 border border-blue-200/60 dark:border-blue-700/60 rounded-xl">
              <div className="absolute inset-0 bg-gradient-to-r from-blue-500/5 to-purple-500/5 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
              <div className="relative w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center flex-shrink-0">
                <FileText className="w-4 h-4 text-white" />
              </div>
              <span className="relative flex-1 text-sm text-blue-900 dark:text-blue-100 truncate font-medium">
                {uploadedFile.name}
              </span>
              <button
                onClick={removeFile}
                className="relative p-1.5 hover:bg-blue-100 dark:hover:bg-blue-800 rounded-lg transition-all hover:scale-110"
              >
                <X className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              </button>
            </div>
          </div>
        )}

        <div className="flex items-end gap-2 max-w-4xl mx-auto">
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
            className="group relative p-3.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-md"
            title="Upload PDF"
          >
            <Paperclip className="w-5 h-5 text-gray-600 dark:text-gray-400 transition-transform group-hover:rotate-12 group-hover:text-blue-600 dark:group-hover:text-blue-400" />
          </button>

          {/* Input field */}
          <div className="flex-1 relative">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholders[placeholderIndex]}
              className="w-full px-5 py-3.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 dark:focus:ring-blue-400/50 focus:border-blue-300 dark:focus:border-blue-600 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 transition-all duration-200 shadow-sm hover:shadow-md focus:shadow-lg"
              disabled={isLoading}
            />
          </div>

          {/* Send button */}
          <button
            onClick={handleSend}
            disabled={(!input.trim() && !uploadedFile) || isLoading}
            className="group relative p-3.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl hover:from-blue-700 hover:to-purple-700 transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed shadow-md hover:shadow-lg disabled:hover:from-blue-600 disabled:hover:to-purple-600 overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700"></div>
            {isLoading ? (
              <Loader2 className="relative w-5 h-5 animate-spin" />
            ) : (
              <Send className="relative w-5 h-5 group-hover:translate-x-0.5 transition-transform" />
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
