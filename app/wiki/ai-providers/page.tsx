import type { Metadata } from "next";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "AI Providers & Local Models",
  description:
    "Run PaperSwipe's AI features on OpenAI, Anthropic, Gemini, OpenRouter, Groq, Mistral, DeepSeek or Together, or locally with Ollama, LM Studio, llama.cpp or vLLM.",
};

export default function AIProvidersPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">AI Providers &amp; Local Models</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        The paper chat, collection agent, chat summaries, onboarding query generation and email personalisation can all
        run on the provider of your choice. You can also run them fully offline on your own hardware.
      </p>

      <h2>Supported providers</h2>
      <table>
        <thead>
          <tr><th>Type</th><th><code>AI_PROVIDER</code></th><th>Key variable</th></tr>
        </thead>
        <tbody>
          <tr><td>Hosted</td><td><code>gemini</code></td><td><code>GEMINI_API_KEY</code></td></tr>
          <tr><td>Hosted</td><td><code>openai</code></td><td><code>OPENAI_API_KEY</code></td></tr>
          <tr><td>Hosted</td><td><code>anthropic</code></td><td><code>ANTHROPIC_API_KEY</code></td></tr>
          <tr><td>Hosted</td><td><code>openrouter</code></td><td><code>OPENROUTER_API_KEY</code></td></tr>
          <tr><td>Hosted</td><td><code>groq</code>, <code>mistral</code>, <code>deepseek</code>, <code>together</code></td><td><code>GROQ_API_KEY</code>, etc.</td></tr>
          <tr><td>Local</td><td><code>ollama</code></td><td>none (default <code>http://localhost:11434/v1</code>)</td></tr>
          <tr><td>Local</td><td><code>lmstudio</code></td><td>none (default <code>http://localhost:1234/v1</code>)</td></tr>
          <tr><td>Local</td><td><code>llamacpp</code></td><td>none (default <code>http://localhost:8080/v1</code>)</td></tr>
          <tr><td>Local</td><td><code>vllm</code></td><td>none (default <code>http://localhost:8000/v1</code>)</td></tr>
          <tr><td>Any</td><td><code>custom</code></td><td><code>AI_API_KEY</code> if needed, plus <code>AI_BASE_URL</code></td></tr>
        </tbody>
      </table>
      <p>
        Everything except native Gemini goes through the OpenAI-compatible Chat Completions API, so any server that
        speaks that protocol works with <code>custom</code>.
      </p>

      <h2>One provider for everything</h2>
      <pre><code>{`AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
# AI_MODEL=claude-sonnet-5-5   # optional; each provider has a sensible default`}</code></pre>

      <h2>Running fully local with Ollama</h2>
      <ol>
        <li>Install <a href="https://ollama.com">Ollama</a> and pull a model: <code>ollama pull llama3.1:8b</code></li>
        <li>Configure PaperSwipe:</li>
      </ol>
      <pre><code>{`AI_PROVIDER=ollama
AI_MODEL=llama3.1:8b`}</code></pre>
      <p>
        LM Studio, llama.cpp&rsquo;s <code>llama-server</code> and vLLM work the same way: start the server, set{" "}
        <code>AI_PROVIDER</code>, and set <code>AI_MODEL</code> to the model name the server reports.
      </p>
      <h3>Tips for local models</h3>
      <ul>
        <li>
          <strong>Tool calling.</strong> The paper chat uses a <code>search_paper</code> tool. Models that support tools
          (Llama 3.1+, Qwen 2.5/3, Mistral) work best. For models that don&rsquo;t, set <code>AI_TOOLS=off</code>: the
          relevant pages are then searched first and added to the prompt.
        </li>
        <li>
          <strong>Reasoning models.</strong> <code>&lt;think&gt;</code> blocks from models such as Qwen3 or
          DeepSeek-R1 are stripped automatically.
        </li>
        <li>
          <strong>Networking.</strong> The app server must be able to reach the model server. From Docker, use{" "}
          <code>AI_BASE_URL=http://host.docker.internal:11434/v1</code>. Serverless hosts like Vercel can&rsquo;t reach
          your laptop, so local models are for self-hosted servers.
        </li>
        <li>
          <strong>Speed.</strong> Local requests get a 5-minute timeout by default. You can change it with{" "}
          <code>AI_TIMEOUT_MS</code>.
        </li>
      </ul>

      <h2>Different providers per task</h2>
      <p>
        Each task can override the global setting with <code>AI_&lt;TASK&gt;_PROVIDER</code>,{" "}
        <code>AI_&lt;TASK&gt;_MODEL</code> and <code>AI_&lt;TASK&gt;_BASE_URL</code>.
      </p>
      <table>
        <thead>
          <tr><th>Task</th><th>Used for</th></tr>
        </thead>
        <tbody>
          <tr><td><code>CHAT</code></td><td>Paper chat and collection agent</td></tr>
          <tr><td><code>SUMMARIZE</code></td><td>Condensing long chats</td></tr>
          <tr><td><code>SEED</code></td><td>Generating search queries from your seed papers during onboarding</td></tr>
          <tr><td><code>EMAIL</code></td><td>Personalised recommendation emails</td></tr>
        </tbody>
      </table>
      <pre><code>{`# Strong hosted model for chat, a small local model for everything else
AI_PROVIDER=ollama
AI_MODEL=llama3.1:8b
AI_CHAT_PROVIDER=openai
AI_CHAT_MODEL=gpt-4.1
OPENAI_API_KEY=sk-...`}</code></pre>

      <h2>Read-aloud (text-to-speech)</h2>
      <table>
        <thead>
          <tr><th><code>TTS_PROVIDER</code></th><th>Notes</th></tr>
        </thead>
        <tbody>
          <tr><td><code>gemini</code> (default)</td><td>Uses <code>GEMINI_API_KEY</code></td></tr>
          <tr><td><code>openai</code></td><td>OpenAI, or any OpenAI-compatible <code>/audio/speech</code> server via <code>TTS_BASE_URL</code></td></tr>
          <tr><td><code>none</code></td><td>Disables read-aloud</td></tr>
        </tbody>
      </table>
      <pre><code>{`# Local, free TTS with Kokoro-FastAPI
TTS_PROVIDER=openai
TTS_BASE_URL=http://localhost:8880/v1`}</code></pre>

      <h2>Defaults</h2>
      <p>
        If you set no <code>AI_*</code> variables, chat and summaries use Gemini (<code>GEMINI_API_KEY</code>), while
        query generation and emails use OpenRouter (<code>OPENROUTER_API_KEY</code>). The admin-only blog tooling
        always needs Gemini, because it relies on Google Search grounding and image generation.
      </p>

      <WikiPagination slug="ai-providers" />
    </article>
  );
}
