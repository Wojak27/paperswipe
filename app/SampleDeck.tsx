"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";

const papers = [
  {
    id: "1706.03762", year: 2017, title: "Attention Is All You Need",
    authors: "Ashish Vaswani, Noam Shazeer, Niki Parmar et al.",
    summary: "Can a model translate a sentence without reading it one word at a time? The Transformer uses attention to connect words across a sentence, allowing the model to process them in parallel.",
  },
  {
    id: "1512.03385", year: 2015, title: "Deep Residual Learning for Image Recognition",
    authors: "Kaiming He, Xiangyu Zhang, Shaoqing Ren & Jian Sun",
    summary: "Adding layers can make a network harder to train. A shortcut lets each block learn a correction to its input, making it practical to train image classifiers with more than a hundred layers.",
  },
  {
    id: "1810.04805", year: 2018, title: "BERT",
    subtitle: "Pre-training of Deep Bidirectional Transformers for Language Understanding",
    authors: "Jacob Devlin, Ming-Wei Chang, Kenton Lee & Kristina Toutanova",
    summary: "By hiding words and asking a model to predict them, the authors train it to use context from both directions. The same model can then learn tasks such as answering questions.",
  },
];

export default function SampleDeck() {
  const [choices, setChoices] = useState<boolean[]>([]);
  const start = useRef<number | null>(null);
  const [offset, setOffset] = useState(0);
  const paper = papers[choices.length];
  const saved = papers.filter((_, i) => choices[i]);
  function choose(save: boolean) {
    setChoices(previous => [...previous, save]);
  }
  function release() {
    start.current = null;
    setOffset(0);
  }

  return (
    <div className="min-w-0">
      <div className="flex min-h-[26rem] flex-col overflow-hidden rounded-md border bg-card p-5 sm:p-8">
        <div className="flex flex-wrap justify-between gap-2 border-b pb-4 font-mono text-xs text-muted-foreground">
          <span>Sample deck</span>
          <span>{paper ? `0${choices.length + 1} / 0${papers.length}` : "Complete"}</span>
        </div>
        <div aria-live="polite" className="sr-only">
          {choices.length > 0 && (choices.at(-1) ? "Saved. " : "Skipped. ")}
          {paper?.title ?? `Finished with ${saved.length} saved.`}
        </div>
        {paper ? (
          <>
            <article className="flex-1 touch-pan-y select-none py-6 cursor-grab active:cursor-grabbing"
              style={{ transform: `translateX(${offset / 5}px)` }}
              onPointerDown={e => {
                if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest("a")) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                start.current = e.clientX;
              }}
              onPointerMove={e => {
                if (e.isPrimary && start.current !== null) setOffset(Math.max(-85, Math.min(85, e.clientX - start.current)));
              }}
              onPointerCancel={release}
              onPointerUp={e => {
                if (!e.isPrimary || start.current === null) return;
                const distance = e.clientX - start.current;
                release();
                if (Math.abs(distance) >= 55) choose(distance > 0);
              }}>
              <a className="font-mono text-xs text-[#176b60] hover:underline dark:text-teal-300"
                href={`https://arxiv.org/abs/${paper.id}`} target="_blank" rel="noopener noreferrer">
                arXiv:{paper.id} ↗ · {paper.year}
              </a>
              <h2 className="mt-2 font-serif text-3xl leading-tight">{paper.title}</h2>
              {paper.subtitle && <p className="font-serif text-lg">{paper.subtitle}</p>}
              <p className="mt-2 text-sm text-muted-foreground">{paper.authors}</p>
              <p className="mt-5 leading-relaxed">{paper.summary}</p>
            </article>
            <div className="flex flex-wrap justify-between gap-2 border-t pt-4 text-sm font-semibold">
              <button onClick={() => choose(false)} className="flex min-h-11 items-center gap-2 px-2 hover:underline">
                <ArrowLeft size={17} /> Skip
              </button>
              <button onClick={() => choose(true)} className="flex min-h-11 items-center gap-2 rounded border border-current px-4 text-[#176b60] hover:bg-muted dark:text-teal-300">
                Save <ArrowRight size={17} />
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-start gap-4 pt-6">
            <h2 className="font-serif text-3xl">Your sample list</h2>
            <p className="text-sm text-muted-foreground">{saved.length} saved in this demo only.</p>
            {saved.map(item => (
              <a key={item.id} href={`https://arxiv.org/abs/${item.id}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{item.title} ↗</a>
            ))}
            <button className="mt-auto flex min-h-11 items-center gap-2 font-semibold" onClick={() => setChoices([])}>
              <RotateCcw size={16} /> Try again
            </button>
          </div>
        )}
      </div>
      <p className="mt-4 text-center text-xs text-muted-foreground">
        Swipe or tap · Demo saves stay on this page
      </p>
    </div>
  );
}
