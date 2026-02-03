import type { BlogPost } from './index';

export const hardTechPosts: BlogPost[] = [
  {
    slug: 'writing-robotics-paper',
    title: 'How to Write a Research Paper in Robotics: The 2026 Guide',
    subtitle: 'Bridging the Sim2Real gap and getting published at ICRA, RSS, and IROS',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-04-01',
    tags: ['robotics', 'hard-tech'],
    excerpt: 'A practical guide to writing robotics research papers in 2026, with a deep focus on the Sim2Real gap and what top venues like ICRA, RSS, and IROS expect from your submission.',
    sourceUrl: '',
    group: 'hard-tech',
    image: '/writing-robotics-paper.png',
    content: `# How to Write a Research Paper in Robotics: The 2026 Guide

## Why Robotics Papers Are Different

Robotics sits at the intersection of mechanical engineering, computer science, and control theory. Unlike pure ML papers where you can evaluate on a benchmark dataset and call it a day, robotics papers must demonstrate that something *works in the physical world* — or at the very least, convincingly argue that it will. This creates a unique set of expectations around experimental validation, reproducibility, and presentation that other fields simply don't share.

The top venues in 2026 reflect this rigor. **ICRA** (June, Vienna) expects 6+2 page papers under double-blind review and actively encourages video supplements. **RSS** (July, Sydney) uses 8-page submissions with double-blind review and a strong preference for theoretical grounding. **IROS** (September, Pittsburgh) also uses double-blind review and welcomes systems-level contributions. All three venues share an expectation: your work must be grounded in reality.

## The Hook: Confronting the Sim2Real Gap

The Sim2Real gap is the defining challenge of modern robotics research. Every reviewer at a top venue will ask the same question: "Does this actually work on a real robot?"

If your contribution is primarily in simulation, you need to address transfer explicitly. This means documenting the physics engine you used (MuJoCo, Isaac Gym, PyBullet), the domain randomization strategy, and the gap between simulated and real-world performance. Simply reporting simulation results without discussing transferability is a near-guaranteed desk reject at RSS and a major weakness at ICRA.

If you do have real-world results, present them prominently. Video supplements are not optional — they are expected. At ICRA, supplementary videos are formally encouraged and reviewers frequently reference them. Show failure cases alongside successes. Reviewers are far more impressed by honest reporting of a 70% success rate with clear failure analysis than a suspiciously clean 98% in cherry-picked conditions.

Structure your experiments to answer the transfer question directly: train in simulation, test in the real world, and report the delta. If you used techniques like domain randomization, system identification, or sim-to-real fine-tuning, dedicate a subsection to ablating their individual contributions.

## Step 1: The Literature Review (Don't Skip This)

Before you write a single line of code, you need to know what exists. The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of Robotics papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to build a broad map of the subfield.
2. **Pass 2 — Read introductions and conclusions** of the 20–30 most relevant papers.
3. **Pass 3 — Deep read** the 5–10 papers closest to your contribution.

Pay special attention to how prior work handles the Sim2Real gap. If a competing method was only validated in simulation, that is an opportunity for your paper to differentiate itself with real-world results.

## Structure & Standards

A strong robotics paper follows this structure:

1. **Introduction** — Motivate the problem with a real-world scenario. State your contribution clearly.
2. **Related Work** — Organize by methodology (learning-based vs. model-based) rather than chronologically.
3. **Problem Formulation** — Define your state space, action space, and objective formally.
4. **Method** — Present your approach with enough detail to reproduce. Include architecture diagrams.
5. **Experiments** — Simulation and real-world sections, clearly separated. Include baselines.
6. **Discussion** — Address limitations honestly. Discuss the Sim2Real delta.
7. **Conclusion** — Summarize contributions and outline future work.

For ICRA, remember the 6+2 format: 6 pages of main content plus 2 pages for references only. Plan your space carefully. RSS allows 8 full pages, giving more room for experimental detail.

## Common Pitfalls

1. **Simulation-only evaluation without transfer discussion.** If you only have simulation results, you must explicitly discuss why real-world validation was not performed and what challenges you anticipate. Ignoring this entirely signals inexperience to reviewers.

2. **Missing video supplements.** Robotics is inherently visual and dynamic. A paper describing a manipulation policy without showing it in action leaves reviewers guessing. Prepare a 2–3 minute video showing your system working (and failing) under various conditions.

3. **Overfit hardware assumptions.** Writing a paper that only works on your specific robot configuration without discussing generalization is a common weakness. Reviewers want to see that your method transfers across embodiments, or at minimum, that you have considered what adaptation would require.

## References & Sources

- [ICRA 2026 Call for Papers](https://2026.ieee-icra.org/)
- [RSS 2026 Conference](https://roboticsconference.org/)
- [IROS 2026](https://iros2026.org/)
- [Sim-to-Real Transfer in Deep Reinforcement Learning for Robotics (Zhao et al., 2020)](https://arxiv.org/abs/2009.13303)
- [Domain Randomization for Transferring Deep Neural Networks (Tobin et al., 2017)](https://arxiv.org/abs/1703.06907)
- [MuJoCo Physics Simulator](https://mujoco.org/)
`,
  },
  {
    slug: 'writing-cybersecurity-paper',
    title: 'How to Write a Research Paper in Cybersecurity: The 2026 Guide',
    subtitle: 'Mastering threat models and navigating the Big Four security venues',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-04-08',
    tags: ['cybersecurity', 'hard-tech'],
    image: '/writing-cybersecurity-paper.png',
    excerpt: 'A comprehensive guide to writing cybersecurity research papers in 2026, focusing on threat model construction and what IEEE S&P, USENIX Security, ACM CCS, and NDSS demand from submissions.',
    sourceUrl: '',
    group: 'hard-tech',
    content: `# How to Write a Research Paper in Cybersecurity: The 2026 Guide

## Why Cybersecurity Papers Are Different

Cybersecurity research operates under constraints that most other CS subfields never encounter. Your work has ethical implications — a vulnerability disclosure can affect millions of users, and a poorly scoped threat model can render an entire defense useless. Reviewers at top venues are trained to think adversarially, and they will pick apart every assumption you make about attacker capabilities, defender resources, and system boundaries.

The Big Four venues in 2026 are **IEEE S&P** (Oakland), **USENIX Security**, **ACM CCS**, and **NDSS**. Each has evolved its own expectations. USENIX Security now requires a mandatory Open Science appendix and artifact sharing at submission time — not post-acceptance. ACM CCS explicitly requires that your evaluation be linked to your threat model; if you define a network-level attacker but only evaluate against application-level attacks, your paper will be rejected. Ethics sections are required across all four venues.

## The Hook: Getting Your Threat Model Right

The threat model is the backbone of every cybersecurity paper. It is not a formality. CCS reviewers are instructed to check whether your evaluation directly addresses the capabilities and goals defined in your threat model. A mismatch between the two is one of the most common reasons for rejection.

A strong threat model answers four questions explicitly: (1) Who is the attacker? (2) What are their capabilities? (3) What is their goal? (4) What are the defender's assumptions? Be precise. "A network attacker" is too vague. "An on-path attacker who can observe and modify TCP traffic between client and server but cannot compromise endpoint memory" is specific enough to evaluate against.

Once your threat model is defined, every experiment must trace back to it. If your attacker can inject packets, show what happens when they do. If your defense assumes a trusted execution environment, test what happens when that assumption is relaxed. Reviewers will check this mapping line by line.

For USENIX Security in particular, prepare your Open Science appendix early. This is not optional — it must be included at submission time. Document your datasets, tools, and evaluation scripts. Artifact sharing is now a first-class requirement, not a post-hoc exercise.

## Step 1: The Literature Review (Don't Skip This)

Before you write a single line of code, you need to know what exists. The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of Cybersecurity papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to build a map of recent attack/defense taxonomies.
2. **Pass 2 — Read introductions and conclusions** of the 20–30 most relevant papers.
3. **Pass 3 — Deep read** the 5–10 papers whose threat models overlap with yours.

Focus especially on how prior work scoped their threat models and what assumptions they made. If you can identify a realistic attacker capability that prior work ignored, you have a strong motivation for your contribution.

## Structure & Standards

A well-structured cybersecurity paper includes:

1. **Introduction** — Describe the attack scenario or defensive gap. State contributions.
2. **Threat Model** — Dedicated section. Define attacker, capabilities, goals, and defender assumptions.
3. **Background** — Technical context needed to understand your approach.
4. **Design / Approach** — Your system or analysis methodology.
5. **Implementation** — Enough detail for reproducibility. Include artifact links.
6. **Evaluation** — Tied explicitly to the threat model. Include performance overhead analysis.
7. **Ethics & Responsible Disclosure** — Required at all Big Four venues.
8. **Related Work** — Position against prior threat models, not just prior techniques.

## Common Pitfalls

1. **Threat model / evaluation mismatch.** This is the single most common rejection reason at CCS and S&P. If your threat model says the attacker has root access, your evaluation must test under that condition — not a weaker one. Reviewers check this rigorously.

2. **Missing ethics discussion.** All Big Four venues now require explicit ethics sections. If your research involved scanning real systems, collecting user data, or disclosing vulnerabilities, you must document IRB approval, responsible disclosure timelines, and data handling procedures. Omitting this section is an automatic flag.

3. **Ignoring deployment overhead.** A defense that adds 40% latency to every request is not deployable. Reviewers expect performance benchmarks alongside security guarantees. Report CPU overhead, memory consumption, and latency impact relative to an unprotected baseline.

## References & Sources

- [IEEE S&P 2026 Call for Papers](https://www.ieee-security.org/TC/SP2026/)
- [USENIX Security 2026](https://www.usenix.org/conference/usenixsecurity26)
- [ACM CCS 2026](https://www.sigsac.org/ccs/CCS2026/)
- [NDSS 2026](https://www.ndss-symposium.org/ndss2026/)
- [SoK: The Evolution of Threat Models (Caulfield et al., 2019)](https://ieeexplore.ieee.org/document/8835375)
- [USENIX Security Artifact Evaluation Guidelines](https://www.usenix.org/conference/usenixsecurity26/artifact-evaluation)
`,
  },
  {
    slug: 'writing-quantum-computing-paper',
    title: 'How to Write a Research Paper in Quantum Computing: The 2026 Guide',
    subtitle: 'Navigating the theory-implementation divide in quantum research',
    author: 'PaperSwipe',
    readTime: '9 min read',
    publishedAt: '2025-04-15',
    tags: ['quantum-computing', 'hard-tech'],
    image: '/writing-quantum-computing-paper.png',
    excerpt: 'A guide to writing quantum computing research papers in 2026, addressing the theory vs. implementation gap and publishing in PRX Quantum, Nature Physics, PRL, and Nature.',
    sourceUrl: '',
    group: 'hard-tech',
    content: `# How to Write a Research Paper in Quantum Computing: The 2026 Guide

## Why Quantum Computing Papers Are Different

Quantum computing research exists in a state of productive tension between mathematical elegance and physical reality. A theorist can prove that a quantum algorithm achieves exponential speedup, but a single qubit's decoherence time might make the implementation infeasible for decades. This gap — between what quantum computers *could* do and what they *can* do today — shapes every aspect of how papers are written, reviewed, and valued in the field.

The top venues in 2026 span physics and computer science. **PRX Quantum** (APS) is the dedicated home for quantum information science, with no page limits and open access. **Nature Physics** publishes breakthrough results with broader physical significance. **Physical Review Letters** (PRL) remains the prestige venue for concise, high-impact results in 4 pages. **Nature** takes the field-defining papers that transcend disciplinary boundaries. Each venue has different expectations for how you balance theory and experiment.

## The Hook: Bridging Theory and Implementation

The theory-implementation gap is the central theme of quantum computing research in 2026. Reviewers at every venue will evaluate your paper through this lens, whether you are presenting a new algorithm, a hardware improvement, or an error correction scheme.

If your paper is primarily theoretical, you must address implementability. This means going beyond asymptotic complexity analysis to discuss concrete resource estimates: how many logical qubits does your algorithm require? What circuit depth? What error rate is needed for your results to hold? PRX Quantum and PRL both expect resource estimation sections that connect theoretical results to near-term or medium-term hardware capabilities.

If your paper is primarily experimental, you must contextualize your results against theoretical benchmarks. Running a 5-qubit demonstration of an algorithm designed for 1,000 qubits requires careful framing. What did you learn from the small-scale implementation? How do your measured error rates compare to the thresholds required for fault-tolerant operation? What is the path from your demonstration to practical utility?

Benchmarking standards are rapidly emerging in the field. Quantum volume, CLOPS (Circuit Layer Operations Per Second), and application-specific benchmarks are all competing for adoption. Whatever metrics you use, justify your choice and report enough detail for others to reproduce your measurements. The days of reporting a single fidelity number without context are over.

## Step 1: The Literature Review (Don't Skip This)

Before you write a single line of code, you need to know what exists. The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of Quantum Computing papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to map the landscape across theory, hardware, and applications.
2. **Pass 2 — Read introductions and conclusions** of the 20–30 most relevant papers.
3. **Pass 3 — Deep read** the 5–10 papers closest to your contribution, paying attention to how they handle the theory-implementation bridge.

Quantum computing moves fast on arXiv. Papers often accumulate significant citations before formal publication. Track preprints actively and cite them appropriately.

## Structure & Standards

Quantum computing papers vary by venue, but a strong structure includes:

1. **Introduction** — State the problem and your result. For PRL, this must be extremely concise.
2. **Background / Preliminaries** — Define your notation. Quantum papers use diverse conventions; be explicit about yours (computational basis, gate sets, noise models).
3. **Main Result** — Theorem statements for theory papers; system description for experimental papers.
4. **Proof / Methods** — Detailed derivations or experimental protocols. Use supplementary material for lengthy proofs.
5. **Resource Estimation** — Connect your results to hardware requirements. This section is increasingly expected.
6. **Numerical Simulations / Experimental Results** — Validate claims with data. Report error bars and confidence intervals.
7. **Discussion** — Address the theory-implementation gap explicitly. What would it take to scale your result?

For PRL, you have only 4 pages. Every sentence must earn its place. Move derivations to supplementary material and focus the main text on results and significance.

## Common Pitfalls

1. **Ignoring noise and error models.** Presenting a quantum algorithm without discussing how errors affect its performance is a red flag for reviewers at every venue. At minimum, model depolarizing noise and report how fidelity degrades with circuit depth. For hardware papers, characterize your dominant error sources.

2. **Inconsistent notation.** Quantum computing draws from physics, mathematics, and computer science, each with its own conventions. Define whether you use Dirac notation or matrix notation, specify your gate set (Clifford+T, native gates, etc.), and be consistent throughout. Reviewers frequently cite notation confusion as a reason for rejection.

3. **Overstating near-term applicability.** Claiming "quantum advantage" without rigorous classical baselines is a fast path to rejection, especially at Nature and Nature Physics. If you claim your algorithm outperforms classical alternatives, benchmark against the best known classical algorithm on the same problem size, not a strawman.

## References & Sources

- [PRX Quantum (APS)](https://journals.aps.org/prxquantum/)
- [Nature Physics](https://www.nature.com/nphys/)
- [Physical Review Letters](https://journals.aps.org/prl/)
- [Quantum Volume (Cross et al., 2019)](https://arxiv.org/abs/1902.08181)
- [Benchmarking Quantum Computers (Proctor et al., 2022)](https://arxiv.org/abs/2207.11274)
- [Quantum Error Correction: An Introductory Guide (Roffe, 2019)](https://arxiv.org/abs/1907.11157)
`,
  },
  {
    slug: 'writing-software-engineering-paper',
    title: 'How to Write a Research Paper in Software Engineering: The 2026 Guide',
    subtitle: 'Crafting rigorous case studies for ICSE, FSE, and ASE',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-04-22',
    tags: ['software-engineering', 'hard-tech'],
    image: '/writing-software-engineering-paper.png',
    excerpt: 'A practical guide to writing software engineering research papers in 2026, with a deep focus on case study methodology and publishing at ICSE, FSE, and ASE.',
    sourceUrl: '',
    group: 'hard-tech',
    content: `# How to Write a Research Paper in Software Engineering: The 2026 Guide

## Why Software Engineering Papers Are Different

Software engineering research is inherently empirical. Unlike theoretical computer science, where a proof is a proof, SE papers must demonstrate that their findings generalize to the messy, complex world of real software projects. This means your methodology — how you select subjects, collect data, and control for threats to validity — matters as much as your results. Reviewers are trained in empirical methods and will scrutinize your study design with the same rigor a statistician applies to a clinical trial.

The top venues in 2026 reflect a maturing field. **ICSE** (April, Rio de Janeiro) remains the flagship conference. **FSE** (July, Montreal) now publishes through PACMSE (Proceedings of the ACM on Software Engineering), a journal-first model with continuous submissions. **ASE** (later in 2026) focuses on automation and tooling. A landmark change: ACM became fully Open Access starting January 2026, meaning all papers at ACM-sponsored venues are freely available from day one. Additionally, 67.7% of recent SE papers include replication packages or artifacts — if yours does not, you are already at a disadvantage.

## The Hook: The Art of the Case Study

The case study is the workhorse methodology of software engineering research, and getting it right is harder than most researchers think. The ACM SIGSOFT Empirical Standards now provide explicit criteria for evaluating case study research, and reviewers at ICSE and FSE use them as a checklist.

A strong case study begins with case selection. Why did you choose these specific projects, companies, or systems? Random selection is almost never feasible in SE research, so you must justify your purposive sampling strategy. Are you selecting for diversity (different domains, team sizes, languages)? For intensity (projects that exhibit the phenomenon strongly)? For typicality? State your rationale explicitly.

Data collection must be triangulated. A case study that relies on a single data source — say, only Git logs — is inherently weaker than one that combines repository mining, developer interviews, and issue tracker analysis. The Empirical Standards recommend at least two independent data sources for any case study claim.

Analysis should follow established qualitative or mixed-methods protocols. If you are coding interview transcripts, describe your coding scheme, inter-rater reliability (Cohen's kappa), and how you resolved disagreements. If you are using quantitative metrics from repositories, report effect sizes alongside p-values and justify your statistical tests.

Finally, address generalizability head-on. A case study of three open-source projects cannot claim to represent all of software engineering. Describe the boundaries of your findings and what additional cases would strengthen or challenge your conclusions.

## Step 1: The Literature Review (Don't Skip This)

Before you write a single line of code, you need to know what exists. The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of Software Engineering papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to understand the current landscape of your subarea.
2. **Pass 2 — Read introductions and conclusions** of the 20–30 most relevant papers.
3. **Pass 3 — Deep read** the 5–10 papers whose methodology or findings most closely relate to yours.

Pay special attention to how prior case studies in your area handled threats to validity. Reviewers will expect you to address the same concerns and ideally improve upon prior designs.

## Structure & Standards

A well-structured SE paper includes:

1. **Introduction** — Motivate the problem with a real-world scenario. State research questions explicitly.
2. **Background & Related Work** — Position your work in the empirical landscape.
3. **Study Design** — Research questions, case selection, data collection, analysis procedures. Follow the ACM SIGSOFT Empirical Standards format.
4. **Results** — Organize by research question. Present data before interpretation.
5. **Discussion** — Interpret findings, compare with prior work, discuss implications for practitioners.
6. **Threats to Validity** — Internal, external, construct, and conclusion validity. Be specific, not generic.
7. **Data Availability** — Link to your replication package. With 67.7% of papers including artifacts, this is now table stakes.

## Common Pitfalls

1. **Single-source case studies.** Relying only on repository mining data without triangulating through interviews, surveys, or documentation analysis weakens your claims significantly. The SIGSOFT Empirical Standards explicitly flag single-source designs as a limitation. Use at least two independent data sources.

2. **Missing replication packages.** In 2026, not providing an artifact is a competitive disadvantage. Prepare a replication package that includes your data, analysis scripts, and codebooks from the start of your project, not as an afterthought. Host it on Zenodo or a similar archival platform with a DOI.

3. **Generic threats to validity.** Writing "our results may not generalize to other projects" without explaining *why* and *how* your specific case selection limits generalizability is insufficient. Be concrete: "Our cases are all Java projects with 50+ contributors; findings may differ for smaller projects or those using dynamically typed languages."

## References & Sources

- [ICSE 2026 Call for Papers](https://conf.researchr.org/home/icse-2026)
- [FSE 2026 / PACMSE](https://2026.esec-fse.org/)
- [ASE 2026](https://conf.researchr.org/home/ase-2026)
- [ACM SIGSOFT Empirical Standards](https://www2.sigsoft.org/EmpiricalStandards/)
- [ACM Open Access Policy 2026](https://www.acm.org/publications/openaccess)
- [Yin, R.K. Case Study Research and Applications (6th ed.)](https://us.sagepub.com/en-us/nam/case-study-research-and-applications/book250150)
`,
  },
  {
    slug: 'writing-distributed-systems-paper',
    title: 'How to Write a Research Paper in Distributed Systems: The 2026 Guide',
    subtitle: 'Making scalability claims that survive peer review at SOSP, OSDI, and NSDI',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-04-29',
    tags: ['distributed-systems', 'hard-tech'],
    image: '/writing-distributed-systems-paper.png',
    excerpt: 'A guide to writing distributed systems research papers in 2026, focusing on how to make scalability claims that hold up under scrutiny at SOSP, OSDI, and NSDI.',
    sourceUrl: '',
    group: 'hard-tech',
    content: `# How to Write a Research Paper in Distributed Systems: The 2026 Guide

## Why Distributed Systems Papers Are Different

Distributed systems research has a reputation problem — and it is well-earned. The field has a long history of papers that claim "linear scalability" based on experiments with 8 nodes, or "fault tolerance" tested by killing one process on a single machine. Top venues have responded by raising the bar for experimental rigor to a level that rivals (and sometimes exceeds) any other area of computer science.

The top venues in 2026 are demanding. **SOSP** (the Systems community's premier venue, held biennially) expects multi-year system-building efforts with comprehensive evaluation. **OSDI** has introduced significant changes for 2026: a new Operational Systems track for papers about lessons learned from running production systems, an 8-submissions-per-author limit to reduce review load, and variable-length papers are now encouraged — you use exactly as many pages as your contribution warrants, no more. **NSDI** focuses on networked systems with a 24.2% acceptance rate, meaning roughly 3 out of 4 papers are rejected. These venues do not accept incremental work. You need a genuine systems contribution backed by rigorous evaluation.

## The Hook: Making Scalability Claims That Stick

Scalability is the currency of distributed systems research, and reviewers have become experts at spotting inflated claims. A paper that reports throughput at 1, 2, 4, and 8 nodes and draws a linear trend line is not demonstrating scalability — it is demonstrating that the system works on a small cluster.

Credible scalability evaluation requires three things. First, **scale itself**: test at a scale that is meaningful for your problem. If you are building a key-value store, 8 nodes is not enough. If you are building a consensus protocol, show behavior at the point where network partitions become likely, not just where everything works perfectly. OSDI and SOSP reviewers expect evaluations at 50-100+ nodes for most systems papers.

Second, **the right metrics**: throughput and latency are necessary but not sufficient. Report tail latency (p99, p99.9), not just medians. Show how throughput degrades under contention, not just under ideal partitioning. If your system is distributed, report cross-datacenter performance, not just intra-rack numbers.

Third, **honest comparison**: compare against the strongest available baseline, not a strawman you implemented yourself. If you are building a new consensus protocol, compare against etcd/Raft or a production Paxos implementation, not your own naive Paxos. If no suitable open-source baseline exists, explain why and justify your comparison methodology.

The new Operational Systems track at OSDI 2026 creates an opportunity for a different kind of scalability story: how systems behave at scale *over time*, in production, with real workloads and real failures. If you have production experience, this track values operational insights that would not fit a traditional research paper.

## Step 1: The Literature Review (Don't Skip This)

Before you write a single line of code, you need to know what exists. The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of Distributed Systems papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to identify which systems problems are actively being worked on.
2. **Pass 2 — Read introductions and conclusions** of the 20–30 most relevant papers.
3. **Pass 3 — Deep read** the 5–10 papers closest to your contribution, focusing on their evaluation methodology.

In distributed systems, the related work section is also a minefield. Missing a relevant SOSP or OSDI paper is a reviewer's easiest reason to recommend rejection. Be thorough.

## Structure & Standards

Distributed systems papers follow a well-established structure:

1. **Introduction** — Motivate the problem with a real workload or deployment scenario. State contributions as a numbered list.
2. **Motivation / Background** — Explain why existing systems are insufficient. Use concrete examples and, if possible, production data.
3. **Design** — Present your system architecture. Use clear diagrams. Explain key design decisions and the tradeoffs they entail.
4. **Implementation** — Languages, libraries, lines of code, engineering challenges. This section builds credibility.
5. **Evaluation** — The core of the paper. Scalability experiments, fault injection, comparison with baselines, microbenchmarks for key components.
6. **Discussion** — Limitations, lessons learned, and future directions.
7. **Related Work** — Comprehensive coverage of SOSP, OSDI, NSDI, and EuroSys papers from the last 5–10 years.

With OSDI now encouraging variable-length papers, do not pad your submission to fill pages. A tight 10-page paper with strong evaluation will outperform a sprawling 14-page paper with thin results.

## Common Pitfalls

1. **Small-scale "scalability" experiments.** Testing on fewer than 16 nodes and claiming scalability is the fastest way to lose reviewer confidence. If cloud costs are a constraint, say so honestly and supplement with simulation results at larger scale. But real-system results on real hardware remain the gold standard.

2. **Ignoring failure modes.** A distributed system that is only tested on the happy path is not a distributed system — it is a concurrent program. Inject network partitions, node failures, disk corruption, and clock skew. Report how your system detects, handles, and recovers from each failure mode. SOSP and OSDI reviewers will specifically look for this.

3. **Weak baselines.** Comparing your optimized C++ system against a baseline you wrote in Python over a weekend is not a fair comparison, and reviewers will notice. Use production-grade open-source systems as baselines. If you had to modify a baseline to run your workload, document exactly what you changed and why.

## References & Sources

- [SOSP (ACM Symposium on Operating Systems Principles)](https://sigops.org/s/conferences/sosp/2025/)
- [OSDI 2026 (USENIX Symposium on Operating Systems Design and Implementation)](https://www.usenix.org/conference/osdi26)
- [NSDI 2026 (USENIX Symposium on Networked Systems Design and Implementation)](https://www.usenix.org/conference/nsdi26)
- [The Tail at Scale (Dean & Barroso, 2013)](https://research.google/pubs/pub40801/)
- [Raft Consensus Algorithm (Ongaro & Ousterhout, 2014)](https://raft.github.io/raft.pdf)
- [Designing Data-Intensive Applications (Kleppmann, 2017)](https://dataintensive.net/)
`,
  },
];
