export interface BlogPost {
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  readTime: string;
  publishedAt: string;
  tags: string[];
  excerpt: string;
  sourceUrl: string;
  content: string;
}

export const blogPosts: BlogPost[] = [
  {
    slug: 'how-to-read-a-paper',
    title: 'How to Read a Research Paper',
    subtitle: "S. Keshav's Three-Pass Approach",
    author: 'S. Keshav',
    readTime: '8 min read',
    publishedAt: '2025-01-15',
    tags: ['reading', 'fundamentals'],
    excerpt:
      'Most researchers waste hours reading papers linearly. The three-pass method teaches you to extract what you need in minutes — and go deep only when it matters.',
    sourceUrl: 'https://web.stanford.edu/class/ee384m/Handouts/HowtoReadPaper.pdf',
    content: `## Introduction

Every researcher reads papers — but very few have been taught *how* to read them. The default approach is to start at the abstract and slog through to the references, hoping the key ideas eventually click. This is slow, exhausting, and often ineffective.

In his widely-cited paper [*"How to Read a Paper"*](https://web.stanford.edu/class/ee384m/Handouts/HowtoReadPaper.pdf), S. Keshav proposes a disciplined alternative: **the three-pass approach**. Instead of reading a paper once from start to finish, you make three passes — each with a different goal, depth, and time commitment. The result is that you spend your time proportional to your actual need.

---

## The Three-Pass Method

### Pass 1: The Bird's-Eye View (5–10 minutes)

The goal of the first pass is a quick scan to decide whether the paper deserves more of your time.

**What to read:**
- Title, abstract, and introduction
- Section and sub-section headings (skip the body)
- Conclusions
- Glance at the references — check which ones you already know

**After this pass, you should be able to answer:**
1. **Category** — What type of paper is this? (measurement study, analysis of an existing system, description of a new technique?)
2. **Context** — Which other papers is it related to? What theoretical bases does it use?
3. **Correctness** — Do the assumptions appear valid?
4. **Contributions** — What are the paper's main contributions?
5. **Clarity** — Is it well written?

This is enough to decide: *Do I need to keep reading?* Most papers you encounter (in alerts, reference lists, or recommendations) will be filtered out after Pass 1.

### Pass 2: Grasping the Content (up to 1 hour)

In the second pass, you read the paper with greater care — but still skip over details like proofs or complex derivations.

**What to do:**
- Read the paper in full, but don't get stuck on dense math or unfamiliar jargon
- Note down key points, mark important figures and diagrams
- Pay special attention to figures, diagrams, and graphs — are the axes labelled correctly? Are error bars shown? Are the results statistically significant?
- Jot down terms or references you don't understand, to look up later

**After this pass, you should be able to:**
- Summarise the main thrust of the paper with supporting evidence to someone else
- Identify the parts you still don't fully understand

For most papers — even ones in your own area — two passes are enough. You'll have a working understanding that lets you cite the paper, discuss it in lab meetings, or decide if it's relevant to your own work.

### Pass 3: Virtually Re-Implementing (4–5 hours)

The third pass is for papers that are critical to your research. The goal is full, deep understanding.

**What to do:**
- Mentally (or actually) re-derive every proof, recreate every figure, challenge every assumption
- Identify and question every assumption in every statement
- Think about how *you* would have approached the problem — then compare your approach to the authors'
- Note ideas for future work

**After this pass, you should be able to:**
- Reconstruct the entire paper from memory
- Identify its strengths and weaknesses
- Pinpoint implicit assumptions, missing citations, and potential issues with experimental or analytical techniques

---

## Key Takeaways

- **Not every paper deserves your full attention.** The three-pass method is fundamentally about *triage* — spending your limited reading time where it matters most.
- **Reading is iterative, not linear.** Each pass adds a layer of understanding. You build up from a sketch to a full picture.
- **The first pass is the most important.** It lets you filter hundreds of papers down to the few dozen that actually matter for your work.
- **Use the method for literature surveys.** Keshav recommends using Pass 1 on papers from keyword searches, then snowballing through shared references and key authors to map an entire field.

---

## The Template

Use this checklist when you sit down with a new paper:

| Pass | Time | Goal | Output |
|------|------|------|--------|
| **1** | 5–10 min | Should I read this? | Category, context, contributions |
| **2** | Up to 1 hr | What does it say? | Summary you can explain to others |
| **3** | 4–5 hrs | Could I reproduce this? | Deep understanding, critique, new ideas |

Most papers need only Pass 1. Important papers get Pass 2. Only the papers central to your research need Pass 3.

---

*Based on [*"How to Read a Paper"*](https://web.stanford.edu/class/ee384m/Handouts/HowtoReadPaper.pdf) by S. Keshav, University of Waterloo.*`,
  },
  {
    slug: 'how-to-write-a-paper',
    title: 'How to Write a Research Paper',
    subtitle: "Whitesides' Outline-First Method",
    author: 'George Whitesides',
    readTime: '9 min read',
    publishedAt: '2025-01-22',
    tags: ['writing', 'process'],
    excerpt:
      'A paper is not a report of research that has already been done — it is the final stage of the research itself. Whitesides\' outline-first method changes how you think about writing.',
    sourceUrl: 'https://doi.org/10.1002/adma.200400767',
    content: `## Introduction

Most graduate students treat writing as the thing you do *after* the research is finished. You run the experiments, analyse the data, and then sit down to "write it up." George Whitesides — one of the most prolific chemists in history — argues this is exactly backwards.

In his influential guide [*"Whitesides' Group: Writing a Paper"*](https://doi.org/10.1002/adma.200400767), he makes a deceptively simple claim: **writing is not a report of research — it is the final stage of the research itself.** The act of organising your thoughts on paper exposes gaps in logic, missing experiments, and weak arguments *before* you submit.

His method centres on one tool: **the outline.**

---

## The Outline-First Method

### Start with an Outline, Not a Draft

Whitesides' cardinal rule is: **never start writing a paper by writing prose.** Start with an outline — and start it early, ideally as soon as you have a hypothesis or preliminary results.

The outline is a living document. It evolves as your research progresses. By the time you sit down to write the first full draft, the outline has already done the hard intellectual work of organising your argument.

### The Anatomy of the Outline

1. **Title** — A working title that captures the main point (it will change)
2. **Abstract** — A 3-4 sentence placeholder: what's the problem, what did you do, what did you find?
3. **Introduction** — Why should anyone care? What gap does this fill?
4. **Results and Discussion** — The core. Each section answers one question:
   - State the question the experiment addresses
   - Describe the experiment (briefly)
   - Present the results (use figures)
   - Interpret: what does this mean?
5. **Conclusions** — What did you prove? What should people do differently?
6. **Experimental Section** — Methods in enough detail to reproduce

### Key Principles

**Figures come first.** Whitesides emphasises that you should assemble your figures and tables before writing any text. The figures *are* the story. The text exists to walk the reader through them.

**Each figure needs a purpose.** For every figure, write a caption that explains what the reader should see. If you can't write a clear caption, the figure isn't ready — or isn't needed.

**Iterate the outline, not the prose.** It's far easier to rearrange sections in an outline than to restructure a full draft. Move pieces around, delete sections, add new ones. The outline is cheap to change; a draft is expensive to change.

**Write for the reader, not for yourself.** A common mistake is to organise the paper in the order you did the experiments. But the reader doesn't care about your chronological journey. Organise by *logic*, not by *timeline*.

---

## Key Takeaways

- **Writing = Thinking.** If you can't explain your results clearly on paper, you don't understand them well enough yet. Writing exposes the gaps.
- **Start early.** Don't wait until all experiments are done. Begin the outline when you start the research. Let the outline guide what experiments you still need to run.
- **Figures are the backbone.** The paper is built around figures, not around text. If the figures tell a clear story, the paper almost writes itself.
- **Outlines are cheap, drafts are expensive.** Reorganise at the outline stage, not after you've written 5,000 words of prose.
- **The introduction sells the paper.** Readers decide in the first paragraph whether to keep reading. Make the problem vivid and the gap clear.

---

## The Template

Whitesides' paper-writing workflow:

| Step | Action |
|------|--------|
| **1** | Write a working title and 3-sentence abstract |
| **2** | List the key figures/tables you have (or need) |
| **3** | Arrange figures in a logical order — this is your story arc |
| **4** | Build the outline: one section per logical step in the argument |
| **5** | Write figure captions — these force clarity |
| **6** | Fill in the outline with rough prose |
| **7** | Revise: cut jargon, tighten logic, ensure every paragraph earns its place |
| **8** | Write the final abstract and title last |

The key insight: **steps 1–5 happen before any "real writing."** By the time you write prose, the hard thinking is done.

---

*Based on [*"Whitesides' Group: Writing a Paper"*](https://doi.org/10.1002/adma.200400767) by George M. Whitesides, Harvard University. Published in Advanced Materials, 2004.*`,
  },
  {
    slug: 'structuring-research-papers',
    title: 'How to Structure a Research Paper',
    subtitle: 'The Hourglass Model and C-C-C Framework by Mensh & Kording',
    author: 'Brett Mensh & Konrad Kording',
    readTime: '10 min read',
    publishedAt: '2025-01-29',
    tags: ['writing', 'structure'],
    excerpt:
      'Most papers fail not because the science is bad, but because the structure is. The C-C-C framework — Context, Content, Conclusion — applied at every scale from paragraph to paper, is the fix.',
    sourceUrl:
      'https://journals.plos.org/ploscompbiol/article?id=10.1371/journal.pcbi.1005619',
    content: `## Introduction

You can have brilliant results and still write a paper that nobody understands. The problem is rarely the science — it's the *structure*. Readers get lost when the argument zig-zags, when paragraphs don't connect, or when the conclusion feels disconnected from the introduction.

In [*"Ten Simple Rules for Structuring Papers"*](https://journals.plos.org/ploscompbiol/article?id=10.1371/journal.pcbi.1005619), Brett Mensh and Konrad Kording distil decades of writing advice into a single, scalable framework. Their core idea: **the same three-part structure — Context, Content, Conclusion — should repeat at every level**, from the whole paper down to individual paragraphs.

---

## The 10 Rules

### Principles (Rules 1–4)

**Rule 1: Focus your paper on a single central contribution.**
Your paper should make *one* point. Everything — the title, the abstract, the figures — should serve that one point. If you find yourself making two points, you may have two papers.

**Rule 2: Write for the naive reader, not for yourself.**
You are the world's worst judge of what's clear in your own paper. Assume the reader knows less than you think. Define terms, explain choices, provide context.

**Rule 3: Use the Context–Content–Conclusion (C-C-C) structure at every scale.**
This is the central insight of the paper. Apply it to:
- **The whole paper** — Introduction (context), Results (content), Discussion (conclusion)
- **Each section** — Opening paragraph sets context, body delivers content, closing paragraph draws conclusion
- **Each paragraph** — First sentence provides context, middle sentences deliver content, last sentence offers the takeaway

**Rule 4: Optimise your logical flow.**
Avoid "zig-zag" arguments where the reader must jump between unrelated ideas. Use parallelism: if you introduce three experiments, discuss them in the same order. Each sentence should follow logically from the previous one.

### Paper Components (Rules 5–8)

**Rule 5: The abstract should tell a complete story.**
An abstract is not a teaser — it's a miniature paper. It must contain all three C-C-C elements: the context (why this matters), the content (what you did and found), and the conclusion (what it means).

**Rule 6: The introduction should communicate the paper's significance.**
Your introduction has one job: make the reader believe your work matters. Do this by identifying a *gap* — something the field doesn't know, can't do, or hasn't resolved. Your paper fills that gap.

Structure: Known → Unknown → Your contribution (what this paper does to resolve the unknown).

**Rule 7: Results should present logical statements supported by figures.**
Each results section should read as a logical argument, not a data dump. Lead with the claim, then support it with evidence (figures, tables, statistics). Don't present results chronologically — present them *logically*.

**Rule 8: The discussion explains how your work fills the gap.**
Circle back to the gap you identified in the introduction. Explain how your findings address it, acknowledge limitations, and suggest future directions.

### Process (Rules 9–10)

**Rule 9: Spend your time where it has the most impact.**
The title, abstract, and figures reach the most readers. Invest disproportionate effort in these elements. Most people will only ever read your abstract — make it count.

**Rule 10: Seek feedback early and often.**
Don't write in isolation. Share drafts, outlines, and even just your abstract with colleagues. Outside readers will catch logical gaps that you've become blind to.

---

## The Hourglass Model

The paper follows an hourglass shape:

\`\`\`
  ╔══════════════════════╗
  ║   Introduction       ║  ← Wide: broad context
  ╠══════════════════════╣
  ║      Methods         ║
  ║      Results         ║  ← Narrow: your specific work
  ╠══════════════════════╣
  ║   Discussion         ║  ← Wide: broad implications
  ╚══════════════════════╝
\`\`\`

The **introduction** starts broad (the big picture) and narrows to your specific question. The **results** are tightly focused on your contribution. The **discussion** widens back out — connecting your findings to the bigger picture and suggesting implications.

---

## Key Takeaways

- **One paper, one point.** If your paper makes multiple disconnected contributions, split it.
- **C-C-C works at every level.** The same Context → Content → Conclusion rhythm applies to the whole paper, each section, and each paragraph.
- **The gap drives the paper.** Your introduction identifies a gap in knowledge; your results fill it; your discussion explains why the gap being filled matters.
- **Logical flow > chronological flow.** Never organise by the order you did things. Organise by what makes the argument easiest to follow.
- **Invest in what's most read.** Title → Abstract → Figures → Introduction. That's the order of readership. Spend your effort accordingly.

---

## The Template

The C-C-C framework applied at three scales:

| Scale | Context | Content | Conclusion |
|-------|---------|---------|------------|
| **Paper** | Introduction: the gap | Results: your findings | Discussion: implications |
| **Section** | Opening paragraph | Body paragraphs | Closing paragraph |
| **Paragraph** | First sentence | Middle sentences | Last sentence |

---

*Based on [*"Ten Simple Rules for Structuring Papers"*](https://journals.plos.org/ploscompbiol/article?id=10.1371/journal.pcbi.1005619) by Brett Mensh and Konrad Kording. Published in PLOS Computational Biology, 2017.*`,
  },
  {
    slug: 'giving-a-research-talk',
    title: 'How to Give a Research Talk',
    subtitle: "Simon Peyton Jones' Guide to Presenting Your Work",
    author: 'Simon Peyton Jones',
    readTime: '9 min read',
    publishedAt: '2025-02-05',
    tags: ['presenting', 'communication'],
    excerpt:
      "The biggest mistake in research talks? Saving the punchline for the end. Peyton Jones' method flips the script: give away your main result immediately and spend the rest making the audience understand why it's exciting.",
    sourceUrl:
      'https://www.microsoft.com/en-us/research/academic-program/give-great-research-talk/',
    content: `## Introduction

You've spent months — maybe years — on a piece of research. Now you have 20 minutes to convince a room full of people that it matters. What do you do?

Most researchers make the same mistake: they structure their talk like a mystery novel. They describe the problem, walk through the methodology step by step, and finally reveal the result at the end. The audience, meanwhile, has been lost since slide 5.

Simon Peyton Jones — a principal researcher at Microsoft Research and a legendary speaker in computer science — offers a radically different approach in his guide [*"How to Give a Good Research Talk"*](https://www.microsoft.com/en-us/research/academic-program/give-great-research-talk/). His core principle: **don't save the punchline for the end.**

---

## The Method

### 1. Give Away the Punchline Immediately

Start with your main result. In the first two minutes, the audience should know:
- What problem you're solving
- What your key idea or result is
- Why it matters

This is counterintuitive. It feels like you're spoiling the story. But a talk is not a novel — it's a *gift*. Your audience didn't come to be surprised; they came to *learn*. When they know the destination, they can follow the journey.

### 2. Make the Audience Feel Smart, Not Stupid

Your talk should leave the audience feeling "I understood that, and it was really interesting" — not "I didn't understand a word, that speaker must be very clever."

**Practical implications:**
- Use concrete examples before abstract generalisations
- Define every term before you use it
- Show one clear example that illustrates your idea, rather than listing five results
- Cut anything that isn't essential for understanding your main point

### 3. The Structure of a Good Talk

Peyton Jones recommends this structure:

1. **The Problem** (2 minutes) — Here's the problem. It matters because...
2. **Your Key Idea** (2 minutes) — Here's my approach / result / insight
3. **The Details** (the bulk of the talk) — Here's how it works, with one worked example
4. **Results and Comparison** (brief) — Here's how it performed / what it showed
5. **What's Next** (1 minute) — Here's what this opens up

Notice: the "punchline" (your key idea) is in position 2, not position 5. The details exist to *explain* the idea, not to build towards it.

### 4. Slides as Visual Aids, Not Manuscripts

- **One idea per slide.** If you need two ideas, make two slides.
- **Minimal text.** Slides are prompts for *you*, not reading material for the audience.
- **Use figures, diagrams, and animations.** Show, don't tell. A picture of your system architecture is worth ten bullet points.
- **No walls of code.** If you must show code, highlight the 3 lines that matter and grey out the rest.

### 5. Preparation and Delivery

- **Practice out loud.** Not in your head — out loud, to a real person if possible. You will discover that sentences that looked fine on paper are impossible to say.
- **Time yourself.** Going over time is disrespectful to the audience and the next speaker. Cut slides rather than speak faster.
- **Anticipate questions.** Have backup slides for the obvious questions. This shows depth and preparation.
- **Make eye contact.** Talk to the audience, not to your slides.

---

## Key Takeaways

- **Lead with the result.** The audience should know your main contribution within the first two minutes. Everything else is elaboration.
- **One talk, one idea.** Don't try to present your entire thesis. Pick the one idea you most want the audience to remember, and build the talk around it.
- **Examples beat generalisations.** A single concrete, worked example is more persuasive than a dozen abstract claims.
- **Respect the audience's intelligence, not their knowledge.** They're smart people who happen to not know your specific work. Bridge the gap with clarity, not with dumbing down.
- **Slides support you — they don't replace you.** You are the talk. The slides are just visual aids.

---

## The Template

A framework for structuring your next research talk:

| Section | Time (20 min talk) | Goal |
|---------|-------------------|------|
| **Problem & Motivation** | 2 min | Why should anyone care? |
| **Your Key Idea** | 2 min | What's the punchline? (Give it away now!) |
| **Worked Example** | 8–10 min | Walk through one example in detail |
| **Results** | 3–4 min | Evidence that it works |
| **Future Work & Close** | 2 min | What's next? Memorable closing thought |

**Preparation checklist:**
- Can you state your main idea in one sentence?
- Does every slide serve that one idea?
- Have you practised out loud at least twice?
- Are you under time?

---

*Based on [*"How to Give a Good Research Talk"*](https://www.microsoft.com/en-us/research/academic-program/give-great-research-talk/) by Simon Peyton Jones, Microsoft Research.*`,
  },
  {
    slug: 'you-and-your-research',
    title: 'You and Your Research',
    subtitle: "Richard Hamming on What Makes Great Researchers Great",
    author: 'Richard Hamming',
    readTime: '11 min read',
    publishedAt: '2025-02-12',
    tags: ['career', 'mindset'],
    excerpt:
      'After decades at Bell Labs alongside Shannon, Feynman, and Fermi, Hamming asked a dangerous question: why do some scientists do Nobel-Prize-level work while others — equally talented — are forgotten?',
    sourceUrl: 'https://www.cs.virginia.edu/~robins/YouAndYourResearch.html',
    content: `## Introduction

In 1986, Richard Hamming — mathematician, computing pioneer, and longtime researcher at Bell Labs — gave a talk to a room of young scientists at Bellcore. The topic was uncomfortable: [*"You and Your Research"*](https://www.cs.virginia.edu/~robins/YouAndYourResearch.html).

Hamming had spent decades working alongside some of the greatest minds of the 20th century — Claude Shannon, Richard Feynman, Enrico Fermi, Hans Bethe. He watched some of them produce world-changing work. And he watched others — equally brilliant — fade into obscurity. His question was simple: *What made the difference?*

The answer, he argued, was not talent, not luck, and not resources. It was a set of habits, choices, and attitudes that anyone could adopt.

---

## The Core Ideas

### Work on Important Problems

This is Hamming's central thesis, and it's more radical than it sounds.

> "If what you are doing is not important, and if you don't think it is going to lead to something important, why are you working on it?"

Most scientists spend their careers on problems they themselves believe are unimportant. They work hard, they publish papers, they get promotions — but they never make a dent in their field. The reason, Hamming argues, is not lack of ability but lack of *ambition in problem selection*.

He doesn't mean you should only work on problems that are already recognised as important. He means you should work on problems where you have a *reasonable angle of attack* and where success would genuinely matter.

**The "Friday afternoon" practice:** Hamming dedicated Friday afternoons to what he called "Great Thoughts" — stepping back from daily work to ask: What are the important problems in my field? What would it take to solve them? Am I working on any of them? This deliberate reflection kept him oriented toward significance.

### Luck Favours the Prepared Mind

Hamming acknowledged the role of luck in great discoveries. But he quoted Pasteur: *"Luck favours the prepared mind."*

Newton, Hamming points out, was not the only person to notice an apple falling. But he was the one with the mathematical preparation and the intellectual courage to ask *why*. The "lucky" break comes to many people — only the prepared recognise it and act.

He also observed that great scientists seem to have luck *repeatedly*. Shannon didn't have one breakthrough — he had a dozen. This pattern suggests that what we call "luck" is mostly *positioning*: working in the right area, staying alert to anomalies, and being willing to follow unexpected threads.

### Courage and the Willingness to Be Wrong

Great researchers have a kind of intellectual courage that is rare. They are willing to ask questions that seem stupid, pursue ideas that seem crazy, and challenge assumptions that everyone else takes for granted.

Hamming cites Shannon's work on information theory. Shannon asked: *"What would the average random code do?"* This was, at the time, an almost absurd question. But by answering it, he founded an entire field. The question took courage — the willingness to look foolish in pursuit of something fundamental.

### Open Doors and Broad Engagement

Hamming noticed that researchers who kept their office doors open — both literally and figuratively — consistently produced more important work than those who worked in isolation.

The reason: great research rarely comes from deep expertise in one narrow topic. It comes from *connections* between ideas. Researchers with open doors are exposed to a wider range of problems, perspectives, and accidents. They overhear conversations, get drawn into unexpected collaborations, and notice patterns that siloed researchers miss.

The closed-door researcher might be more "productive" in the short term, but the open-door researcher is more *significant* in the long run.

### Presentation Matters as Much as Discovery

Hamming was emphatic on this point: if you do great work but can't communicate it, it's as if you didn't do it at all.

> "You should spend at least as much time in the polish and presentation of your work as you did in the doing of it."

This means writing clear papers, giving compelling talks, and explaining your work to people outside your sub-field. The researchers who had the most impact were not always the ones with the best results — they were the ones who could *sell* their results.

### Don't Fight the System

Many researchers waste enormous energy fighting their institutions — complaining about bureaucracy, dress codes, committee assignments, and funding processes. Hamming's advice: **work within the system, not against it.**

This doesn't mean being a conformist. It means picking your battles strategically. The energy you spend protesting a minor policy is energy you're not spending on research. The researchers who accomplished the most learned to navigate institutional constraints without letting those constraints define their careers.

### The Danger of Comfort

Perhaps Hamming's most uncomfortable observation: success can be an enemy of future success. Once a researcher has a productive area, they tend to stay there — even after the area has been mined out. They become experts in something that no longer matters.

Hamming recommends periodically shifting to adjacent research areas — roughly every 7-10 years. This prevents stagnation and brings fresh perspective. It feels risky. That's the point.

---

## Key Takeaways

- **Choose problems by importance, not by familiarity.** Ask yourself regularly: if I solve this problem, will anyone care?
- **Prepare broadly.** Luck isn't random — it favours the researcher who has deep knowledge and wide curiosity.
- **Have courage.** The safe problem is rarely the important one. Be willing to fail at something that matters.
- **Stay connected.** Open doors, attend seminars outside your field, engage with people who think differently than you.
- **Communicate your work.** A result that nobody knows about might as well not exist. Invest in writing and presenting.
- **Don't let comfort kill ambition.** Periodically re-evaluate whether you're working on the right problems, or just the familiar ones.
- **Dedicate time to think big.** Hamming's "Great Thoughts Friday" is a practice worth adopting.

---

## The Template

Hamming's framework for pursuing important work:

| Practice | Description |
|----------|-------------|
| **Problem audit** | Regularly list the most important problems in your field. Are you working on any of them? |
| **"Great Thoughts" time** | Block out regular time (weekly or monthly) for big-picture reflection, not day-to-day tasks |
| **Prepared mind** | Stay broadly read. Attend talks outside your area. Follow anomalies and surprises. |
| **Courage check** | Ask yourself: am I avoiding a problem because it's hard, or because it's unimportant? These are very different reasons. |
| **Communication investment** | Spend as much effort on writing and presenting as on doing the research itself |
| **System navigation** | Save your energy for research, not for institutional battles |
| **Periodic reinvention** | Every few years, honestly assess whether your current direction still leads somewhere important |

---

*Based on [*"You and Your Research"*](https://www.cs.virginia.edu/~robins/YouAndYourResearch.html), a talk by Richard Hamming delivered at Bellcore, 1986.*`,
  },
];

export function getBlogPost(slug: string): BlogPost | undefined {
  return blogPosts.find((p) => p.slug === slug);
}

export function getAllSlugs(): string[] {
  return blogPosts.map((p) => p.slug);
}
