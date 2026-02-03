import type { BlogPost } from './index';

export const emergingPosts: BlogPost[] = [
  {
    slug: 'writing-bioinformatics-paper',
    title: 'How to Write a Research Paper in Bioinformatics: The 2026 Guide',
    subtitle: 'Open Data, Genomic Sequencing, and Reproducible Pipelines',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-06-01',
    tags: ['bioinformatics', 'emerging'],
    excerpt:
      'Bioinformatics papers live or die on reproducibility. Learn how to structure your manuscript, benchmark against state-of-the-art methods using real biological data, and navigate the top open-access venues in the field.',
    sourceUrl: '',
    group: 'emerging',
    image: '/writing-bioinformatics-paper.png',
    content: `## Introduction

Bioinformatics sits at the intersection of biology, computer science, and statistics — and writing a paper in the field demands fluency in all three. Whether you are presenting a novel sequence alignment algorithm, a differential expression pipeline, or a genome-wide association study, the expectations are high: your method must work on real biological data, your code must be available, and your results must be reproducible end to end.

This guide walks you through the structure, standards, and common mistakes of bioinformatics manuscripts as they stand in 2026.

---

## Why Bioinformatics Papers Are Unique

Unlike pure computer science, where synthetic benchmarks can sometimes suffice, bioinformatics reviewers expect your method to be validated on **real biological datasets**. A novel variant caller that only runs on simulated reads will not pass peer review at a top venue. Similarly, unlike wet-lab biology papers, bioinformatics manuscripts must include rigorous algorithmic descriptions, complexity analyses, and open-source code.

The push toward **open data** has reshaped the field. Public repositories such as the Sequence Read Archive (SRA), GEO, and the European Nucleotide Archive (ENA) now host petabytes of sequencing data. Reviewers increasingly ask: "Why did you not benchmark on dataset X?" If a well-known public dataset exists for your problem, you need a good reason for omitting it.

---

## Step 1: The Literature Review (Don't Skip This)

Before you write a single line of code, you need to know what exists. The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of bioinformatics papers in minutes using the "3-Pass Method". Pay special attention to benchmarking papers — they will tell you which tools are considered state-of-the-art and which datasets are standard.

Focus your search on three tiers:
1. **Foundational methods** — BLAST, BWA-MEM2, STAR, DESeq2
2. **Recent competitors** — tools published in the last 18 months that tackle your exact problem
3. **Benchmark studies** — independent evaluations that rank existing tools

---

## Structure and Standards

The standard bioinformatics manuscript follows this structure:

1. **Abstract** — State the biological problem, your computational contribution, and quantitative results.
2. **Introduction** — Motivate the biological question, summarize the computational gap, and state your contribution.
3. **Methods** — Describe your algorithm in enough detail to re-implement. Include pseudocode or a formal description. Specify computational complexity (time and space).
4. **Data** — List every dataset used, with accession numbers. Describe preprocessing steps exactly.
5. **Results** — Compare against at least two state-of-the-art tools on real biological data. Report standard metrics (precision, recall, F1, AUC) with confidence intervals or statistical tests.
6. **Discussion** — Acknowledge limitations. Discuss biological implications, not just computational ones.
7. **Availability** — Link to your open-source repository (GitHub/GitLab). Include a containerized environment (Docker/Singularity) and a Snakemake or Nextflow workflow for full reproducibility.

### Top Venues

- **Bioinformatics** (Oxford University Press) — Fully open access as of 2024. The flagship journal for computational biology methods.
- **NAR Genomics and Bioinformatics** — Open access, strong on databases and web tools.
- **Briefings in Bioinformatics** — Review-oriented; good for survey or benchmarking papers.

---

## Common Pitfalls

### 1. Benchmarking Only on Simulated Data

Simulated reads are useful for controlled experiments, but they cannot replace real biological data. Reviewers will ask: "Does this work on noisy, real-world sequencing runs?" Always include at least one real dataset — ideally from a well-known benchmark like GIAB (Genome in a Bottle) for variant calling or SEQC for RNA-seq.

### 2. Missing Accession Numbers and Software Versions

Every dataset must have an accession number. Every tool you compare against must have a version number. Every parameter you changed from default must be documented. Reproducibility is non-negotiable.

### 3. Ignoring Biological Interpretation

A method that improves F1 by 2% is not interesting unless you explain *why* it matters biologically. Did it recover a known disease variant that competitors missed? Did it correctly assemble a difficult repetitive region? Tie your computational results back to biology.

---

## References

- Altschul, S. F. et al. (1990). Basic local alignment search tool. *Journal of Molecular Biology*, 215(3), 403–410.
- Li, H. (2018). Minimap2: pairwise alignment for nucleotide sequences. *Bioinformatics*, 34(18), 3094–3100.
- Love, M. I., Huber, W., & Anders, S. (2014). Moderated estimation of fold change and dispersion for RNA-seq data with DESeq2. *Genome Biology*, 15(12), 550.
- Mangul, S. et al. (2019). Systematic benchmarking of omics computational tools. *Nature Communications*, 10, 1393.
- Zook, J. M. et al. (2019). An open resource for accurately benchmarking small variant and reference calls. *Nature Biotechnology*, 37, 561–566.
`,
  },
  {
    slug: 'writing-quant-finance-paper',
    title: 'How to Write a Research Paper in Quantitative Finance: The 2026 Guide',
    subtitle: 'Backtesting, Overfitting, and the Deflated Sharpe Ratio',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-06-08',
    tags: ['quant-finance', 'emerging'],
    excerpt:
      'Quantitative finance papers are plagued by backtest overfitting and p-hacking. Learn how to structure your manuscript, report honest performance metrics, and avoid the most common statistical traps.',
    sourceUrl: '',
    group: 'emerging',
    image: '/writing-quant-finance-paper.png',
    content: `## Introduction

Quantitative finance is a field where a single decimal point can mean millions of dollars — and where a single methodological shortcut can render an entire paper worthless. The central challenge of writing a quant finance paper in 2026 is not finding an alpha signal; it is convincing skeptical reviewers that your signal is real and not an artifact of data snooping.

This guide covers the structure, statistical standards, and pitfalls you must navigate to publish credible research in quantitative finance.

---

## The Overfitting Epidemic

The dirty secret of quantitative finance research is that most published trading strategies do not survive out-of-sample testing. Bailey and López de Prado demonstrated this forcefully in their work on **backtest overfitting**: when researchers test hundreds of strategy configurations on the same historical data and report only the best-performing one, the resulting Sharpe ratio is meaningless.

Their **Deflated Sharpe Ratio (DSR)** corrects for the number of trials conducted, analogous to a Bonferroni correction in medical statistics. If your paper proposes a trading strategy and does not address multiple testing, informed reviewers will reject it immediately.

This is the context you are writing into. Your paper must be statistically honest from the first page.

---

## Step 1: The Literature Review (Don't Skip This)

Before you write a single line of code, you need to know what exists. The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of quantitative finance papers in minutes using the "3-Pass Method". Pay close attention to the empirical finance literature — many "novel" strategies are rediscoveries of known anomalies (momentum, value, carry) dressed in new notation.

Key areas to survey:
1. **Factor models** — Fama-French, Carhart, and the zoo of factors
2. **Market microstructure** — order flow, bid-ask dynamics, latency
3. **Statistical methodology** — multiple testing corrections, walk-forward validation, reality checks

---

## Structure and Standards

A strong quantitative finance manuscript follows this structure:

1. **Abstract** — State the financial question, your methodology, and the key quantitative result (including statistical significance).
2. **Introduction** — Motivate the economic hypothesis. Clearly separate your contribution from existing work.
3. **Data** — Describe your data sources (Bloomberg, CRSP, TAQ, etc.), sample period, filtering criteria, and survivorship bias treatment.
4. **Methodology** — Present your model formally. If you are proposing a trading strategy, specify entry/exit rules, position sizing, and transaction cost assumptions.
5. **Results** — Report in-sample *and* out-of-sample performance. Include the Deflated Sharpe Ratio or an equivalent multiple-testing correction. Show equity curves, drawdown analysis, and turnover statistics.
6. **Robustness** — Test across sub-periods, asset classes, and parameter perturbations. A strategy that only works in US large-cap equities from 2010–2020 is not robust.
7. **Discussion** — Address economic intuition. Why does this signal exist? Is it compensation for risk, a behavioral anomaly, or a market friction?

### Top Venues

- **Quantitative Finance** (Taylor & Francis) — The primary journal for mathematical and computational finance.
- **Journal of Financial Economics** — Top-tier, extremely competitive; emphasizes economic content.
- **arXiv q-fin** — Preprint server; fast dissemination, no peer review. Essential for establishing priority.

---

## Common Pitfalls

### 1. P-Hacking Through Strategy Selection

Testing 500 parameter combinations and reporting the best one is not research — it is curve fitting. Always report how many configurations you tested. Use the Deflated Sharpe Ratio or the Probabilistic Sharpe Ratio to adjust for selection bias. Better yet, pre-register your strategy specification before running the backtest.

### 2. Ignoring Transaction Costs and Slippage

A strategy with a 2.0 Sharpe ratio that requires turning over the entire portfolio daily will be eaten alive by transaction costs. Report net-of-cost returns using realistic assumptions. For high-frequency strategies, model market impact explicitly.

### 3. Survivorship and Look-Ahead Bias

If your equity universe only includes stocks that exist today, you have survivorship bias. If your model uses data that would not have been available at the time of the trade (e.g., restated earnings), you have look-ahead bias. Both are fatal. Document your delistings treatment and point-in-time data procedures.

---

## References

- Bailey, D. H. & López de Prado, M. (2014). The Deflated Sharpe Ratio: Correcting for Selection Bias, Backtest Overfitting, and Non-Normality. *Journal of Portfolio Management*, 40(5), 94–107.
- Bailey, D. H., Borwein, J. M., López de Prado, M., & Zhu, Q. J. (2017). The Probability of Backtest Overfitting. *Journal of Computational Finance*, 20(4), 39–69.
- Harvey, C. R., Liu, Y., & Zhu, H. (2016). …and the Cross-Section of Expected Returns. *Review of Financial Studies*, 29(1), 5–68.
- López de Prado, M. (2018). *Advances in Financial Machine Learning*. Wiley.
- Fama, E. F. & French, K. R. (2015). A five-factor asset pricing model. *Journal of Financial Economics*, 116(1), 1–22.
`,
  },
  {
    slug: 'writing-hci-paper',
    title: 'How to Write a Research Paper in HCI: The 2026 Guide',
    subtitle: 'User Studies, Impact Measurement, and Research Ethics',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-06-15',
    tags: ['hci', 'emerging'],
    excerpt:
      'HCI papers require a delicate balance of system design, user evaluation, and ethical oversight. Learn how to structure your manuscript for CHI, handle IRB requirements, and avoid the most common review pitfalls.',
    sourceUrl: '',
    group: 'emerging',
    image: '/writing-hci-paper.png',
    content: `## Introduction

Human-Computer Interaction (HCI) is one of the broadest fields in computing. A single conference like ACM CHI spans papers on accessibility, virtual reality, social computing, health informatics, creativity support, and more. What unites them is a focus on **people** — how they use, experience, and are affected by technology.

Writing an HCI paper in 2026 means grappling with user studies, ethical review boards, mixed methods, and an increasingly rigorous statistical culture. This guide covers everything from manuscript structure to the specific pitfalls that trip up newcomers.

---

## Why HCI Papers Are Different

Unlike systems papers (which are judged on throughput and latency) or ML papers (which are judged on benchmark accuracy), HCI papers are judged on **user impact**. Did people actually benefit from your system? Was the study well-designed? Were participants treated ethically?

This emphasis on human factors means that HCI papers often include qualitative data (interviews, observations, thematic analyses) alongside quantitative metrics (task completion time, error rates, Likert scales). Reviewers expect you to be fluent in both.

A major shift in 2026 is ACM's transition to **fully open access** starting January 2026, making all CHI and UIST papers freely available. This increases visibility but also raises the bar — your work will be read by a wider audience.

---

## Step 1: The Literature Review (Don't Skip This)

Before you write a single line of code, you need to know what exists. The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of HCI papers in minutes using the "3-Pass Method". HCI literature is scattered across CHI, UIST, CSCW, DIS, and many other venues, so a systematic search tool is essential.

Organize your review around:
1. **Domain knowledge** — What is known about the user population and task you are studying?
2. **Design precedents** — What systems have been built before? What worked and what failed?
3. **Methodological foundations** — What study designs and analysis methods are standard in your sub-area?

---

## Structure and Standards

A typical HCI paper follows this structure:

1. **Abstract** — State the user problem, your system or study design, and the key findings.
2. **Introduction** — Motivate the human need. Anchor it in real user experiences, not just technical gaps.
3. **Related Work** — Position your contribution across both the *domain* (e.g., accessibility, health) and the *methodology* (e.g., design probe, controlled experiment).
4. **System Design** — If you built a system, describe the design rationale, the iterative design process, and the final interface. Include annotated screenshots or figures.
5. **User Study** — Describe your study protocol in detail: participants (demographics, recruitment, compensation), tasks, conditions, measures, and analysis plan. State your IRB/ethics board approval number.
6. **Results** — Report both quantitative and qualitative findings. Use appropriate statistical tests for quantitative data. For qualitative data, describe your coding process (e.g., thematic analysis, affinity diagramming).
7. **Discussion** — Reflect on what the results mean for design. Discuss limitations, generalizability, and implications for the broader HCI community.

### Top Venues

- **ACM CHI** — The flagship HCI conference. Fully open access from January 2026. Accepts a wide range of methods and topics.
- **ACM UIST** — Focuses on novel interaction techniques and systems. Highly competitive.
- **ACM IUI** — Intelligent user interfaces; strong overlap with AI and HCI.

### Ethics and Oversight

All user studies require ethics board (IRB/ERB) approval. The **SIGCHI Research Ethics Committee** provides guidelines specific to HCI research, covering informed consent, data privacy, and vulnerable populations. If your study involves deception, physiological data, or sensitive topics, expect additional scrutiny. Include your approval reference in the paper.

---

## Common Pitfalls

### 1. Weak Study Design

The most common rejection reason at CHI is a poorly designed user study. Common problems include: too few participants for the statistical test used, no control condition, confounded variables, and leading task instructions. Plan your study with a statistician or experienced HCI researcher before running it.

### 2. Ignoring Qualitative Rigor

If you include interview data, you must analyze it systematically. Listing a few cherry-picked quotes is not thematic analysis. Describe your coding procedure: Who coded the data? How were themes developed? Was inter-rater reliability measured? Reviewers increasingly expect methodological transparency for qualitative work.

### 3. Missing Positionality and Reflexivity

HCI research involves subjective judgments — from design decisions to interview interpretation. Reviewers now expect authors to reflect on their own positionality: How might your background, assumptions, or relationship to participants have shaped the study? A brief reflexivity statement is becoming standard practice.

---

## References

- Wobbrock, J. O. & Kientz, J. A. (2016). Research Contributions in Human-Computer Interaction. *Interactions*, 23(3), 38–44.
- Braun, V. & Clarke, V. (2006). Using thematic analysis in psychology. *Qualitative Research in Psychology*, 3(2), 77–101.
- Creswell, J. W. & Creswell, J. D. (2018). *Research Design: Qualitative, Quantitative, and Mixed Methods Approaches*. Sage.
- ACM SIGCHI Research Ethics Committee. (2024). Ethics guidelines for HCI research. https://sigchi.org/ethics/
- Lazar, J., Feng, J. H., & Hochheiser, H. (2017). *Research Methods in Human-Computer Interaction*. Morgan Kaufmann.
`,
  },
  {
    slug: 'writing-signal-processing-paper',
    title: 'How to Write a Research Paper in Signal Processing: The 2026 Guide',
    subtitle: 'Algorithm Complexity, Reproducibility, and IEEE Standards',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-06-22',
    tags: ['signal-processing', 'emerging'],
    excerpt:
      'Signal processing papers demand rigorous analysis of computational cost alongside performance gains. Learn how to structure your manuscript for IEEE venues, report complexity properly, and avoid common review pitfalls.',
    sourceUrl: '',
    group: 'emerging',
    image: '/writing-signal-processing-paper.png',
    content: `## Introduction

Signal processing is one of the oldest and most mathematically rigorous branches of electrical engineering. From speech recognition and medical imaging to radar and communications, signal processing algorithms underpin the systems we rely on daily. Writing a paper in this field in 2026 means navigating a tradition that values formal proofs, complexity analysis, and carefully designed experiments — often on both synthetic and real-world signals.

This guide covers the expectations, structure, and pitfalls specific to signal processing manuscripts.

---

## The Complexity Imperative

Signal processing has a distinctive requirement that sets it apart from many adjacent fields: **computational cost must be explicitly analysed**. It is not enough to show that your new beamforming algorithm or sparse recovery method achieves lower error than the baseline. Reviewers will immediately ask: "At what computational cost?"

This means you must provide Big-O complexity for your algorithm (both time and space), and ideally report wall-clock runtime comparisons on standardized hardware. If your method is O(N^3) while the baseline is O(N log N), a marginal performance improvement will not justify the cost. Conversely, if your method matches state-of-the-art accuracy at significantly lower complexity, that alone can be a strong contribution.

---

## Step 1: The Literature Review (Don't Skip This)

Before you write a single line of code, you need to know what exists. The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of signal processing papers in minutes using the "3-Pass Method". Signal processing has a deep back-catalogue — algorithms from the 1960s (FFT, Kalman filter) are still the benchmarks to beat — so make sure your review covers both classic and recent work.

Structure your review around:
1. **Classical foundations** — Wiener filter, matched filter, FFT, wavelet transforms
2. **Modern methods** — compressed sensing, deep unfolding, graph signal processing
3. **Application-specific benchmarks** — standard datasets and evaluation protocols for your sub-area (speech, image, biomedical, communications)

---

## Structure and Standards

A signal processing paper typically follows this structure:

1. **Abstract** — State the signal processing problem, your algorithmic contribution, and quantitative results including complexity.
2. **Introduction** — Motivate the problem. Clearly state your contribution as a numbered list (this is expected at IEEE venues).
3. **Signal Model** — Define your signal model mathematically. State all assumptions (stationarity, sparsity, noise distribution). Use standard notation from the IEEE Signal Processing Society.
4. **Proposed Method** — Present your algorithm step by step. Include pseudocode. Provide a formal complexity analysis (time and space).
5. **Theoretical Analysis** — If applicable, prove convergence, optimality, or error bounds. This section elevates a paper from "engineering contribution" to "archival contribution."
6. **Experiments** — Test on both synthetic data (where ground truth is known) and real-world data. Compare against at least three baselines. Report metrics appropriate to your sub-area (SNR, MSE, PESQ for speech, SSIM for images, BER for communications). Include runtime comparisons.
7. **Conclusion** — Summarize contributions and state limitations.

### Top Venues

- **IEEE Signal Processing Letters** — Short papers (4 pages). Fast review cycle. Ideal for focused algorithmic contributions.
- **IEEE Transactions on Signal Processing** — The flagship archival journal. Longer papers with theoretical depth.
- **ICASSP** (IEEE International Conference on Acoustics, Speech and Signal Processing) — The premier conference. Competitive acceptance rate around 45%.

---

## Common Pitfalls

### 1. Missing Complexity Analysis

This is the single most common reason signal processing papers are sent back for major revision. If you propose a new algorithm, you must state its computational complexity explicitly. "Our method is faster" without formal analysis is insufficient. Provide Big-O notation and, where possible, empirical runtime plots as a function of input size.

### 2. Unfair Baseline Comparisons

Comparing your MATLAB prototype against a competitor's unoptimized Python script proves nothing about algorithmic complexity. When reporting runtime, ensure all methods are implemented in the same language, on the same hardware, and with the same level of optimization. Alternatively, report the number of floating-point operations (FLOPs) as a hardware-independent metric.

### 3. Ignoring the Signal Model Assumptions

Every signal processing algorithm makes assumptions: stationarity, Gaussianity, sparsity, bandlimitedness. If your method assumes a sparse signal but you test it on dense signals without discussing performance degradation, reviewers will flag it. State your assumptions clearly and test what happens when they are violated.

---

## References

- Oppenheim, A. V. & Willsky, A. S. (1997). *Signals and Systems*. Prentice Hall.
- Candès, E. J. & Wakin, M. B. (2008). An Introduction to Compressive Sampling. *IEEE Signal Processing Magazine*, 25(2), 21–30.
- Ortega, A. et al. (2018). Graph Signal Processing: Overview, Challenges, and Applications. *Proceedings of the IEEE*, 106(5), 808–828.
- Monga, V., Li, Y., & Eldar, Y. C. (2021). Algorithm Unrolling: Interpretable, Efficient Deep Learning for Signal Processing. *IEEE Signal Processing Magazine*, 38(2), 18–44.
- Stoica, P. & Moses, R. (2005). *Spectral Analysis of Signals*. Prentice Hall.
`,
  },
  {
    slug: 'writing-data-science-paper',
    title: 'How to Write a Research Paper in Data Science: The 2026 Guide',
    subtitle: 'Data Cleaning, Provenance, and Fairness',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-06-29',
    tags: ['data-science', 'emerging'],
    excerpt:
      'Data science papers are judged not just on model accuracy but on data quality, provenance, and ethical impact. Learn how to structure your manuscript, document your data pipeline, and address bias and fairness.',
    sourceUrl: '',
    group: 'emerging',
    image: '/writing-data-science-paper.png',
    content: `## Introduction

Data science has evolved from a buzzword into a legitimate academic discipline with its own venues, methodological standards, and review criteria. But unlike established fields such as statistics or machine learning, data science papers are evaluated on a broader set of concerns: not just model performance, but **data quality, provenance, documentation, bias, and real-world impact**.

Writing a data science paper in 2026 means taking the entire pipeline seriously — from data collection and cleaning through modeling to deployment and ethical implications. This guide covers the standards, structure, and mistakes specific to the field.

---

## The Data Is the Contribution

In many data science papers, the primary contribution is not a new algorithm but a new dataset, a new benchmark, or a rigorous analysis of an existing dataset. The NeurIPS Datasets and Benchmarks track, launched in 2021, formalized this: papers are reviewed on the quality, documentation, and potential impact of the dataset itself.

This means that **data provenance** — where did the data come from, how was it collected, who consented, and what biases does it contain — is not a footnote. It is a core section of your paper. Reviewers will scrutinize your data documentation as carefully as they scrutinize your model architecture.

The rise of concern around **fairness and bias** adds another layer. If your dataset or model affects people (credit scoring, hiring, healthcare, criminal justice), you must assess whether it produces disparate outcomes across demographic groups. Ignoring this is no longer acceptable at top venues.

---

## Step 1: The Literature Review (Don't Skip This)

Before you write a single line of code, you need to know what exists. The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of data science papers in minutes using the "3-Pass Method". Data science draws from statistics, machine learning, databases, and domain sciences, so your literature search must be deliberately broad.

Organize your review around:
1. **Datasets and benchmarks** — What datasets exist for your problem? How are they documented? What are their known limitations?
2. **Methodology** — What modeling and analysis approaches are standard? What evaluation metrics are expected?
3. **Ethics and fairness** — What fairness criteria have been applied in related work? What biases have been identified?

---

## Structure and Standards

A data science paper typically follows this structure:

1. **Abstract** — State the problem, the data, your method, and the key result. If fairness or bias is relevant, mention it here.
2. **Introduction** — Motivate the real-world problem. Explain why existing data or methods are insufficient.
3. **Data** — This is often the most important section. Describe:
   - **Source and collection** — Where did the data come from? Was it scraped, surveyed, purchased, or generated?
   - **Preprocessing and cleaning** — What steps did you take? What was removed and why? Report the percentage of missing values, duplicates, and outliers.
   - **Documentation** — Provide a datasheet (following Gebru et al.) or a data card. Include schema descriptions, value distributions, and known limitations.
   - **Ethics** — Did data collection involve human subjects? Was consent obtained? Is the data de-identified? Could it be re-identified?
4. **Method** — Describe your modeling approach. Justify your choice of algorithm. If you are proposing a new method, compare it against strong baselines.
5. **Experiments** — Report results with proper statistical treatment (confidence intervals, significance tests, effect sizes). Use multiple evaluation metrics — accuracy alone is rarely sufficient.
6. **Fairness Analysis** — If your work affects people, measure outcomes across relevant demographic groups. Report metrics such as demographic parity, equalized odds, or calibration. Discuss trade-offs.
7. **Discussion** — Address limitations, generalizability, and potential for misuse. Data science papers that ignore societal implications increasingly face desk rejection.

### Top Venues

- **KDD** (ACM SIGKDD Conference on Knowledge Discovery and Data Mining) — The premier venue for applied data science. Strong emphasis on real-world impact.
- **NeurIPS Datasets and Benchmarks Track** — Dedicated to dataset and benchmark contributions. Rigorous documentation requirements.
- **JMLR** (Journal of Machine Learning Research) — Open access journal. Accepts data science papers with strong methodological contributions.

---

## Common Pitfalls

### 1. Treating Data Cleaning as an Afterthought

Many data science papers describe their model in exquisite detail but dismiss preprocessing with a single sentence: "We removed missing values and normalized features." This is unacceptable. Data cleaning decisions (imputation strategy, outlier treatment, feature encoding) directly affect results. Document every step and, where possible, test the sensitivity of your results to cleaning choices.

### 2. Ignoring Data Provenance and Consent

If you scraped data from a public website, that does not automatically make it ethical to use. Review the website's terms of service, consider whether users had a reasonable expectation of privacy, and check if your institution's IRB considers it human subjects research. Datasets like CelebA and MS-COCO have faced criticism for consent and representation issues — learn from these cases.

### 3. Reporting Accuracy Without Fairness Metrics

A model with 95% accuracy that performs at 85% for a minority subgroup is not a good model — it is a biased one. If your data contains demographic information (or proxies for it), report disaggregated performance. If your data does not contain demographic information but affects people, discuss this limitation explicitly. Reviewers at KDD and NeurIPS now routinely check for fairness analysis.

---

## References

- Gebru, T. et al. (2021). Datasheets for Datasets. *Communications of the ACM*, 64(12), 86–92.
- Paullada, A. et al. (2021). Data and its (dis)contents: A survey of dataset development and use in machine learning research. *Patterns*, 2(11), 100336.
- Mehrabi, N. et al. (2021). A Survey on Bias and Fairness in Machine Learning. *ACM Computing Surveys*, 54(6), 1–35.
- Sambasivan, N. et al. (2021). "Everyone wants to do the model work, not the data work": Data Cascades in High-Stakes AI. *Proceedings of CHI 2021*.
- Hutchinson, B. et al. (2021). Towards Accountability for Machine Learning Datasets. *Proceedings of FAccT 2021*.
`,
  },
];
