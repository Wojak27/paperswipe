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

const SYSTEM_INSTRUCTION = `You are a helpful research assistant analyzing an academic paper.

You have a tool called "search_paper" that lets you search the paper by topic or request specific pages. Use it to find relevant sections before answering. You can call it multiple times if needed (e.g. first search for "methodology", then "results").

IMPORTANT: When referencing, quoting, or discussing any content from the paper, you MUST include clickable page references using this exact markdown link format: [Page N](#page-N) where N is the page number.

Examples:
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
          temperature: 0.5,
          maxOutputTokens: 8192,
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
          temperature: 0.5,
          maxOutputTokens: 8192,
        },
      });

      // Use non-streaming sendMessage to handle function calls reliably.
      // Streaming + function calls in the Gemini SDK causes history ordering
      // errors ("function response must immediately follow function call").
      let result = await chat.sendMessage(newMessage);
      let response = await result.response;
      let functionCalls = response.functionCalls();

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
