import type { BlogPost } from './index';

export const quantSciencesPosts: BlogPost[] = [
  {
    slug: 'writing-astrophysics-paper',
    title: 'How to Write a Research Paper in Astrophysics: The 2026 Guide',
    subtitle: 'Building reproducible data reduction pipelines and publishing in ApJ, A&A, and MNRAS',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-05-12',
    tags: ['astrophysics', 'quant-sciences'],
    excerpt: 'A practical guide to writing astrophysics research papers in 2026, covering data reduction pipelines, reproducibility standards, and what ApJ, A&A, and MNRAS expect from your submission.',
    sourceUrl: '',
    group: 'quant-sciences',
    image: '/writing-astrophysics-paper.png',
    content: `# How to Write a Research Paper in Astrophysics: The 2026 Guide

## Introduction

Astrophysics papers live and die on data. Unlike theoretical physics where an elegant derivation can stand on its own, observational and computational astrophysics demands that you show exactly how you went from raw telescope output to scientific conclusions. Reviewers at the top journals will scrutinize every step of your data reduction, and if they cannot reproduce your pipeline, your paper is dead on arrival.

The field publishes primarily through three journals. **The Astrophysical Journal (ApJ)**, published by the American Astronomical Society, remains the dominant venue for North American researchers and carries a 2024 impact factor of approximately 4.8. **Astronomy & Astrophysics (A&A)** serves the European community and requires that at least one author be affiliated with a member-state institution for standard submissions. **Monthly Notices of the Royal Astronomical Society (MNRAS)**, published by Oxford University Press, is the flagship British journal and is fully open to international submissions. All three are peer-reviewed, and all three expect data products and code to be publicly available.

What makes astrophysics papers unique is the sheer volume of ancillary material. Between data tables, pipeline scripts, calibration files, and supplementary figures, the supporting material often dwarfs the paper itself. Learning to manage this complexity is the first skill you need.

## The Hook: Data Reduction and Reproducible Pipelines

The defining challenge of writing an astrophysics paper in 2026 is reproducibility at the pipeline level. It is no longer acceptable to describe your data reduction in prose and expect reviewers to take your word for it. You must provide the pipeline itself.

This starts with your choice of tools. For optical and infrared data, standard pipelines like **IRAF** (now largely superseded by **astropy** and its affiliated packages), **CASA** for radio interferometry, and **HEASoft** for X-ray data are expected. If you build a custom pipeline, it must be documented to a standard where a competent graduate student could re-run it from raw data to final products. The preferred approach in 2026 is to package your pipeline as a GitHub repository with a clear README, a requirements file, and example data.

The major observatories now mandate this. JWST data papers are expected to reference their MAST data products. ALMA papers must cite their project codes and provide links to the archive. If you observed with VLT, Gemini, or Keck, include your program IDs and describe the archival data access path.

Your Methods section must walk through calibration, background subtraction, source extraction, and any modeling steps with explicit references to the software versions used. Statements like "we reduced the data using standard procedures" will be flagged by reviewers. Instead, write: "We performed flat-field correction and bias subtraction using astropy v6.0.1 (Astropy Collaboration 2022), followed by aperture photometry using photutils v1.10." Version numbers matter because pipeline behavior changes between releases.

Finally, publish your reduced data products. ApJ and MNRAS both support machine-readable tables, and A&A requires that large catalogs be deposited at CDS (Centre de Donnees astronomiques de Strasbourg). This is not optional — it is a condition of publication.

## Step 1: The Literature Review (Don't Skip This)

Astrophysics moves fast. New survey data from JWST, Euclid, and the Vera Rubin Observatory generates hundreds of papers per month. You need a systematic approach to stay current without drowning.

The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of Astrophysics papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to identify which groups are working on similar targets or methods.
2. **Pass 2 — Read introductions and conclusions** of the 20-30 most relevant papers to understand the current consensus.
3. **Pass 3 — Deep read** the 5-10 papers that are closest to your contribution, paying particular attention to their data reduction choices.

Use NASA ADS in parallel to track citation networks. If a key calibration paper has been superseded, you need to know before submission, not after.

## Structure and Standards

A standard astrophysics paper follows this structure:

1. **Abstract** — State the observation, method, and key result with quantitative values. Include uncertainties.
2. **Introduction** — Motivate the science question. Place your work in context of existing surveys and missions.
3. **Observations and Data Reduction** — This is the critical section. Describe your instrument, observing conditions, pipeline, and calibration in full detail.
4. **Analysis** — Present your modeling, fitting, or statistical methods. Reference software explicitly.
5. **Results** — Present findings with error bars, confidence intervals, and systematic uncertainty budgets.
6. **Discussion** — Compare with prior work. Address discrepancies honestly.
7. **Conclusions** — Summarize contributions. State what follow-up observations are needed.

ApJ uses the AASTeX LaTeX class (v6.3.1 as of 2026). A&A provides its own aa.cls class file. MNRAS uses mnras.cls. Do not submit a paper formatted for the wrong journal — it signals carelessness. All three journals have no strict page limits for Letters-format papers but impose limits on regular articles (ApJ Letters: 4 pages; MNRAS Letters: 5 pages).

Related work is typically woven into the Introduction rather than appearing as a standalone section. This is a field convention — follow it.

## Common Pitfalls

### 1. Inadequate Uncertainty Quantification

Reporting a measurement without a systematic error budget is the most common reason for major revisions. Statistical uncertainties alone are insufficient. You must account for calibration uncertainties, model-dependent systematics, and cosmic variance where applicable. Use Monte Carlo or bootstrap methods to propagate uncertainties through your pipeline, and report both statistical and systematic components separately.

### 2. Ignoring Selection Effects

Every astronomical survey has selection functions. If you observed only the brightest sources in a flux-limited sample, your conclusions about the population are biased. Reviewers will immediately ask about completeness corrections. Address this proactively by describing your selection criteria, computing completeness as a function of relevant parameters (flux, redshift, magnitude), and discussing how incompleteness affects your conclusions.

### 3. Failing to Archive Data and Code

In 2026, "data available upon reasonable request" is no longer acceptable at any major astrophysics journal. ApJ requires a Data Availability Statement. MNRAS mandates that supplementary data be deposited in a recognized repository. A&A requires CDS deposits for catalogs. Failing to prepare these materials before submission will delay your paper by weeks or months during revisions.

## References

- [The Astrophysical Journal — Author Guidelines](https://journals.aas.org/apj-author-instructions/)
- [Astronomy & Astrophysics — Author Information](https://www.aanda.org/for-authors)
- [Monthly Notices of the Royal Astronomical Society — Submission Guidelines](https://academic.oup.com/mnras/pages/General_Instructions)
- [Astropy: A Community Python Package for Astronomy (Astropy Collaboration, 2022)](https://www.astropy.org/)
- [NASA ADS — Astrophysics Data System](https://ui.adsabs.harvard.edu/)
`,
  },
  {
    slug: 'writing-high-energy-physics-paper',
    title: 'How to Write a Research Paper in High Energy Physics: The 2026 Guide',
    subtitle: 'Navigating large collaborations and publishing in Physical Review Letters and Physical Review D',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-05-19',
    tags: ['high-energy-physics', 'quant-sciences'],
    excerpt: 'A practical guide to writing high energy physics papers in 2026, focusing on the unique challenges of large-collaboration authorship, internal review processes, and what PRL and PRD expect.',
    sourceUrl: '',
    group: 'quant-sciences',
    image: '/writing-high-energy-physics-paper.png',
    content: `# How to Write a Research Paper in High Energy Physics: The 2026 Guide

## Introduction

High energy physics (HEP) is unlike any other field in science when it comes to writing papers. A typical ATLAS or CMS paper at the LHC carries 3,000+ authors. The internal review process can take six months to a year. And the writing itself is subject to collaboration-wide editorial boards, physics validation committees, and style guides that dictate everything from how you label your axes to which font you use in figures.

If you are new to HEP, this workflow can feel overwhelming. But the constraints exist for good reason: when a collaboration claims to have discovered a new particle or measured a cross-section to sub-percent precision, every sentence in that paper must withstand scrutiny from thousands of physicists and the broader scientific community.

The primary venues are **Physical Review Letters (PRL)**, with a 2024 impact factor of approximately 8.1, which publishes short, high-impact results across all of physics; and **Physical Review D (PRD)**, which serves as the standard journal for detailed HEP analyses. **Journal of High Energy Physics (JHEP)** and **The European Physical Journal C (EPJC)** are also common targets, particularly for theoretical and phenomenological work. PRL imposes a strict 4-page limit (3,750 words), which forces extreme clarity and economy of language.

## The Hook: Writing Within Large Collaborations

The defining challenge of HEP paper-writing is that you are not writing alone. Even if you performed the analysis, the paper belongs to the collaboration. Understanding and navigating the internal publication process is as important as the physics itself.

In ATLAS, every paper passes through an Editorial Board (EB), which assigns editors and reviewers from within the collaboration. The analysis must first be approved by the relevant physics group (e.g., Higgs, Exotics, Standard Model). Only after the physics group signs off does the paper enter the EB pipeline, where it undergoes line-by-line review. CMS follows a similar structure with its Physics Analysis Summary (PAS) and final paper stages. LHCb and ALICE have their own variants.

As the primary analyst and lead author, your job is to prepare the paper draft according to the collaboration's style guide, respond to internal reviewer comments (which can number in the hundreds), and shepherd the paper through circulation — the period where every collaboration member can comment. This process teaches you to write with extraordinary precision. Every claim must be backed by an approved internal note. Every systematic uncertainty must be validated by the relevant working group.

For theorists and phenomenologists working outside large collaborations, the writing process is more conventional but no less rigorous. PRL and PRD reviewers expect clean notation, explicit statement of approximations, and comparison with existing experimental results. If your theory predicts an observable, you must compare it quantitatively with the latest data from the PDG (Particle Data Group) or direct experimental measurements.

The practical implication is this: start writing early. In a large collaboration, the paper draft should be taking shape while the analysis is still being finalized. Waiting until the analysis is "done" before starting to write is a recipe for missing conference deadlines and losing priority.

## Step 1: The Literature Review (Don't Skip This)

HEP has a unique literature landscape. The field relies heavily on preprints, and most papers appear on arXiv (hep-ex, hep-ph, hep-th, hep-lat) months or years before journal publication. INSPIRE-HEP is the canonical search engine and citation tracker.

The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of High Energy Physics papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to map the current state of measurements and theoretical predictions in your channel.
2. **Pass 2 — Read introductions and conclusions** of the 20-30 most relevant papers, focusing on how they handle systematics.
3. **Pass 3 — Deep read** the 5-10 papers closest to your analysis, examining their statistical methods and limit-setting procedures.

Cross-reference with INSPIRE-HEP to ensure you are citing the latest collaboration results, not superseded preliminary versions.

## Structure and Standards

A standard HEP experimental paper follows this structure:

1. **Introduction** — State the physics motivation. Reference the relevant Standard Model prediction or BSM scenario.
2. **Detector and Data** — Describe the detector subsystems used, the dataset (integrated luminosity, center-of-mass energy, run period), and trigger requirements.
3. **Event Selection** — Detail your selection criteria, including object definitions (electrons, muons, jets, missing transverse energy) with explicit pT and eta cuts.
4. **Background Estimation** — Describe data-driven and MC-based background estimates separately.
5. **Systematic Uncertainties** — Enumerate every source with its impact on the final result. This section is where reviewers spend the most time.
6. **Results** — Present the measurement or limit. Use CLs for exclusion limits. Report observed and expected values.
7. **Conclusion** — Summarize without overstating significance.

For PRL, you must compress this into 4 pages. The standard approach is to move detailed selections and systematics to supplementary material. PRD allows full-length papers (typically 15-30 pages for a major analysis).

Collaboration papers use the REVTeX 4.2 LaTeX class for APS journals. Figures must use the collaboration's official style (ROOT or matplotlib with approved color palettes). CMS and ATLAS both publish detailed style guides — follow them exactly.

## Common Pitfalls

### 1. Overclaiming Statistical Significance

In HEP, the threshold for discovery is 5 sigma and for evidence is 3 sigma. These are not suggestions — they are community standards codified over decades. If your result is at 2.8 sigma, do not frame it as "strong evidence." Frame it as "an excess consistent with [hypothesis] at 2.8 standard deviations." PRL reviewers will enforce this distinction rigorously. Look-elsewhere effects must be accounted for whenever you report local significance.

### 2. Inadequate Systematic Uncertainty Treatment

Listing systematic uncertainties in a table without explaining how each was derived is a red flag. Reviewers expect to see the methodology: was the jet energy scale uncertainty derived from in-situ calibration? Was the PDF uncertainty evaluated using the Hessian method or MC replicas? Each systematic must have a documented provenance traceable to an approved calibration note or public result.

### 3. Ignoring the Collaboration Timeline

If you plan to present results at a major conference (Moriond, ICHEP, Lepton Photon), you must work backward from the collaboration's internal deadlines. ATLAS and CMS typically require papers to be in circulation 4-6 weeks before conference presentation. Missing this window means your result either gets delayed by six months or goes out as a preliminary result (conference note) without journal publication.

## References

- [Physical Review Letters — Author Information](https://journals.aps.org/prl/authors)
- [Physical Review D — Author & Submission Information](https://journals.aps.org/prd/authors)
- [INSPIRE-HEP Literature Database](https://inspirehep.net/)
- [Particle Data Group — Review of Particle Physics](https://pdg.lbl.gov/)
- [ATLAS Publication Policy](https://atlas.cern/resources/publications)
`,
  },
  {
    slug: 'writing-condensed-matter-paper',
    title: 'How to Write a Research Paper in Condensed Matter Physics: The 2026 Guide',
    subtitle: 'Rigorous material characterization and publishing in Physical Review B and PRX',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-06-02',
    tags: ['condensed-matter', 'quant-sciences'],
    excerpt: 'A practical guide to writing condensed matter physics papers in 2026, covering material characterization rigor, data presentation standards, and what Physical Review B and PRX expect.',
    sourceUrl: '',
    group: 'quant-sciences',
    image: '/writing-condensed-matter-paper.png',
    content: `# How to Write a Research Paper in Condensed Matter Physics: The 2026 Guide

## Introduction

Condensed matter physics is the largest subfield of physics by publication volume, and for good reason — it encompasses everything from superconductivity and magnetism to topological materials and soft matter. This breadth means that writing standards vary significantly between subfields, but one principle is universal: your material characterization must be bulletproof.

Unlike high energy physics, where the community shares a small number of massive facilities, condensed matter researchers grow their own crystals, fabricate their own devices, and build their own measurement setups. This means reviewers cannot independently verify your material quality from shared datasets. They must trust your characterization — and they will scrutinize it intensely.

The primary journals are **Physical Review B (PRB)**, the workhorse of the field with a 2024 impact factor of approximately 3.7, publishing detailed studies across all of condensed matter; and **Physical Review X (PRX)**, APS's selective open-access journal (impact factor ~11.6) that publishes only high-impact, broadly significant results. **Nature Physics** and **Physical Review Letters** serve as the high-impact outlets for breakthrough discoveries. **Physical Review Materials** is the dedicated venue for materials-focused work.

## The Hook: Material Properties and Characterization Rigor

The defining challenge of writing a condensed matter paper is proving that your material is what you say it is and that your measurements reflect intrinsic properties rather than artifacts. Reviewers have seen too many papers claiming exotic phenomena that turned out to be measurement artifacts, impurity effects, or sample-dependent features.

Start with structural characterization. For single crystals, you must provide X-ray diffraction (XRD) data showing phase purity, lattice parameters, and ideally a Rietveld refinement. For thin films, include XRD along with atomic force microscopy (AFM) showing surface morphology and film thickness. If you grew single crystals, describe the growth method (Bridgman, floating zone, chemical vapor transport) and provide Laue diffraction patterns confirming crystal orientation.

Chemical composition is equally critical. Energy-dispersive X-ray spectroscopy (EDX), inductively coupled plasma (ICP) analysis, or wavelength-dispersive spectroscopy (WDS) should be used to verify stoichiometry. For papers claiming novel compositions or doping effects, this data is non-negotiable. PRB reviewers routinely request additional compositional analysis during review.

Transport and thermodynamic measurements must be presented with appropriate context. If you report resistivity, specify the geometry of your contacts (four-probe, Hall bar), the excitation current, and the measurement frequency. If you report specific heat, show the raw C/T vs T^2 data so reviewers can assess the phonon background independently. For magnetic measurements, specify the demagnetization factor and confirm that your signal is not dominated by the sample holder.

The gold standard is to show that your key results are reproducible across multiple samples from different batches. A single crystal showing anomalous behavior could be a defect. Three crystals from different growths showing the same behavior is convincing.

## Step 1: The Literature Review (Don't Skip This)

Condensed matter is a field where seemingly new discoveries often turn out to have been observed decades ago under different names or in different material families. A thorough literature review protects you from this embarrassment.

The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of Condensed Matter papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to map recent work on your material family or phenomenon.
2. **Pass 2 — Read introductions and conclusions** of the 20-30 most relevant papers, tracking which groups are active and what techniques they use.
3. **Pass 3 — Deep read** the 5-10 papers closest to your work, paying close attention to their characterization standards.

Do not neglect older literature. Many condensed matter phenomena were first studied in the 1960s-1980s, and reviewers with long memories will expect you to cite foundational work. Use the APS journal archives and Google Scholar to trace citation histories backward.

## Structure and Standards

A standard condensed matter experimental paper follows this structure:

1. **Introduction** — Motivate the material system and phenomenon. State what is known and what remains unresolved.
2. **Experimental Methods** — Describe sample synthesis, structural characterization, and measurement techniques in full detail. This section is often the longest and most scrutinized.
3. **Results** — Present data in a logical sequence, typically starting with structural characterization, then moving to transport, thermodynamic, and spectroscopic measurements.
4. **Discussion** — Interpret results in the context of existing theory. Propose a physical model if appropriate, but clearly distinguish established physics from speculation.
5. **Conclusion** — Summarize findings and their implications.

Related work is typically covered in the Introduction, woven into the narrative rather than presented as a standalone section. For PRB, there is no strict page limit, but papers are typically 8-15 pages including figures. PRX papers tend to be longer (10-20 pages) and require a broader narrative arc justifying the work's significance beyond the immediate subfield.

All APS journals use the REVTeX 4.2 class. Figures should use consistent color schemes and clearly labeled axes with units. Present raw data where possible rather than processed or normalized curves — reviewers want to judge the data quality themselves.

## Common Pitfalls

### 1. Insufficient Sample Characterization

The most common reason for rejection at PRB is inadequate proof that the sample is what the authors claim. If you report a superconducting transition, show the full characterization: XRD confirming phase purity, resistivity showing zero resistance (not just a drop), and magnetic susceptibility confirming the Meissner effect with an appropriate volume fraction. Any single measurement in isolation is insufficient.

### 2. Conflating Correlation with Causation in Phase Diagrams

Condensed matter papers frequently present phase diagrams showing the evolution of properties with doping, pressure, or temperature. A common pitfall is drawing phase boundaries based on too few data points and then claiming that correlated features (e.g., a resistivity anomaly and a magnetic transition) are causally related without a theoretical framework. Be explicit about which boundaries are well-determined and which are interpolated.

### 3. Ignoring Measurement Artifacts

Contact resistance effects in transport, substrate contributions in thin-film magnetometry, and Schottky anomalies in specific heat are common artifacts that masquerade as intrinsic features. Reviewers experienced in your measurement technique will spot these immediately. Describe the controls you performed to rule out artifacts, and if you cannot rule them out, say so explicitly.

## References

- [Physical Review B — Author Information](https://journals.aps.org/prb/authors)
- [Physical Review X — Author & Submission Guidelines](https://journals.aps.org/prx/authors)
- [APS REVTeX 4.2 Template](https://journals.aps.org/revtex)
- [Physical Review Materials](https://journals.aps.org/prmaterials/)
- [Rietveld Refinement — International Union of Crystallography](https://www.iucr.org/)
`,
  },
  {
    slug: 'writing-pure-math-paper',
    title: 'How to Write a Research Paper in Pure Mathematics: The 2026 Guide',
    subtitle: 'Mastering logical flow and proof clarity for Annals of Mathematics, Inventiones, and JAMS',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-06-16',
    tags: ['pure-math', 'quant-sciences'],
    excerpt: 'A practical guide to writing pure mathematics papers in 2026, focusing on proof structure, logical flow, and what the top journals like Annals, Inventiones, and JAMS expect from your manuscript.',
    sourceUrl: '',
    group: 'quant-sciences',
    image: '/writing-pure-math-paper.png',
    content: `# How to Write a Research Paper in Pure Mathematics: The 2026 Guide

## Introduction

Writing a pure mathematics paper is fundamentally different from writing in any empirical science. There are no experiments, no datasets, no figures (usually), and no statistical tests. The entire paper is an argument — a chain of logical deductions leading from established facts to new truths. The quality of a mathematics paper is judged almost entirely on the correctness, depth, and clarity of its proofs.

This makes mathematical writing simultaneously the most constrained and most creative form of scientific writing. You have complete freedom in how you structure your argument, but every step must be logically airtight. A single gap in a proof — even a small one — can invalidate the entire paper.

The most prestigious venues are **Annals of Mathematics**, published by Princeton University and the Institute for Advanced Study, which accepts roughly 30-40 papers per year and is widely considered the top journal in all of mathematics; **Inventiones Mathematicae**, published by Springer, known for papers that introduce genuinely new ideas or techniques; and **Journal of the American Mathematical Society (JAMS)**, which publishes across all areas of pure and applied mathematics at the highest level. Below these sit excellent journals like **Duke Mathematical Journal**, **Compositio Mathematica**, and the various journals of the London Mathematical Society.

## The Hook: The Flow of Logic — Proof Structure and Clarity

The defining challenge of writing a mathematics paper is organizing your proofs so that a reader can follow the logical thread without getting lost. This sounds simple. It is not. Most rejected mathematics papers are not rejected because the results are wrong — they are rejected because the exposition is poor.

The key principle is that a proof should read forward. The reader should never encounter a step that requires them to jump ahead to understand why it is relevant. Every definition should be motivated before it is stated. Every lemma should appear just before it is needed. Every notational choice should reduce cognitive load rather than adding to it.

Begin by identifying the logical dependencies in your argument. Draw a dependency graph: which lemmas depend on which prior results? Which definitions are needed for which theorems? This graph determines the optimal ordering of your material. If Lemma 3 depends on Lemma 1 but not Lemma 2, consider whether Lemma 2 can be deferred or moved to a later section.

Break long proofs into digestible steps. A 10-page proof without intermediate results is nearly impossible to referee. Instead, extract key steps as standalone lemmas or propositions with their own proofs. This modular structure allows the reader to verify each step independently and gives the referee clear waypoints.

Use signposting extensively. Before a complex proof, give a one-paragraph overview explaining the strategy: "We proceed by contradiction. First, we construct a sequence satisfying property P (Claim 1). Then we show this sequence converges (Claim 2). Finally, we demonstrate that the limit violates our standing assumption (Claim 3)." This roadmap is invaluable for both referees and future readers.

Finally, distinguish between routine verifications and genuinely novel steps. If a step follows by standard arguments, say so and give a reference. If a step requires a new idea, slow down and explain it carefully. The reader's attention is a finite resource — spend it where it matters most.

## Step 1: The Literature Review (Don't Skip This)

Mathematics builds on itself more directly than any other discipline. A theorem proved in 1960 is just as valid and relevant today as when it was published. This means your literature review must cover a much wider time horizon than in experimental fields.

The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of Pure Mathematics papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to identify recent activity in your area and which groups are working on related problems.
2. **Pass 2 — Read introductions and main theorem statements** of the 20-30 most relevant papers to understand what tools and techniques are currently in play.
3. **Pass 3 — Deep read** the 5-10 papers closest to your contribution, studying their proof techniques in detail.

Supplement this with MathSciNet and zbMATH for comprehensive coverage of published work, especially older results. If you prove a result and later discover it was known, the embarrassment is entirely avoidable with a thorough search.

## Structure and Standards

A pure mathematics paper follows a distinctive structure:

1. **Introduction** — State your main results as precisely as possible (as numbered theorems). Provide context and motivation. Discuss related work. Give a brief overview of the proof strategy. In mathematics, the Introduction often runs 3-5 pages and is the most carefully written section.
2. **Preliminaries** — Establish notation and recall prior results that will be used throughout. Cite precisely: "Theorem 3.2 of [12]" rather than "a result of Smith."
3. **Main Body** — Organized into sections by logical progression. Each section should build toward a major result. Definitions, lemmas, propositions, and theorems should be numbered consecutively (not by type) to preserve logical ordering.
4. **Proof of Main Theorem** — Often the culminating section, assembling the components built in earlier sections.
5. **Further Remarks / Open Questions** — Optional but valued. State what you could not prove and what you conjecture.

Mathematics papers are typeset in LaTeX using the AMS document classes (amsart, amsbook). Use the amsthm package for theorem environments. Most journals accept submissions in their own class files: Annals provides its own template, JAMS uses the standard AMS class, and Inventiones follows Springer's svjour3 class.

There is no Related Work section in mathematics. Prior work is discussed in the Introduction and cited where results are used. There are typically no page limits at top journals — clarity takes precedence over brevity.

## Common Pitfalls

### 1. Gaps in Proofs

The single most damaging flaw in a mathematics paper is a gap — a step in a proof that does not logically follow from what precedes it. This is different from a calculation error; a gap means the author either skipped a step they thought was obvious (but was not) or made an implicit assumption without stating it. Before submission, verify every implication in every proof. Ask a colleague to read the most technical proofs. If you find yourself writing "it is easy to see" or "a straightforward calculation shows," stop and verify that it actually is.

### 2. Overloaded Notation

Using the same symbol for different objects in different sections, or introducing notation that is never used again, creates unnecessary confusion. Establish notation in the Preliminaries and use it consistently. If you need local notation for a specific proof, introduce it at the start of the proof and state that it applies only within that proof. Index of notation can be helpful for long papers.

### 3. Insufficient Motivation in the Introduction

Many mathematics papers open with the main theorem statement and immediately launch into technical material. This alienates readers outside your narrow subfield and makes the referee's job harder. Spend at least one paragraph explaining *why* the result matters: Does it resolve a conjecture? Does it provide a new technique? Does it connect two previously unrelated areas? A referee who understands the significance of your work will write a more enthusiastic report.

## References

- [Annals of Mathematics — Submission Information](https://annals.math.princeton.edu/)
- [Journal of the American Mathematical Society (JAMS)](https://www.ams.org/jams/)
- [Inventiones Mathematicae — Springer](https://www.springer.com/journal/222)
- [MathSciNet — Mathematical Reviews](https://mathscinet.ams.org/)
- [zbMATH Open](https://zbmath.org/)
`,
  },
  {
    slug: 'writing-applied-math-paper',
    title: 'How to Write a Research Paper in Applied Mathematics: The 2026 Guide',
    subtitle: 'Bridging theory and practice for SIAM Journal on Applied Mathematics and related venues',
    author: 'PaperSwipe',
    readTime: '8 min read',
    publishedAt: '2025-06-30',
    tags: ['applied-math', 'quant-sciences'],
    excerpt: 'A practical guide to writing applied mathematics papers in 2026, focusing on connecting rigorous theory with real-world applications and what SIAM journals expect from your manuscript.',
    sourceUrl: '',
    group: 'quant-sciences',
    image: '/writing-applied-math-paper.png',
    content: `# How to Write a Research Paper in Applied Mathematics: The 2026 Guide

## Introduction

Applied mathematics occupies a unique position in the scientific landscape. You must satisfy two audiences simultaneously: mathematicians who expect rigorous proofs and precise statements, and domain scientists or engineers who want to know whether your method actually works on real problems. Failing to satisfy either audience will sink your paper.

This dual requirement shapes everything about how you write. Your theorems must be stated precisely with clear assumptions. Your numerical experiments must demonstrate practical performance. And the connection between the two — why the theory predicts and explains the computational results — must be made explicit. A paper with beautiful theory but no computational validation feels incomplete. A paper with impressive numerics but no theoretical foundation feels ad hoc.

The primary venue for this work is the **SIAM (Society for Industrial and Applied Mathematics)** journal family. **SIAM Journal on Applied Mathematics (SIAP)** publishes work connecting mathematical analysis to specific applications. **SIAM Journal on Numerical Analysis (SINUM)** focuses on the analysis of numerical methods. **SIAM Journal on Scientific Computing (SISC)** emphasizes computational methods and their implementation. **SIAM Review** publishes survey and expository articles and carries the highest impact factor in the family (approximately 10.8 in 2024). Beyond SIAM, **Mathematics of Computation**, published by the AMS, and **Journal of Computational Physics (JCP)** are major venues. For optimization, **Mathematical Programming** and **SIAM Journal on Optimization** are the standard targets.

## The Hook: Real-World Application Must Drive the Theory

The defining challenge of applied mathematics writing is ensuring that the application is not an afterthought. Too many papers develop a method in the abstract and then tack on a "Numerical Examples" section at the end using toy problems. This structure fundamentally misrepresents how applied mathematics should work.

The strongest applied math papers start with a real problem. The Introduction should describe a concrete scientific or engineering challenge — fluid instabilities in jet engines, uncertainty quantification in climate models, optimization of drug dosing schedules — and explain why existing methods are inadequate. This is not window dressing. The application should genuinely motivate the mathematical development.

Your theoretical contributions should then address the specific difficulties that the application presents. If you are developing a new finite element method, explain what features of the PDE (singularities, moving boundaries, high dimensionality) make existing methods fail and how your approach addresses these features. If you are proving convergence of an iterative algorithm, the convergence rate should be relevant to practical problem sizes, not just asymptotically.

The computational section must go beyond toy problems. If your method is designed for fluid dynamics, test it on benchmark problems from the computational fluid dynamics community (lid-driven cavity, flow past a cylinder) with published reference solutions. Compare against established methods (finite differences, spectral methods, existing finite element codes) on the same problems. Report wall-clock times, not just operation counts. Use problem sizes that are representative of actual applications, not small grids chosen to make your method look fast.

Finally, close the loop. In your Discussion section, explain how the computational results confirm (or complicate) the theoretical predictions. If your convergence theorem predicts O(h^2) convergence, show the convergence plot. If the observed rate differs from the theoretical prediction, explain why (preasymptotic regime, insufficient regularity, etc.).

## Step 1: The Literature Review (Don't Skip This)

Applied mathematics draws from both the mathematics and the application domain literatures. You must be current in both. Missing a key paper from the domain science is as damaging as missing a key paper from the mathematics.

The days of manually checking arXiv are over. Use **[PaperSwipe.co](https://paperswipe.co)** to triage the last 5 years of Applied Mathematics papers in minutes using the "3-Pass Method":

1. **Pass 1 — Skim titles and abstracts** to identify recent methods and which application domains are driving new theory.
2. **Pass 2 — Read introductions and numerical results** of the 20-30 most relevant papers to understand the state of the art in both theory and computation.
3. **Pass 3 — Deep read** the 5-10 papers closest to your work, examining their theoretical assumptions and benchmark choices.

Supplement with MathSciNet for mathematical results and domain-specific databases (Web of Science, Scopus) for application literature. SIAM reviewers expect you to be conversant in both worlds.

## Structure and Standards

A strong applied mathematics paper follows this structure:

1. **Introduction** — Describe the application problem. Explain why it is mathematically challenging. State your contributions clearly: "We prove that... We develop an algorithm that... We demonstrate on..."
2. **Mathematical Formulation** — State the problem precisely. Define the function spaces, norms, and assumptions. This section bridges the application and the mathematics.
3. **Main Results** — State and prove your theorems. For convergence results, state the convergence rate explicitly. For existence/uniqueness results, state the regularity requirements on the data.
4. **Numerical Method** — Describe the algorithm in sufficient detail for implementation. Include pseudocode. Specify the computational complexity.
5. **Numerical Experiments** — Test on benchmark problems with known solutions (for verification) and on application-relevant problems (for validation). Include convergence tables, timing comparisons, and visualizations. Compare with existing methods.
6. **Conclusion** — Summarize the theoretical and computational contributions. Discuss limitations and future directions.

Related work is typically covered in the Introduction, though SINUM and SISC papers sometimes include a brief standalone section when the methodological landscape is complex.

SIAM journals use their own LaTeX class (siamart). Papers typically run 20-30 pages. SIAM journals have no strict page limits but expect concise writing. Mathematics of Computation uses AMS classes and has a similar format.

## Common Pitfalls

### 1. Theory-Computation Disconnect

The most common weakness in applied math papers is a gap between what the theory proves and what the computations demonstrate. If your theorem assumes smooth data but your computational examples use discontinuous data, the reader is left wondering whether the theory is relevant. Design your experiments to explicitly test the conditions of your theorems: run cases that satisfy the assumptions and cases that violate them, and show how the method behaves in both regimes.

### 2. Toy Problems Masquerading as Validation

Using a 10x10 grid to demonstrate a method designed for large-scale computation is not validation. SIAM reviewers expect problem sizes that are representative of real applications. If your method targets PDEs in three dimensions, show results on 3D meshes with at least thousands of elements. Include timing data and memory usage. If your method cannot scale to realistic sizes, acknowledge this as a limitation rather than hiding it behind small examples.

### 3. Missing Reproducibility Information

Applied math papers increasingly require reproducibility. SISC has an explicit reproducibility policy and offers a "Reproducibility Badge" for papers that provide code and data sufficient to reproduce all computational results. Even at journals without formal policies, reviewers expect enough detail to reimplement your method: discretization parameters, solver tolerances, stopping criteria, hardware specifications, and software versions. Providing a public code repository (GitHub, Zenodo) is strongly encouraged and increasingly expected.

## References

- [SIAM Journal on Applied Mathematics](https://www.siam.org/publications/journals/siam-journal-on-applied-mathematics-siap)
- [SIAM Journal on Numerical Analysis](https://www.siam.org/publications/journals/siam-journal-on-numerical-analysis-sinum)
- [SIAM Journal on Scientific Computing — Reproducibility Policy](https://www.siam.org/publications/journals/siam-journal-on-scientific-computing-sisc)
- [Mathematics of Computation — AMS](https://www.ams.org/mcom/)
- [Mathematical Programming — Springer](https://www.springer.com/journal/10107)
`,
  },
];
