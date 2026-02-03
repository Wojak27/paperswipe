import type { BlogPost } from './index';

export const aiMlPosts: BlogPost[] = [
  {
    slug: 'writing-llm-research-paper',
    title: 'How to Write a Research Paper in Large Language Models: The 2026 Guide',
    subtitle: 'Navigating the compute vs. innovation divide and targeting NeurIPS, ICML, and ICLR',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-01-15',
    tags: ['llm', 'ai-ml'],
    excerpt: 'A practical guide to writing LLM research papers in 2026, with a deep focus on compute honesty and what top venues like NeurIPS, ICML, and ICLR expect from your submission.',
    sourceUrl: '',
    group: 'ai-ml',
    image: '/writing-llm-research-paper.png',
    content: `# How to Write a Research Paper in Large Language Models: The 2026 Guide

## Introduction

Large language model research in 2026 occupies an uncomfortable position. The field is simultaneously the most visible area of AI and the most difficult to publish in without massive compute budgets. NeurIPS received over 18,000 submissions in 2025, and a significant fraction involved LLMs. The signal-to-noise ratio is punishing. Reviewers have seen hundreds of "we fine-tuned a model and got +2 on a benchmark" papers and they are exhausted by them.

What separates accepted papers from rejected ones is no longer raw performance. It is *insight*. The best LLM papers in 2026 explain *why* something works, not just *that* it works. They offer mechanistic understanding, novel training paradigms, or rigorous analysis of failure modes. If your paper cannot answer "what did we learn that transfers beyond this specific model and dataset?" it will struggle at top venues.

The venue landscape is well-established. **NeurIPS 2026** (December, Vancouver) uses a double-blind review process with over 12,000 expected submissions. **ICML 2026** (July, Seoul) follows a similar format with a strong preference for theoretical grounding alongside empirical results. **ICLR 2026** (April, Singapore) uses OpenReview with public discussions, meaning your paper will face community scrutiny before and during review. All three venues use 9-page main content limits plus unlimited references.

## The Hook: The Compute Honesty Problem

The defining challenge of LLM research in 2026 is compute transparency. Every reviewer will mentally estimate the GPU hours behind your results and ask: "Could a graduate student reproduce this?"

This is not about gatekeeping. It is about scientific integrity. A paper that claims a novel training technique improved performance by 3% on MMLU but trained on 256 A100s for two weeks has told the reviewer almost nothing about whether the technique itself matters or whether the compute did the heavy lifting. Worse, if the paper omits compute details entirely, reviewers will assume the worst.

Be explicit about your resources. Report the exact GPU type, count, and training duration. Report the total floating-point operations if possible. If you used a pretrained model as a starting point, state which one, which checkpoint, and what the estimated pretraining cost was. This is not optional — it is a minimum standard at NeurIPS and ICML.

The most compelling LLM papers in 2026 demonstrate *compute efficiency*. If your method achieves 90% of GPT-4 level performance using 1% of the compute, that is a far stronger contribution than matching GPT-4 with equivalent resources. Frame your results in terms of the Pareto frontier: performance vs. compute, performance vs. data, performance vs. parameters. Reviewers at ICLR have explicitly called for this framing in recent meta-reviews.

If you are at a resource-constrained lab, lean into it. Some of the most cited LLM papers in recent years came from groups with limited compute who focused on clever data curation, efficient architectures, or training dynamics analysis. Your constraint is your differentiator — own it.

## Step 1: The Literature Review (Don't Skip This)

The LLM literature moves faster than any other subfield in computer science. A paper published six months ago may already be outdated. This makes the literature review both critical and treacherous.

The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of LLM papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to build a map of the subfield and identify key research groups.
2. **Pass 2 — Read introductions and conclusions** of the 20–30 most relevant papers, noting claimed contributions and baselines used.
3. **Pass 3 — Deep read** the 5–10 papers closest to your contribution, paying attention to experimental methodology and ablation design.

Pay particular attention to concurrent work. In a field this fast-moving, there is a high probability someone is working on a similar idea. Acknowledge concurrent work gracefully in your Related Work section rather than ignoring it — reviewers will find it regardless.

## Structure and Standards

A strong LLM paper follows this structure:

1. **Introduction** — State the problem, your contribution, and your key finding in the first page. Do not bury the lede.
2. **Related Work** — Organize by research direction (scaling laws, alignment, efficiency, evaluation) rather than chronologically. At NeurIPS and ICML, Related Work typically appears after the Introduction.
3. **Method** — Present your approach formally. Include the training objective, architecture modifications, and data pipeline. Pseudocode is strongly encouraged.
4. **Experimental Setup** — Dedicated section for models, datasets, hyperparameters, and compute resources. This is where compute honesty lives.
5. **Results** — Main results table, followed by ablations. Include confidence intervals or standard deviations across multiple runs.
6. **Analysis** — Qualitative examples, failure cases, and mechanistic insights. This section separates good papers from great ones.
7. **Conclusion** — Summarize contributions, state limitations explicitly, and discuss broader impact.

All three venues require a 9-page limit for main content. Use the extra space that unlimited references provide to be thorough in your citations — underciting is a common reviewer complaint.

## Common Pitfalls

### 1. Hiding Compute Costs

Omitting GPU hours, model size, or training duration is the fastest way to trigger reviewer skepticism. Even if your compute budget was large, transparency builds trust. Reviewers can forgive expensive experiments; they cannot forgive deception by omission.

### 2. Benchmark Shopping

Running your model on 15 benchmarks and reporting only the 8 where it performs well is a pattern reviewers recognize instantly. Report all results, including where your method underperforms. Discuss *why* certain benchmarks are harder for your approach — this demonstrates understanding.

### 3. Ignoring Evaluation Contamination

Data contamination is the silent crisis of LLM evaluation. If your training data potentially overlaps with your test benchmarks, you must address this head-on. Run contamination analysis, use held-out evaluation sets, or test on benchmarks released after your training data cutoff. Reviewers at ICLR 2025 flagged contamination concerns in over 20% of LLM submissions.

## References

- [NeurIPS 2026 Conference](https://neurips.cc/)
- [ICML 2026 Conference](https://icml.cc/)
- [ICLR 2026 Conference](https://iclr.cc/)
- [Scaling Laws for Neural Language Models (Kaplan et al., 2020)](https://arxiv.org/abs/2001.08361)
- [Training Compute-Optimal Large Language Models (Hoffmann et al., 2022)](https://arxiv.org/abs/2203.15556)
`,
  },
  {
    slug: 'writing-computer-vision-paper',
    title: 'How to Write a Research Paper in Computer Vision: The 2026 Guide',
    subtitle: 'Mastering visual storytelling and targeting CVPR, ECCV, and ICCV',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-02-01',
    tags: ['computer-vision', 'ai-ml'],
    excerpt: 'A practical guide to writing computer vision research papers in 2026, with a deep focus on Figure 1 and visual storytelling, and what top venues like CVPR, ECCV, and ICCV expect from your submission.',
    sourceUrl: '',
    group: 'ai-ml',
    image: '/writing-computer-vision-paper.png',
    content: `# How to Write a Research Paper in Computer Vision: The 2026 Guide

## Introduction

Computer vision is one of the oldest and most competitive subfields of AI. Unlike NLP, where a single benchmark number can carry a paper, vision papers are judged as much on their *visual presentation* as on their technical contribution. A paper with mediocre figures will struggle at CVPR regardless of the underlying method's quality. This is not superficiality — it reflects the fundamental nature of the field. If you are making claims about visual understanding, your paper must demonstrate that understanding visually.

The venue landscape in 2026 is dominated by three conferences. **CVPR 2026** (June, Nashville) is the largest, with over 12,000 submissions expected and an acceptance rate hovering around 25%. **ECCV 2026** (October, Zurich) runs on a biennial cycle and attracts a more European audience with slightly higher acceptance rates. **ICCV 2025** was the most recent odd-year edition, so 2026 is an ECCV year. All three venues use double-blind review with 8-page main content limits plus unlimited references.

The bar for acceptance continues to rise. Incremental improvements on ImageNet or COCO are no longer sufficient. Reviewers expect novelty in architecture, training methodology, or problem formulation — and they expect it to be communicated clearly through figures.

## The Hook: Figure 1 and Visual Storytelling

Figure 1 is the most important element of your computer vision paper. It is not an exaggeration to say that many reviewers form their initial impression of your paper from Figure 1 alone before reading a single word of text.

A great Figure 1 accomplishes three things simultaneously: it shows the *problem* you are solving, it shows your *method* at a high level, and it shows your *result* compared to baselines. The classic layout is a 2x2 or 3-column comparison: input on the left, baseline result in the middle, your result on the right. This format works because it is instantly parseable — a reviewer can understand your contribution in five seconds.

Do not use Figure 1 as a method diagram. The detailed architecture figure belongs in Section 3. Figure 1 is your elevator pitch in visual form. If your method improves object detection, show a cluttered scene where baselines fail and your method succeeds. If you work on image generation, show a challenging prompt where competitors produce artifacts and your output is clean. Choose examples that highlight your *specific* advantage, not generic cases where everything works.

Invest real time in figure quality. Use vector graphics (PDF/SVG) for diagrams and high-resolution images for visual results. Ensure consistent fonts, colors, and sizing across all figures. At CVPR, where reviewers evaluate 6–8 papers per cycle, visual polish signals that you care about your work. Sloppy figures suggest sloppy research.

Beyond Figure 1, every figure in your paper should be self-contained. A reader skimming figures and captions should be able to understand your paper's core contribution without reading the main text. Write long, descriptive captions. Include quantitative comparisons in figure captions where appropriate.

## Step 1: The Literature Review (Don't Skip This)

Computer vision moves fast, but not as chaotically as LLMs. The field has more established baselines and benchmark conventions, which means your literature review needs to be comprehensive and precise.

The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of Computer Vision papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to map the subfield and identify which methods are considered state-of-the-art.
2. **Pass 2 — Read introductions and results sections** of the 20–30 most relevant papers, focusing on which baselines they compare against.
3. **Pass 3 — Deep read** the 5–10 papers closest to your contribution, studying their experimental protocol and figure design.

When reviewing prior work, pay special attention to which baselines are considered standard for your task. Missing a key baseline is one of the most common reasons for rejection at CVPR.

## Structure and Standards

A strong computer vision paper follows this structure:

1. **Introduction** — Motivate the problem visually. Figure 1 goes here, always.
2. **Related Work** — Organize by task (detection, segmentation, generation) and by approach (CNN-based, Transformer-based, diffusion-based). At CVPR and ECCV, Related Work typically appears in Section 2.
3. **Method** — Present your architecture with a clear method diagram. Use consistent notation. Define your loss function formally.
4. **Experiments** — Standard datasets for your task (COCO, ADE20K, ImageNet, etc.), standard metrics (mAP, mIoU, FID), and standard baselines. Include both quantitative tables and qualitative visual comparisons.
5. **Ablation Studies** — Systematically remove components of your method to demonstrate each one's contribution. This is *required* at top vision venues.
6. **Conclusion** — Brief summary with limitations and future work.

The 8-page limit is strict. Plan your layout carefully. A common strategy is to move additional qualitative results and implementation details to the supplementary material, which has no page limit.

## Common Pitfalls

### 1. Low-Quality Figures

Rasterized diagrams, inconsistent font sizes, tiny text in comparison images, and JPEG artifacts are all grounds for immediate reviewer frustration. Every figure should be print-quality at 300+ DPI. Use tools like matplotlib with careful styling, TikZ for diagrams, or professional design software.

### 2. Missing or Weak Ablations

Submitting to CVPR without an ablation study is almost guaranteed rejection. Reviewers need to understand *which parts* of your method contribute to the final result. If you have a multi-component system, ablate each component. If you introduce a new loss term, show results with and without it.

### 3. Unfair Baseline Comparisons

Comparing your method trained on extra data or with a larger backbone against baselines trained under different conditions is a credibility-destroying mistake. Ensure all comparisons use the same backbone, resolution, training schedule, and data. If you must compare across different settings, clearly label each setting and discuss the implications.

## References

- [CVPR 2026 Conference](https://cvpr.thecvf.com/)
- [ECCV 2026 Conference](https://eccv.ecva.net/)
- [ICCV Conference (odd years)](https://iccv.thecvf.com/)
- [ImageNet Large Scale Visual Recognition Challenge](https://www.image-net.org/)
- [Microsoft COCO: Common Objects in Context (Lin et al., 2014)](https://arxiv.org/abs/1405.0312)
`,
  },
  {
    slug: 'writing-nlp-paper',
    title: 'How to Write a Research Paper in NLP: The 2026 Guide',
    subtitle: 'Navigating the benchmark landscape and targeting ACL, EMNLP, and NAACL',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-02-15',
    tags: ['nlp', 'ai-ml'],
    excerpt: 'A practical guide to writing NLP research papers in 2026, with a deep focus on benchmarks and error analysis, and what top venues like ACL, EMNLP, and NAACL expect from your submission.',
    sourceUrl: '',
    group: 'ai-ml',
    image: '/writing-nlp-paper.png',
    content: `# How to Write a Research Paper in NLP: The 2026 Guide

## Introduction

Natural language processing in 2026 exists in the shadow of large language models, and that shadow creates both challenges and opportunities. The challenge is differentiation: if GPT-4 or Claude can already do what your model does, why should a reviewer care about your 350M-parameter approach? The opportunity is depth. LLMs are general-purpose tools; NLP research can offer *specific understanding* of linguistic phenomena that general models gloss over.

The top NLP venues remain the ACL family of conferences. **ACL 2026** (August, Dublin) is the flagship, with a rigorous two-stage review process through ARR (ACL Rolling Review). **EMNLP 2026** (November, Punta Cana) tends to be slightly more empirical and accepts a broader range of topics. **NAACL 2026** (June, Albuquerque) serves the North American community and is somewhat smaller but equally competitive. All three now funnel through ARR, meaning your paper is reviewed once and can be committed to any of these venues.

The ARR system has changed the game. You submit to ARR with monthly deadlines, receive reviews, and then "commit" your reviewed paper to a specific conference. This means your paper needs to be strong on first submission — there is no separate reviewing pool per conference. Understanding ARR's expectations is non-negotiable for publishing in NLP in 2026.

## The Hook: Benchmarks and Error Analysis

The defining tension in NLP research is between benchmark performance and genuine understanding. Leaderboard climbing is dead as a publication strategy at top venues. What reviewers want instead is *error analysis* — a systematic examination of where and why your method fails.

A benchmark result without error analysis tells the reviewer nothing about whether your method actually understands language or has simply learned dataset-specific shortcuts. The NLP community learned this lesson painfully through years of models that achieved near-human performance on benchmarks like SNLI and SQuAD only to fail on trivially modified test sets. Reviewers in 2026 are deeply skeptical of headline numbers.

Your error analysis should be structured and quantitative. Categorize errors into types (e.g., negation handling, coreference resolution, numerical reasoning). Report the frequency of each error type. Show specific examples of each category with your model's output and a brief explanation of why it failed. This section often takes 1–1.5 pages of your paper, and it is worth every line.

Beyond error analysis, consider adversarial evaluation. Construct challenge sets that target known weaknesses of your approach. If your model handles syntactic variation well but struggles with pragmatic inference, build a small evaluation set that tests exactly that boundary. Demonstrating awareness of your method's limitations is paradoxically one of the strongest signals of a mature contribution.

## Step 1: The Literature Review (Don't Skip This)

NLP has a well-organized publication ecosystem through the ACL Anthology, which archives every paper from every *ACL venue. This is both a blessing and a curse — the volume is enormous, but the organization is excellent.

The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of NLP papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to map the subfield and identify dominant approaches and evaluation standards.
2. **Pass 2 — Read introductions and error analyses** of the 20–30 most relevant papers, noting what failure modes they report.
3. **Pass 3 — Deep read** the 5–10 papers closest to your contribution, studying their experimental design and how they position themselves relative to LLM baselines.

A critical step for NLP: check the ACL Anthology for any workshop papers or findings papers related to your topic. These are often missed and can contain relevant baselines or concurrent work.

## Structure and Standards

A strong NLP paper follows this structure:

1. **Introduction** — State the linguistic problem, why it matters, and your key contribution. Include a motivating example showing the phenomenon your paper addresses.
2. **Related Work** — Organize by approach (rule-based, statistical, neural, LLM-based). Explicitly position your work relative to LLM-based approaches. At ACL, Related Work is typically Section 2.
3. **Task and Data** — Define the task formally. Describe your dataset with statistics, annotation process (if applicable), and inter-annotator agreement.
4. **Method** — Present your approach with formal notation. If you fine-tune a pretrained model, specify which one and why.
5. **Experiments** — Standard benchmarks for your task, standard metrics (F1, BLEU, ROUGE, BERTScore, etc.), standard baselines including at least one LLM baseline.
6. **Error Analysis** — Structured taxonomy of failure modes with quantitative breakdowns and examples.
7. **Conclusion** — Summary, limitations, and ethical considerations (required at ACL venues).

ARR reviews papers on a 8-page limit for main content plus unlimited references and appendices. The ethics statement and limitations section are mandatory and do not count toward the page limit.

## Common Pitfalls

### 1. No LLM Baseline

In 2026, submitting an NLP paper without comparing against at least one strong LLM baseline (GPT-4, Claude, Gemini, or an open-source equivalent like LLaMA) is a guaranteed reviewer complaint. Even if your model is 100x smaller, you need to show where it stands relative to general-purpose LLMs. If your method outperforms LLMs on specific phenomena, that is a powerful result.

### 2. Shallow Error Analysis

Reporting "our model struggles with long documents" is not error analysis. Quantify the performance degradation as a function of document length. Show the distribution of error types. Provide examples that illustrate each failure mode. Reviewers at ACL specifically look for this depth.

### 3. Ignoring Multilingual Evaluation

The ACL community has increasingly emphasized that "NLP" means *natural language* processing, not English-language processing. If your method is language-agnostic in principle, test it on at least 2–3 typologically diverse languages. If it is English-specific, state this limitation clearly and justify why.

## References

- [ACL 2026 Conference](https://www.aclweb.org/)
- [EMNLP 2026 Conference](https://www.aclweb.org/portal/emnlp)
- [ACL Rolling Review](https://aclrollingreview.org/)
- [ACL Anthology — NLP Publication Archive](https://aclanthology.org/)
- [Beyond Accuracy: Behavioral Testing of NLP Models (Ribeiro et al., 2020)](https://arxiv.org/abs/2005.04118)
`,
  },
  {
    slug: 'writing-reinforcement-learning-paper',
    title: 'How to Write a Research Paper in Reinforcement Learning: The 2026 Guide',
    subtitle: 'Tackling the reproducibility crisis with rigorous seeds, hyperparameters, and reporting',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-03-01',
    tags: ['reinforcement-learning', 'ai-ml'],
    excerpt: 'A practical guide to writing reinforcement learning research papers in 2026, with a deep focus on reproducibility and what top venues expect for random seeds, hyperparameters, and statistical reporting.',
    sourceUrl: '',
    group: 'ai-ml',
    image: '/writing-reinforcement-learning-paper.png',
    content: `# How to Write a Research Paper in Reinforcement Learning: The 2026 Guide

## Introduction

Reinforcement learning has a reputation problem, and it is not about capability. RL methods have achieved superhuman performance in games, mastered complex robotic manipulation, and optimized real-world systems from chip design to data center cooling. The problem is that nobody can reproduce half of these results. The reproducibility crisis in RL is not a minor annoyance — it is an existential threat to the field's credibility.

This crisis shapes everything about how you should write an RL paper in 2026. Reviewers at top venues are now trained to scrutinize experimental methodology with an intensity that did not exist five years ago. A paper with impressive results but unclear hyperparameter choices, missing random seed details, or insufficient statistical reporting will be rejected at NeurIPS, ICML, or ICLR regardless of the claimed contribution.

The venue landscape for RL overlaps significantly with general ML. **NeurIPS 2026** (December, Vancouver), **ICML 2026** (July, Seoul), and **ICLR 2026** (April, Singapore) are the primary targets. There is no dedicated RL conference at the tier-1 level, which means RL papers compete directly against supervised learning, generative models, and theory papers. Your experimental rigor needs to be impeccable to stand out.

## The Hook: The Reproducibility Crisis — Random Seeds, Hyperparameters, and Statistical Lies

The seminal work by Henderson et al. (2018) demonstrated that RL algorithm comparisons could be entirely reversed by changing random seeds, hyperparameters, or even codebases. In 2026, this finding has only become more relevant as RL methods grow more complex.

The core issue is variance. RL training runs exhibit enormously high variance compared to supervised learning. A single random seed can produce a policy that solves the task perfectly or one that fails catastrophically, with identical hyperparameters. Reporting results from a single seed — or even three seeds — is statistically meaningless for most RL environments. The community standard in 2026 is a minimum of 10 independent seeds, with 20+ preferred for high-variance environments.

Beyond seed count, you must report results correctly. Do not report the mean across seeds and call it a day. Report the median (which is more robust to outliers), interquartile ranges, and ideally the full distribution via performance profiles or rliable-style metrics. The rliable library, introduced by Agarwal et al. (2021), has become the de facto standard for statistical reporting in RL papers. If you are not using it, you are behind.

Hyperparameter sensitivity is the other half of the reproducibility equation. For every result you report, a reviewer will ask: "How sensitive is this to the hyperparameter choices?" The answer should be in your paper, not left as an exercise for the reader. Include a hyperparameter sensitivity analysis for at least your 3–5 most important hyperparameters (learning rate, discount factor, entropy coefficient, replay buffer size, etc.). Show learning curves, not just final performance numbers.

## Step 1: The Literature Review (Don't Skip This)

RL research is fragmented across multiple subcommunities — model-free, model-based, offline, multi-agent, safe RL — each with its own conventions and baselines. A thorough literature review is essential to position your work correctly.

The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of Reinforcement Learning papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to map the subcommunity your work belongs to and identify competing methods.
2. **Pass 2 — Read experimental sections** of the 20–30 most relevant papers, noting how many seeds they used, which environments they evaluated on, and how they reported results.
3. **Pass 3 — Deep read** the 5–10 papers closest to your contribution, studying their hyperparameter choices and ablation methodology.

Pay special attention to which baselines are considered standard for your environment suite. Using outdated baselines (e.g., vanilla PPO without modern tricks against a 2026 method) will be flagged by reviewers.

## Structure and Standards

A strong RL paper follows this structure:

1. **Introduction** — State the problem and contribution. Frame your work in terms of what *capability* or *understanding* it adds, not just performance numbers.
2. **Background** — Formal MDP notation, define your specific problem setting (online, offline, multi-agent, etc.). This section is non-negotiable in RL papers.
3. **Related Work** — Organize by approach (value-based, policy gradient, model-based, hybrid). Discuss reproducibility practices of prior work where relevant.
4. **Method** — Present your algorithm with pseudocode. Pseudocode is expected in RL papers — do not skip it. Include computational complexity analysis.
5. **Experiments** — Environment descriptions, hyperparameter table (complete, not partial), training details, and results across 10+ seeds with proper statistical reporting.
6. **Ablation Studies** — Remove each novel component and show its individual contribution. Include hyperparameter sensitivity analysis.
7. **Conclusion** — Summarize, state limitations, and discuss when your method should *not* be used.

Include a complete hyperparameter table in the appendix with every single value used, not just the "important" ones. Reviewers should be able to reproduce your results from your paper alone.

## Common Pitfalls

### 1. Insufficient Seeds and Missing Confidence Intervals

Reporting results from 3 seeds with standard deviation is not enough. RL's inherent variance means 3 seeds can give a misleading picture. Use at least 10 seeds and report using rliable metrics: interquartile mean, performance profiles, and probability of improvement. If your results only look good under specific seed selections, your method is not robust.

### 2. Cherry-Picked Environments

Evaluating your method on Atari games where it excels while ignoring MuJoCo tasks where it fails — or vice versa — is transparent to reviewers. Evaluate on a diverse environment suite that includes tasks of varying difficulty. If your method is designed for a specific setting, justify that scope clearly.

### 3. Missing Wall-Clock Time Analysis

Reporting sample efficiency (steps to convergence) without wall-clock time (hours to convergence) hides the computational cost of your method. A method that converges in fewer environment steps but takes 10x longer per step due to a complex model-based component may not be practically useful. Report both metrics.

## References

- [NeurIPS 2026 Conference](https://neurips.cc/)
- [Deep Reinforcement Learning that Matters (Henderson et al., 2018)](https://arxiv.org/abs/1709.06560)
- [Deep Reinforcement Learning at the Edge of the Statistical Precipice (Agarwal et al., 2021)](https://arxiv.org/abs/2108.13264)
- [Gymnasium (formerly OpenAI Gym)](https://gymnasium.farama.org/)
- [CleanRL: High-quality Single-file RL Implementations](https://github.com/vwxyzjn/cleanrl)
`,
  },
  {
    slug: 'writing-ai-agents-paper',
    title: 'How to Write a Research Paper on AI Agents: The 2026 Guide',
    subtitle: 'Building rigorous behavioral analysis and evaluation frameworks for autonomous agents',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-03-15',
    tags: ['ai-agents', 'ai-ml'],
    excerpt: 'A practical guide to writing AI agents research papers in 2026, with a deep focus on behavioral analysis and evaluation frameworks for autonomous agent systems.',
    sourceUrl: '',
    group: 'ai-ml',
    image: '/writing-ai-agents-paper.png',
    content: `# How to Write a Research Paper on AI Agents: The 2026 Guide

## Introduction

AI agents — systems that autonomously plan, reason, use tools, and take actions in open-ended environments — represent one of the fastest-growing research areas in 2026. The explosion of LLM-powered agents has created a field that barely existed three years ago and now accounts for a significant fraction of submissions at NeurIPS, ICML, and ICLR. But this rapid growth has come at a cost: the field lacks standardized evaluation protocols, and many published papers make claims about agent "intelligence" or "reasoning" that their experiments cannot support.

The core problem is that agent behavior is fundamentally harder to evaluate than model performance on a benchmark. When a language model answers a question incorrectly, you can point to a wrong token. When an agent fails to complete a multi-step task, the failure could stem from planning errors, tool use mistakes, memory limitations, or compounding small errors across dozens of steps. Diagnosing and communicating these failures requires a different kind of analysis than traditional ML papers provide.

There is no dedicated top-tier agent conference in 2026. Agent papers compete at **NeurIPS 2026** (December, Vancouver), **ICML 2026** (July, Seoul), and **ICLR 2026** (April, Singapore), as well as at domain-specific venues when the agent application is tied to a particular field (e.g., AAAI for planning-focused work, or ACL for language agent systems). The interdisciplinary nature of agent research means your reviewers may come from different backgrounds — some care about planning formalism, others about LLM prompting, and others about systems engineering.

## The Hook: Behavioral Analysis and Evaluation Frameworks

The defining challenge of agent research in 2026 is evaluation. Unlike classification or generation tasks, there is no single number that captures whether an agent "works." Success rate on a task suite is necessary but wildly insufficient. Two agents with identical 60% success rates can exhibit completely different behavioral patterns — one might fail gracefully on hard tasks while the other succeeds on easy tasks through brute-force retrying.

Behavioral analysis means going beyond aggregate metrics to characterize *how* your agent behaves. This requires multiple layers of evaluation. At the trajectory level, analyze the sequence of actions your agent takes. How many steps does it use compared to an oracle? Does it exhibit loops or repetitive behavior? Does it recover from mistakes or cascade into failure? At the decision level, examine individual action choices. When the agent uses a tool, was that the right tool? When it plans, does the plan reflect the current state of the environment?

Build an evaluation framework, not just an evaluation script. Your paper should introduce metrics that capture behavioral dimensions beyond success/failure. Consider metrics like: planning efficiency (steps taken vs. optimal), error recovery rate (how often the agent corrects a mistake), tool selection accuracy (fraction of tool calls that were appropriate), and goal decomposition quality (how well the agent breaks complex goals into subgoals). These metrics should be reusable by other researchers — this alone can make your paper highly cited.

The best agent papers in 2026 include failure taxonomies. Categorize the failure modes of your agent (e.g., planning failures, grounding errors, memory overflow, tool misuse) and report the distribution across your evaluation suite. This gives reviewers concrete understanding of where the research frontier lies and what future work should target.

## Step 1: The Literature Review (Don't Skip This)

Agent research draws from multiple traditions — classical AI planning, multi-agent systems, cognitive architectures, and LLM-based approaches. A thorough literature review must span these communities.

The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of AI Agents papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to map the landscape across LLM-based agents, classical planning agents, and hybrid approaches.
2. **Pass 2 — Read evaluation sections** of the 20–30 most relevant papers, noting which benchmarks they use, what metrics they report, and how they analyze failures.
3. **Pass 3 — Deep read** the 5–10 papers closest to your contribution, studying their agent architecture, prompting strategies, and behavioral analysis methodology.

Pay close attention to evaluation benchmarks. The agent evaluation landscape is rapidly evolving — benchmarks like SWE-bench, WebArena, and GAIA have become standards, but new ones emerge frequently. Position your evaluation relative to the latest accepted benchmarks.

## Structure and Standards

A strong AI agents paper follows this structure:

1. **Introduction** — Define what your agent does, what environment it operates in, and what specific capability your work advances. Include a concrete example of your agent completing a task.
2. **Related Work** — Organize by agent paradigm (reactive, deliberative, hybrid), by application domain (coding, web, embodied), and by evaluation methodology. Acknowledge the classical AI planning literature where relevant — reviewers from that community will check.
3. **Agent Architecture** — Present the full system diagram: perception, planning, memory, action execution, and feedback loops. Define each component formally. If using an LLM backbone, specify which model and how it is prompted.
4. **Environment and Tasks** — Describe the evaluation environment in detail. What actions are available? What observations does the agent receive? What constitutes success?
5. **Experiments** — Success rates across task suites, comparison against baselines (including raw LLM without agent scaffolding), and efficiency metrics (steps, tokens, time).
6. **Behavioral Analysis** — Trajectory analysis, failure taxonomy, error recovery rates, and qualitative examples of interesting agent behaviors (both successes and failures).
7. **Conclusion** — Summary, limitations (especially regarding safety and misuse), and future directions.

Given the interdisciplinary reviewer pool, err on the side of over-explaining your formalism. A planning researcher and an NLP researcher will bring very different assumptions to your paper.

## Common Pitfalls

### 1. Evaluating Only Success Rate

Reporting "our agent achieves 72% success rate on WebArena" tells reviewers almost nothing about what your agent actually does. Without behavioral analysis, reviewers cannot distinguish between an agent that intelligently solves 72% of tasks and one that brute-force retries until it stumbles onto the answer. Include trajectory-level analysis, step efficiency, and failure categorization.

### 2. No Ablation of Agent Components

Agent systems are multi-component by nature (planner, memory, tools, reflection). If you do not ablate each component, reviewers cannot determine which parts of your system are actually contributing. Test your agent with the planner disabled, with memory removed, with tool access restricted, and with reflection turned off. Show which components matter and which are redundant.

### 3. Ignoring Cost and Latency

Agent systems that make 50 LLM calls to complete a task that a human could do in 30 seconds raise practical concerns. Report the total cost (API calls, tokens consumed) and latency (wall-clock time to task completion) for your agent. If your agent is 10x more expensive than a simpler baseline for marginal accuracy gains, that is important context that reviewers need.

## References

- [NeurIPS 2026 Conference](https://neurips.cc/)
- [SWE-bench: Can Language Models Resolve Real-World GitHub Issues? (Jimenez et al., 2024)](https://arxiv.org/abs/2310.06770)
- [WebArena: A Realistic Web Environment for Building Autonomous Agents (Zhou et al., 2024)](https://arxiv.org/abs/2307.13854)
- [Voyager: An Open-Ended Embodied Agent with Large Language Models (Wang et al., 2023)](https://arxiv.org/abs/2305.16291)
- [A Survey on Large Language Model based Autonomous Agents (Wang et al., 2024)](https://arxiv.org/abs/2308.11432)
`,
  },
];
