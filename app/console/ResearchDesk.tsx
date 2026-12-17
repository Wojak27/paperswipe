'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, Cloud, Laptop, Loader2 } from 'lucide-react';
import type { ChatModel } from '@/lib/ai/chat-models';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import ProjectAgent, { type ProjectAgentProps } from '@/components/project-management/ProjectAgent';

type Collection = { id: string; name: string };

const providerNames: Record<string, string> = {
  ollama: 'Ollama', gemini: 'Google Gemini', openrouter: 'OpenRouter', openai: 'OpenAI',
  anthropic: 'Anthropic', groq: 'Groq', mistral: 'Mistral', deepseek: 'DeepSeek',
  lmstudio: 'LM Studio', llamacpp: 'llama.cpp', vllm: 'vLLM', together: 'Together',
};

function ModelPicker({ models, active, onChange, busy }: {
  models: ChatModel[];
  active: ChatModel;
  onChange: (id: string) => void;
  busy: boolean;
}) {
  const Icon = active.local ? Laptop : Cloud;
  const provider = providerNames[active.provider] ?? active.provider;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" disabled={busy}
          aria-label={`Choose model, ${provider}, ${active.model}`}
          className="inline-flex min-h-9 min-w-0 max-w-full items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-60">
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          <span className="max-w-[13rem] truncate">{active.model}</span>
          <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" collisionPadding={12}
        className="max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto p-1.5">
        <DropdownMenuRadioGroup value={active.id} onValueChange={onChange}>
          {[...new Set(models.map(m => m.provider))].map(name => {
            const group = models.filter(m => m.provider === name);
            return (
              <div key={name} className="border-t py-1 first:border-0">
                <DropdownMenuLabel className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  {providerNames[name] ?? name}
                  <span className="font-normal">{group[0].local ? 'Local' : 'Cloud'}</span>
                </DropdownMenuLabel>
                {group.map(m => (
                  <DropdownMenuRadioItem key={m.id} value={m.id} className="cursor-pointer py-2 [overflow-wrap:anywhere]">
                    {m.model}
                  </DropdownMenuRadioItem>
                ))}
              </div>
            );
          })}
        </DropdownMenuRadioGroup>
        {models.some(m => !m.local) && (
          <p className="border-t px-2 py-2 text-xs leading-5 text-muted-foreground">
            Cloud models receive chat history and selected paper context. Usage may incur charges.
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CollectionChat({ collection, modelId, onBusyChange }: {
  modelId?: string;
  collection: Collection;
  onBusyChange: (busy: boolean) => void;
}) {
  const [papers, setPapers] = useState<ProjectAgentProps['papers'] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/projects/${collection.id}/papers`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!Array.isArray(data.papers)) throw new Error();
        if (!controller.signal.aborted) setPapers(data.papers);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [collection.id, attempt]);

  if (failed) return (
    <p role="alert" className="p-6 text-sm">
      Couldn’t load this collection.{' '}
      <button className="underline" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Try again</button>
    </p>
  );
  if (!papers) return <p role="status" className="flex items-center gap-2 p-6 text-sm"><Loader2 className="size-4 animate-spin" /> Loading papers…</p>;
  return <ProjectAgent readingDesk modelId={modelId} projectId={collection.id} projectName={collection.name}
    papers={papers} onBusyChange={onBusyChange} />;
}

export default function ResearchDesk({ collections, models = [] }: {
  collections: Collection[] | null;
  models?: ChatModel[];
}) {
  const [modelId, setModelId] = useState('');
  const active = models.find(m => m.id === modelId) ?? models[0];
  const [id, setId] = useState('');
  const [busy, setBusy] = useState(false);
  const selected = collections?.find(collection => collection.id === id);

  return (
    <section aria-label="Research agent" className="my-7 min-w-0 overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="font-semibold">Research agent</h2>
          {active && <ModelPicker models={models} active={active} onChange={setModelId} busy={busy} />}
        </div>
        {!!collections?.length && (
          <select aria-label="Research context" value={id} disabled={busy}
            onChange={e => setId(e.target.value)}
            className="min-w-0 max-w-full rounded-md border bg-background px-2 py-2 text-sm sm:max-w-xs">
            <option value="">Search literature</option>
            {collections.map(collection => <option key={collection.id} value={collection.id}>{collection.name}</option>)}
          </select>
        )}
      </div>
      {collections === null && <p className="px-4 pt-2 text-xs text-muted-foreground">Collections unavailable. You can still search OpenAlex.</p>}
      <div className="h-[clamp(27rem,55dvh,36rem)]">
        {/* Preserve the temporary thread while the reader checks a collection. */}
        <div hidden={!!selected} className="h-full">
          <ProjectAgent readingDesk modelId={active?.id} projectId="" projectName="" papers={[]} onBusyChange={setBusy} />
        </div>
        {selected && <CollectionChat modelId={active?.id} key={selected.id} collection={selected} onBusyChange={setBusy} />}
      </div>
    </section>
  );
}
