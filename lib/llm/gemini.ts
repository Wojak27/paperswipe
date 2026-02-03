import { GoogleGenerativeAI, GenerativeModel } from "@google/generative-ai";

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
      // Define the tool
      const tools = [
        {
          functionDeclarations: [
            {
              name: "get_paper_content",
              description: "Retrieves the full text content of the academic paper currently being discussed. Use this whenever you need to reference, summarize, or answer questions about the paper.",
            },
          ],
        },
      ];

      // Initialize model with tools
      const modelWithTools = this.genAI.getGenerativeModel({ 
          model: this.modelName,
          tools: tools
      });

      const chat = modelWithTools.startChat({
        history: history,
        generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 8192, // Increased for long paper context
        }
      });

      let result = await chat.sendMessage(newMessage);
      let response = await result.response;
      let functionCalls = response.functionCalls();

      // Handle function calls loop
      while (functionCalls && functionCalls.length > 0) {
          const call = functionCalls[0];
          if (call.name === "get_paper_content") {
              const paperText = context || "No paper content available.";
              console.log("Gemini requested paper content. Providing text...");
              
              // Send the function result back to the model
              result = await chat.sendMessage([
                  {
                      functionResponse: {
                          name: "get_paper_content",
                          response: { content: paperText }
                      }
                  }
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
      console.error('Gemini Chat error:', error);
      throw error;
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
