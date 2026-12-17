import type { Metadata } from "next";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Contributing & License",
  description:
    "How to contribute to PaperSwipe: development workflow, project structure, tests, and the PolyForm Noncommercial license.",
};

export default function ContributingPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Contributing &amp; License</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        Bug reports, fixes and new features are welcome. This page covers the development workflow and the license
        terms.
      </p>

      <h2>Development workflow</h2>
      <pre><code>{`pnpm dev      # dev server at http://localhost:3000
pnpm lint     # ESLint
pnpm test     # unit tests (Vitest)
pnpm build    # production build`}</code></pre>
      <ol>
        <li>For anything bigger than a small fix, open an issue first so we can agree on the approach.</li>
        <li>Fork the repository and branch from <code>main</code>.</li>
        <li>Keep each pull request focused on one change, and make sure lint and tests pass.</li>
      </ol>

      <h2>Project structure</h2>
      <table>
        <thead>
          <tr><th>Path</th><th>Contents</th></tr>
        </thead>
        <tbody>
          <tr><td><code>app/</code></td><td>Pages and API routes (Next.js App Router)</td></tr>
          <tr><td><code>components/</code></td><td>React components; <code>ui/</code> holds the shadcn/ui primitives</td></tr>
          <tr><td><code>lib/</code></td><td>Business logic: recommendations, quotas, paper sources, PDF handling</td></tr>
          <tr><td><code>lib/ai/</code>, <code>lib/llm/</code></td><td>AI provider configuration and clients</td></tr>
          <tr><td><code>supabase/migrations/</code></td><td>Database schema and row-level-security policies</td></tr>
          <tr><td><code>extension/</code></td><td>Browser extension</td></tr>
          <tr><td><code>tests/</code></td><td>Unit and integration tests</td></tr>
        </tbody>
      </table>

      <h2>Database changes</h2>
      <p>
        Add a new numbered file to <code>supabase/migrations/</code>. Never edit a migration that has already been
        released. Every new table needs row-level security enabled with explicit policies, because the anon key is
        public and Postgres is reachable through the Supabase API.
      </p>

      <h2>Reporting security issues</h2>
      <p>
        Please don&rsquo;t open public issues for vulnerabilities. Report them privately through GitHub security
        advisories on the repository.
      </p>

      <h2>License</h2>
      <p>
        PaperSwipe is <strong>source-available</strong> under the{" "}
        <a href="https://polyformproject.org/licenses/noncommercial/1.0.0">PolyForm Noncommercial License 1.0.0</a>.
      </p>
      <ul>
        <li>
          <strong>Free:</strong> personal use (your own research, study and hobby projects) and use by universities,
          schools, public research institutes, charities and government institutions
        </li>
        <li>
          <strong>Needs a commercial license:</strong> use inside a company, offering PaperSwipe as a hosted or paid
          service, or building it into a commercial product. Contact{" "}
          <a href="mailto:contact@paperswipe.co">contact@paperswipe.co</a>
        </li>
      </ul>
      <p>
        By contributing, you agree to the contribution terms in <code>CONTRIBUTING.md</code>. You keep your copyright
        but allow the project to license your contribution, including commercially.
      </p>

      <h2>Support the project</h2>
      <p>
        If PaperSwipe saves you time, you can{" "}
        <a href="https://buymeacoffee.com/wojaczek27" target="_blank" rel="noopener noreferrer">buy me a coffee</a>.
      </p>

      <WikiPagination slug="contributing" />
    </article>
  );
}
