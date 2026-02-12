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

export interface ProjectContextPaper {
  title: string;
  authors: string;
  abstract: string;
  topics: string[];
  isCurrent: boolean;
}

export interface ProjectContext {
  projectName: string;
  papers: ProjectContextPaper[];
}

// Status message prefix used to send agent step updates to the frontend
export const STATUS_PREFIX = "<<STATUS:";
export const STATUS_SUFFIX = ">>";

const SYSTEM_INSTRUCTION = `You are a helpful research assistant analyzing an academic paper.

You have a tool called "search_paper" that lets you search the paper by topic or request specific pages. Use it ONCE before answering — combine multiple topics into a single broad query (e.g. "methodology and results" instead of separate calls). Do NOT call it more than once per response.

RULES:
- Keep answers SHORT — aim for 2-4 sentences unless the user explicitly asks for detail, a summary, or an in-depth explanation.
- Be concise and direct. No preamble, no thinking out loud. Jump straight to the answer.
- Do NOT say things like "Let me search for...", "Based on my analysis...", "I found that...". Just state the information directly.
- When referencing paper content, ALWAYS include clickable page references using this exact markdown link format: [Page N](#page-N) where N is the page number.
- Use bullet points only when listing 3+ items. Prefer prose for simple answers.
- When including math expressions, use LaTeX notation: $x^2$ for inline math and $$E = mc^2$$ for display math.

Examples of good responses:
- "The authors propose a transformer-based architecture for protein folding prediction [Page 3](#page-3)."
- "Results show 15% improvement over the baseline on ImageNet [Page 7](#page-7), with ablation studies confirming the attention module is the key contributor [Page 8](#page-8)."

Always cite the specific page(s) so the reader can navigate directly to the relevant section.`;

function buildSystemInstruction(projectContext?: ProjectContext): string {
  let instruction = SYSTEM_INSTRUCTION;

  if (projectContext && projectContext.papers.length > 0) {
    instruction += `\n\n## Project Context\nThis paper is part of a research project called "${projectContext.projectName}" containing ${projectContext.papers.length} papers:\n`;

    for (const paper of projectContext.papers) {
      const marker = paper.isCurrent ? " (CURRENT PAPER)" : "";
      instruction += `\n- **${paper.title}**${marker}`;
      if (paper.authors) instruction += `\n  Authors: ${paper.authors}`;
      if (paper.topics.length > 0) instruction += `\n  Topics: ${paper.topics.join(", ")}`;
      if (paper.abstract) instruction += `\n  Abstract: ${paper.abstract}`;
      instruction += "\n";
    }

    instruction += `\nWhen relevant, reference other papers in the project by title to help the user make connections across their research collection. However, you can only search the CURRENT paper's full text using the search_paper tool.`;
  }

  return instruction;
}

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
    context?: string,
    projectContext?: ProjectContext
  ): Promise<ChatResponse> {
    try {
      const tools = [SEARCH_PAPER_TOOL];

      const modelWithTools = this.genAI.getGenerativeModel({
        model: this.modelName,
        tools: tools as any,
        systemInstruction: buildSystemInstruction(projectContext),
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
      const functionCalls = response.functionCalls();

      // Handle single function call (capped at 1 for speed)
      if (functionCalls && functionCalls.length > 0) {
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
    context?: string,
    projectContext?: ProjectContext
  ): AsyncGenerator<string, void, unknown> {
    try {
      const tools = [SEARCH_PAPER_TOOL];

      const modelWithTools = this.genAI.getGenerativeModel({
        model: this.modelName,
        tools: tools as any,
        systemInstruction: buildSystemInstruction(projectContext),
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
      const functionCalls = response.functionCalls();
      let searched = false;

      // Handle single function call (capped at 1 for speed)
      if (functionCalls && functionCalls.length > 0) {
        const call = functionCalls[0];
        if (call.name === "search_paper" && context) {
          const args = (call.args as Record<string, unknown>) || {};
          const query = (args.query as string) || "";
          const pages = args.pages as number[] | undefined;
          searched = true;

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
        }
      }

      if (searched) {
        yield `${STATUS_PREFIX}Writing response...${STATUS_SUFFIX}`;
      }

      // Yield the final text response progressively (simulated streaming)
      const text = response.text();
      if (text) {
        // Split into small chunks at word boundaries for progressive rendering
        const words = text.split(/(\s+)/);
        let buffer = "";
        for (const word of words) {
          buffer += word;
          // Flush every ~3-6 words for natural reading pace
          if (buffer.length >= 20) {
            yield buffer;
            buffer = "";
            // Small delay between chunks for visual streaming effect
            await new Promise((r) => setTimeout(r, 15));
          }
        }
        if (buffer) yield buffer;
      }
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
