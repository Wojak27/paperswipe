import { GoogleGenerativeAI, GenerativeModel } from "@google/generative-ai";
import { splitIntoPageChunks, searchChunks, formatChunksForLLM } from "./chunk-search";

export interface ChatMessage {
  role: 'user' | 'model';
  parts: { text: string }[];
}

export interface ChatResponse {
  text: string;
  citation?: {
    quote: string;
    startOffset?: number;
    endOffset?: number;
  };
}

// Status message prefix used to send agent step updates to the frontend
export const STATUS_PREFIX = "<<STATUS:";
export const STATUS_SUFFIX = ">>";

const SYSTEM_INSTRUCTION = `You are a helpful research assistant analyzing an academic paper.

You have a tool called "search_paper" that lets you search the paper by topic or request specific pages. Use it to find relevant sections before answering. You can call it multiple times if needed (e.g. first search for "methodology", then "results").

RULES:
- Be concise and direct. Do NOT include any preamble, thinking, or reasoning process. Jump straight to the answer.
- Do NOT say things like "Let me search for...", "Based on my analysis...", "I found that...". Just state the information directly.
- When referencing paper content, ALWAYS include clickable page references using this exact markdown link format: [Page N](#page-N) where N is the page number.

Examples of good responses:
- "The authors propose a novel architecture [Page 3](#page-3) that builds on transformer models."
- "Results show a 15% improvement [Page 7](#page-7), with ablation studies on [Page 8](#page-8)."

Always cite the specific page(s) so the reader can navigate directly to the relevant section.`;

const SEARCH_PAPER_TOOL = {
  functionDeclarations: [
    {
      name: "search_paper",
      description: "Search the academic paper for content relevant to a query. Returns the most relevant page sections. You can also request specific pages by number. Call this tool whenever you need to look up information in the paper.",
      parameters: {
        type: "OBJECT" as const,
        properties: {
          query: {
            type: "STRING" as const,
            description: "Search query to find relevant sections (e.g. 'methodology', 'results', 'neural network architecture', 'conclusion')",
          },
          pages: {
            type: "ARRAY" as const,
            items: { type: "NUMBER" as const },
            description: "Optional: specific page numbers to retrieve directly",
          },
        },
        required: ["query"],
      },
    },
  ],
};

function handleSearchPaper(
  callArgs: Record<string, unknown>,
  pdfText: string
): string {
  const chunks = splitIntoPageChunks(pdfText);
  const query = (callArgs.query as string) || "";
  const pages = callArgs.pages as number[] | undefined;

  console.log(`search_paper: query="${query}"${pages ? `, pages=[${pages}]` : ""} (${chunks.length} total pages)`);

  const results = searchChunks(chunks, query, { topK: 5, pages });

  if (results.length === 0) {
    return "No relevant content found for this query.";
  }

  return formatChunksForLLM(results);
}

export class GeminiLLM {
  private genAI: GoogleGenerativeAI;
  private model: GenerativeModel;
  // User requested Gemini 3 preview models
  private modelName = 'gemini-3-flash-preview';

  constructor(apiKey?: string) {
    const key = apiKey || process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error('GEMINI_API_KEY not configured');
    }
    this.genAI = new GoogleGenerativeAI(key);
    this.model = this.genAI.getGenerativeModel({ model: this.modelName });
  }

  async chat(
    history: ChatMessage[],
    newMessage: string,
    context?: string
  ): Promise<ChatResponse> {
    try {
      const tools = [SEARCH_PAPER_TOOL];

      const modelWithTools = this.genAI.getGenerativeModel({
        model: this.modelName,
        tools: tools,
        systemInstruction: SYSTEM_INSTRUCTION,
      });

      const chat = modelWithTools.startChat({
        history: history,
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 4096,
        },
      });

      let result = await chat.sendMessage(newMessage);
      let response = await result.response;
      let functionCalls = response.functionCalls();

      // Handle function calls loop (may call search_paper multiple times)
      while (functionCalls && functionCalls.length > 0) {
        const call = functionCalls[0];
        if (call.name === "search_paper" && context) {
          const searchResult = handleSearchPaper(
            (call.args as Record<string, unknown>) || {},
            context
          );

          result = await chat.sendMessage([
            {
              functionResponse: {
                name: "search_paper",
                response: { content: searchResult },
              },
            },
          ]);
          response = await result.response;
          functionCalls = response.functionCalls();
        } else {
          break;
        }
      }

      const text = response.text();
      return { text };
    } catch (error) {
      console.error("Gemini Chat error:", error);
      throw error;
    }
  }

  async *chatStream(
    history: ChatMessage[],
    newMessage: string,
    context?: string
  ): AsyncGenerator<string, void, unknown> {
    try {
      const tools = [SEARCH_PAPER_TOOL];

      const modelWithTools = this.genAI.getGenerativeModel({
        model: this.modelName,
        tools: tools,
        systemInstruction: SYSTEM_INSTRUCTION,
      });

      const chat = modelWithTools.startChat({
        history: history,
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 4096,
        },
      });

      // Yield initial status
      yield `${STATUS_PREFIX}Analyzing your question...${STATUS_SUFFIX}`;

      // Use non-streaming sendMessage to handle function calls reliably.
      let result = await chat.sendMessage(newMessage);
      let response = await result.response;
      let functionCalls = response.functionCalls();
      let searchCount = 0;

      while (functionCalls && functionCalls.length > 0) {
        const call = functionCalls[0];
        if (call.name === "search_paper" && context) {
          const args = (call.args as Record<string, unknown>) || {};
          const query = (args.query as string) || "";
          const pages = args.pages as number[] | undefined;
          searchCount++;

          // Yield status about what we're searching for
          if (pages && pages.length > 0) {
            yield `${STATUS_PREFIX}Reading page${pages.length > 1 ? "s" : ""} ${pages.join(", ")}...${STATUS_SUFFIX}`;
          } else if (query) {
            yield `${STATUS_PREFIX}Searching for "${query}"...${STATUS_SUFFIX}`;
          }

          const searchResult = handleSearchPaper(args, context);

          // Yield status about results found
          const pageMatches = searchResult.match(/\[Page \d+\]/g);
          if (pageMatches) {
            yield `${STATUS_PREFIX}Found relevant content on ${pageMatches.length} page${pageMatches.length > 1 ? "s" : ""}${STATUS_SUFFIX}`;
          }

          result = await chat.sendMessage([
            {
              functionResponse: {
                name: "search_paper",
                response: { content: searchResult },
              },
            },
          ]);
          response = await result.response;
          functionCalls = response.functionCalls();
        } else {
          break;
        }
      }

      if (searchCount > 0) {
        yield `${STATUS_PREFIX}Writing response...${STATUS_SUFFIX}`;
      }

      // Yield the final text response
      const text = response.text();
      if (text) yield text;
    } catch (error) {
      console.error("Gemini Stream error:", error);
      yield "Error generating response.";
    }
  }
}

// Singleton instance
let geminiInstance: GeminiLLM | null = null;

export function getGeminiLLM(): GeminiLLM {
  if (!geminiInstance) {
    geminiInstance = new GeminiLLM();
  }
  return geminiInstance;
}
