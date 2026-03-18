// Venue name shortening dictionary for academic conferences and journals.
// Used to display concise venue names in the popup UI.
// Citation exports (BibTeX, RIS, Zotero) should NOT use this — they need full names.

// Tier 1: Exact match for journals/sources with stable OpenAlex display_name
const EXACT = new Map([
  // ── CS Journals ──
  ['IEEE Transactions on Pattern Analysis and Machine Intelligence', 'IEEE TPAMI'],
  ['IEEE Transactions on Image Processing', 'IEEE TIP'],
  ['IEEE Transactions on Knowledge and Data Engineering', 'IEEE TKDE'],
  ['IEEE Transactions on Neural Networks and Learning Systems', 'IEEE TNNLS'],
  ['IEEE Transactions on Multimedia', 'IEEE TMM'],
  ['IEEE Transactions on Circuits and Systems for Video Technology', 'IEEE TCSVT'],
  ['IEEE Transactions on Signal Processing', 'IEEE TSP'],
  ['IEEE Signal Processing Letters', 'IEEE SPL'],
  ['IEEE Transactions on Computers', 'IEEE TC'],
  ['IEEE Transactions on Computer-Aided Design of Integrated Circuits and Systems', 'IEEE TCAD'],
  ['IEEE Transactions on Dependable and Secure Computing', 'IEEE TDSC'],
  ['IEEE Transactions on Information Forensics and Security', 'IEEE TIFS'],
  ['IEEE Transactions on Mobile Computing', 'IEEE TMC'],
  ['IEEE Transactions on Networking', 'IEEE TON'],
  ['IEEE Journal on Selected Areas in Communications', 'IEEE JSAC'],
  ['IEEE Transactions on Communications', 'IEEE TCOM'],
  ['IEEE Transactions on Wireless Communications', 'IEEE TWC'],
  ['IEEE Transactions on Software Engineering', 'IEEE TSE'],
  ['IEEE Transactions on Parallel and Distributed Systems', 'IEEE TPDS'],
  ['IEEE Transactions on Visualization and Computer Graphics', 'IEEE TVCG'],
  ['IEEE Transactions on Robotics', 'IEEE TRO'],
  ['IEEE Transactions on Automatic Control', 'IEEE TAC'],
  ['IEEE Transactions on Industrial Electronics', 'IEEE TIE'],
  ['IEEE Transactions on Power Systems', 'IEEE TPWRS'],
  ['IEEE Transactions on Geoscience and Remote Sensing', 'IEEE TGRS'],
  ['IEEE Transactions on Medical Imaging', 'IEEE TMI'],
  ['IEEE Communications Magazine', 'IEEE Comm. Mag.'],
  ['IEEE Spectrum', 'IEEE Spectrum'],
  ['Proceedings of the IEEE', 'Proc. IEEE'],
  ['IEEE Access', 'IEEE Access'],
  ['ACM Transactions on Graphics', 'ACM TOG'],
  ['ACM Transactions on Computer Systems', 'ACM TOCS'],
  ['ACM Transactions on Software Engineering and Methodology', 'ACM TOSEM'],
  ['ACM Transactions on Programming Languages and Systems', 'ACM TOPLAS'],
  ['ACM Transactions on Database Systems', 'ACM TODS'],
  ['ACM Transactions on Information Systems', 'ACM TOIS'],
  ['ACM Transactions on Computer-Human Interaction', 'ACM TOCHI'],
  ['ACM Transactions on Intelligent Systems and Technology', 'ACM TIST'],
  ['ACM Computing Surveys', 'ACM Comp. Surv.'],
  ['Communications of the ACM', 'CACM'],
  ['Journal of the ACM', 'JACM'],
  ['Journal of Machine Learning Research', 'JMLR'],
  ['Transactions of the Association for Computational Linguistics', 'TACL'],
  ['Computational Linguistics', 'Comp. Ling.'],
  ['International Journal of Computer Vision', 'IJCV'],
  ['Computer Vision and Image Understanding', 'CVIU'],
  ['Pattern Recognition', 'Pattern Recog.'],
  ['Pattern Recognition Letters', 'PRL'],
  ['Artificial Intelligence', 'Artif. Intell.'],
  ['Journal of Artificial Intelligence Research', 'JAIR'],
  ['Machine Learning', 'Mach. Learn.'],
  ['Neural Computation', 'Neural Comp.'],
  ['Neural Networks', 'Neural Networks'],
  ['The VLDB Journal', 'VLDB J.'],
  ['Information Systems', 'Inf. Syst.'],
  ['Data Mining and Knowledge Discovery', 'DMKD'],
  ['Knowledge and Information Systems', 'KAIS'],
  ['Information Processing & Management', 'IPM'],
  ['Journal of Information Technology', 'JIT'],
  ['Software: Practice and Experience', 'SPE'],
  ['Empirical Software Engineering', 'ESE'],
  ['Automated Software Engineering', 'ASE J.'],

  // ── Life Sciences & Medicine ──
  ['Proceedings of the National Academy of Sciences', 'PNAS'],
  ['Proceedings of the National Academy of Sciences of the United States of America', 'PNAS'],
  ['The New England Journal of Medicine', 'NEJM'],
  ['New England Journal of Medicine', 'NEJM'],
  ['The Lancet', 'The Lancet'],
  ['Journal of the American Medical Association', 'JAMA'],
  ['The BMJ', 'BMJ'],
  ['BMJ', 'BMJ'],
  ['Nature Medicine', 'Nat. Med.'],
  ['Nature Biotechnology', 'Nat. Biotechnol.'],
  ['Nature Genetics', 'Nat. Genet.'],
  ['Nature Methods', 'Nat. Methods'],
  ['Nature Neuroscience', 'Nat. Neurosci.'],
  ['Nature Cell Biology', 'Nat. Cell Biol.'],
  ['Nature Chemical Biology', 'Nat. Chem. Biol.'],
  ['Nature Structural & Molecular Biology', 'Nat. Struct. Mol. Biol.'],
  ['Nature Reviews Genetics', 'Nat. Rev. Genet.'],
  ['Nature Reviews Molecular Cell Biology', 'Nat. Rev. Mol. Cell Biol.'],
  ['Nature Reviews Neuroscience', 'Nat. Rev. Neurosci.'],
  ['Nature Reviews Drug Discovery', 'Nat. Rev. Drug Discov.'],
  ['Nature Reviews Cancer', 'Nat. Rev. Cancer'],
  ['Nature Reviews Immunology', 'Nat. Rev. Immunol.'],
  ['Nature Communications', 'Nat. Commun.'],
  ['Nature Catalysis', 'Nat. Catal.'],
  ['Nature Energy', 'Nat. Energy'],
  ['Nature Materials', 'Nat. Mater.'],
  ['Nature Nanotechnology', 'Nat. Nanotechnol.'],
  ['Nature Photonics', 'Nat. Photon.'],
  ['Nature Physics', 'Nat. Phys.'],
  ['Nature Chemistry', 'Nat. Chem.'],
  ['Nature Climate Change', 'Nat. Clim. Change'],
  ['Nature Ecology & Evolution', 'Nat. Ecol. Evol.'],
  ['Nature Human Behaviour', 'Nat. Hum. Behav.'],
  ['Nature Machine Intelligence', 'Nat. Mach. Intell.'],
  ['Nature Computational Science', 'Nat. Comput. Sci.'],
  ['Nature Biomedical Engineering', 'Nat. Biomed. Eng.'],
  ['Science Advances', 'Sci. Adv.'],
  ['Science Translational Medicine', 'Sci. Transl. Med.'],
  ['Science Robotics', 'Sci. Robot.'],
  ['Science Immunology', 'Sci. Immunol.'],
  ['Scientific Reports', 'Sci. Rep.'],
  ['PLoS ONE', 'PLoS ONE'],
  ['PLOS ONE', 'PLoS ONE'],
  ['PLoS Biology', 'PLoS Biol.'],
  ['PLoS Medicine', 'PLoS Med.'],
  ['PLoS Computational Biology', 'PLoS Comput. Biol.'],
  ['PLoS Genetics', 'PLoS Genet.'],
  ['Molecular Cell', 'Mol. Cell'],
  ['Developmental Cell', 'Dev. Cell'],
  ['Cell Reports', 'Cell Rep.'],
  ['Cell Systems', 'Cell Syst.'],
  ['Cell Stem Cell', 'Cell Stem Cell'],
  ['Cell Metabolism', 'Cell Metab.'],
  ['Current Biology', 'Curr. Biol.'],
  ['Current Opinion in Structural Biology', 'Curr. Opin. Struct. Biol.'],
  ['Genome Research', 'Genome Res.'],
  ['Genome Biology', 'Genome Biol.'],
  ['Nucleic Acids Research', 'NAR'],
  ['Bioinformatics', 'Bioinformatics'],
  ['Molecular Biology and Evolution', 'Mol. Biol. Evol.'],
  ['Systematic Biology', 'Syst. Biol.'],
  ['Ecology Letters', 'Ecol. Lett.'],
  ['Global Change Biology', 'Glob. Change Biol.'],
  ['The ISME Journal', 'ISME J.'],
  ['Microbiome', 'Microbiome'],
  ['Annual Review of Biochemistry', 'Annu. Rev. Biochem.'],
  ['Annual Review of Cell and Developmental Biology', 'Annu. Rev. Cell Dev. Biol.'],
  ['Annual Review of Genetics', 'Annu. Rev. Genet.'],
  ['Annual Review of Immunology', 'Annu. Rev. Immunol.'],
  ['Annual Review of Neuroscience', 'Annu. Rev. Neurosci.'],
  ['Trends in Neurosciences', 'Trends Neurosci.'],
  ['Trends in Cell Biology', 'Trends Cell Biol.'],
  ['Trends in Ecology & Evolution', 'Trends Ecol. Evol.'],
  ['Trends in Genetics', 'Trends Genet.'],

  // ── Physics ──
  ['Physical Review Letters', 'PRL'],
  ['Physical Review A', 'PRA'],
  ['Physical Review B', 'PRB'],
  ['Physical Review C', 'PRC'],
  ['Physical Review D', 'PRD'],
  ['Physical Review E', 'PRE'],
  ['Physical Review X', 'PRX'],
  ['Physical Review Applied', 'PR Applied'],
  ['Physical Review Research', 'PR Research'],
  ['Reviews of Modern Physics', 'Rev. Mod. Phys.'],
  ['The Astrophysical Journal', 'ApJ'],
  ['Astrophysical Journal', 'ApJ'],
  ['The Astrophysical Journal Letters', 'ApJL'],
  ['The Astrophysical Journal Supplement Series', 'ApJS'],
  ['Monthly Notices of the Royal Astronomical Society', 'MNRAS'],
  ['Astronomy & Astrophysics', 'A&A'],
  ['Astronomy and Astrophysics', 'A&A'],
  ['Journal of High Energy Physics', 'JHEP'],
  ['Journal of Cosmology and Astroparticle Physics', 'JCAP'],
  ['Classical and Quantum Gravity', 'CQG'],
  ['Nuclear Physics B', 'Nucl. Phys. B'],
  ['Physics Letters B', 'Phys. Lett. B'],
  ['Journal of Physics A: Mathematical and Theoretical', 'J. Phys. A'],
  ['The European Physical Journal C', 'EPJC'],
  ['Living Reviews in Relativity', 'Living Rev. Relativ.'],
  ['Reports on Progress in Physics', 'Rep. Prog. Phys.'],

  // ── Mathematics ──
  ['Annals of Mathematics', 'Ann. Math.'],
  ['Inventiones Mathematicae', 'Invent. Math.'],
  ['Inventiones mathematicae', 'Invent. Math.'],
  ['Acta Mathematica', 'Acta Math.'],
  ['Journal of the American Mathematical Society', 'JAMS'],
  ['Communications in Mathematical Physics', 'Comm. Math. Phys.'],
  ['Duke Mathematical Journal', 'Duke Math. J.'],
  ['Advances in Mathematics', 'Adv. Math.'],
  ['Journal of the European Mathematical Society', 'JEMS'],
  ['Mathematische Annalen', 'Math. Ann.'],
  ['Journal für die reine und angewandte Mathematik', "Crelle's J."],
  ['Transactions of the American Mathematical Society', 'Trans. AMS'],
  ['Proceedings of the American Mathematical Society', 'Proc. AMS'],
  ['SIAM Journal on Computing', 'SICOMP'],
  ['SIAM Journal on Optimization', 'SIAM J. Optim.'],
  ['SIAM Review', 'SIAM Rev.'],

  // ── Chemistry ──
  ['Journal of the American Chemical Society', 'JACS'],
  ['Angewandte Chemie International Edition', 'Angew. Chem.'],
  ['Chemical Reviews', 'Chem. Rev.'],
  ['Chemical Society Reviews', 'Chem. Soc. Rev.'],
  ['Journal of Physical Chemistry Letters', 'J. Phys. Chem. Lett.'],
  ['ACS Nano', 'ACS Nano'],
  ['Nano Letters', 'Nano Lett.'],
  ['Chemistry of Materials', 'Chem. Mater.'],

  // ── Engineering ──
  ['Journal of Fluid Mechanics', 'J. Fluid Mech.'],
  ['Journal of the Mechanics and Physics of Solids', 'JMPS'],
  ['International Journal of Solids and Structures', 'IJSS'],
  ['Computer Methods in Applied Mechanics and Engineering', 'CMAME'],

  // ── Social Sciences ──
  ['American Economic Review', 'AER'],
  ['Quarterly Journal of Economics', 'QJE'],
  ['Econometrica', 'Econometrica'],
  ['Journal of Political Economy', 'JPE'],
  ['Review of Economic Studies', 'Rev. Econ. Stud.'],
  ['American Political Science Review', 'APSR'],
  ['American Sociological Review', 'ASR'],
  ['Psychological Review', 'Psych. Rev.'],
  ['Psychological Bulletin', 'Psych. Bull.'],

  // ── Multidisciplinary ──
  ['eLife', 'eLife'],
  ['Frontiers in Neuroscience', 'Front. Neurosci.'],
  ['Frontiers in Psychology', 'Front. Psychol.'],
  ['Frontiers in Immunology', 'Front. Immunol.'],
  ['Royal Society Open Science', 'R. Soc. Open Sci.'],
  ['Proceedings of the Royal Society B', 'Proc. R. Soc. B'],
  ['Philosophical Transactions of the Royal Society A', 'Phil. Trans. R. Soc. A'],
  ['Philosophical Transactions of the Royal Society B', 'Phil. Trans. R. Soc. B'],

  // ── Preprint Servers ──
  ['arXiv (Cornell University)', 'arXiv'],
  ['bioRxiv (Cold Spring Harbor Laboratory)', 'bioRxiv'],
  ['medRxiv (Cold Spring Harbor Laboratory)', 'medRxiv'],
  ['SSRN Electronic Journal', 'SSRN'],
  ['Research Square (Research Square)', 'Research Square'],
]);

// Tier 2: Substring rules for conferences (names vary by year/edition).
// Order matters — first match wins. More specific substrings should come before general ones.
const SUBSTRING_RULES = [
  // ── Vision & Graphics ──
  ['Computer Vision and Pattern Recognition', 'CVPR'],
  ['International Conference on Computer Vision', 'ICCV'],
  ['European Conference on Computer Vision', 'ECCV'],
  ['Winter Conference on Applications of Computer Vision', 'WACV'],
  ['British Machine Vision Conference', 'BMVC'],
  ['Asian Conference on Computer Vision', 'ACCV'],
  ['International Conference on 3D Vision', '3DV'],
  ['SIGGRAPH Asia', 'SIGGRAPH Asia'],
  ['SIGGRAPH', 'SIGGRAPH'],
  ['Eurographics', 'Eurographics'],
  ['Pacific Graphics', 'PG'],

  // ── Machine Learning & AI ──
  ['Neural Information Processing Systems', 'NeurIPS'],
  ['International Conference on Machine Learning', 'ICML'],
  ['International Conference on Learning Representations', 'ICLR'],
  ['AAAI Conference on Artificial Intelligence', 'AAAI'],
  ['International Joint Conference on Artificial Intelligence', 'IJCAI'],
  ['International Conference on Artificial Intelligence and Statistics', 'AISTATS'],
  ['Conference on Uncertainty in Artificial Intelligence', 'UAI'],
  ['Conference on Learning Theory', 'COLT'],
  ['Algorithmic Learning Theory', 'ALT'],
  ['International Conference on Autonomous Agents and Multiagent Systems', 'AAMAS'],
  ['European Conference on Artificial Intelligence', 'ECAI'],
  ['Conference on Automated Knowledge Base Construction', 'AKBC'],
  ['Conference on Robot Learning', 'CoRL'],

  // ── NLP ──
  ['Association for Computational Linguistics', 'ACL'],
  ['Empirical Methods in Natural Language Processing', 'EMNLP'],
  ['North American Chapter of the Association for Computational Linguistics', 'NAACL'],
  ['International Conference on Computational Linguistics', 'COLING'],
  ['European Chapter of the Association for Computational Linguistics', 'EACL'],
  ['Asia-Pacific Chapter of the Association for Computational Linguistics', 'AACL'],
  ['Conference on Computational Natural Language Learning', 'CoNLL'],
  ['Semantic Evaluation', 'SemEval'],

  // ── IR & Data Mining ──
  ['Research and Development in Information Retrieval', 'SIGIR'],
  ['Knowledge Discovery and Data Mining', 'KDD'],
  ['Web Search and Data Mining', 'WSDM'],
  ['Information and Knowledge Management', 'CIKM'],
  ['Conference on Recommender Systems', 'RecSys'],
  ['International Conference on Data Mining', 'ICDM'],
  ['Web Conference', 'WWW'],
  ['World Wide Web Conference', 'WWW'],
  ['International World Wide Web Conference', 'WWW'],
  ['Pacific-Asia Conference on Knowledge Discovery and Data Mining', 'PAKDD'],
  ['European Conference on Machine Learning', 'ECML-PKDD'],

  // ── Databases ──
  ['International Conference on Management of Data', 'SIGMOD'],
  ['Very Large Data Bases', 'VLDB'],
  ['International Conference on Data Engineering', 'ICDE'],
  ['Symposium on Principles of Database Systems', 'PODS'],
  ['International Conference on Extending Database Technology', 'EDBT'],

  // ── Systems ──
  ['Operating Systems Design and Implementation', 'OSDI'],
  ['Symposium on Operating Systems Principles', 'SOSP'],
  ['Networked Systems Design and Implementation', 'NSDI'],
  ['USENIX Annual Technical Conference', 'USENIX ATC'],
  ['European Conference on Computer Systems', 'EuroSys'],
  ['Conference on File and Storage Technologies', 'FAST'],
  ['Hot Topics in Operating Systems', 'HotOS'],
  ['Middleware Conference', 'Middleware'],
  ['Symposium on Cloud Computing', 'SoCC'],

  // ── Architecture ──
  ['Architectural Support for Programming Languages and Operating Systems', 'ASPLOS'],
  ['International Symposium on Computer Architecture', 'ISCA'],
  ['International Symposium on Microarchitecture', 'MICRO'],
  ['International Symposium on High-Performance Computer Architecture', 'HPCA'],
  ['High Performance Computing, Networking, Storage and Analysis', 'SC'],
  ['International Conference on Supercomputing', 'ICS'],

  // ── Programming Languages & SE ──
  ['Programming Language Design and Implementation', 'PLDI'],
  ['Principles of Programming Languages', 'POPL'],
  ['Object-Oriented Programming, Systems, Languages, and Applications', 'OOPSLA'],
  ['International Conference on Functional Programming', 'ICFP'],
  ['International Conference on Software Engineering', 'ICSE'],
  ['Foundations of Software Engineering', 'FSE'],
  ['Automated Software Engineering', 'ASE'],
  ['International Symposium on Software Testing and Analysis', 'ISSTA'],
  ['Programming Language Semantics', 'ESOP'],
  ['Computer Aided Verification', 'CAV'],

  // ── HCI ──
  ['Human Factors in Computing Systems', 'CHI'],
  ['User Interface Software and Technology', 'UIST'],
  ['Computer Supported Cooperative Work', 'CSCW'],
  ['Ubiquitous Computing', 'UbiComp'],
  ['Interactive, Mobile, Wearable and Ubiquitous Technologies', 'IMWUT'],
  ['Designing Interactive Systems', 'DIS'],
  ['International Conference on Tangible, Embedded, and Embodied Interaction', 'TEI'],
  ['Intelligent User Interfaces', 'IUI'],

  // ── Security & Crypto ──
  ['Computer and Communications Security', 'CCS'],
  ['IEEE Symposium on Security and Privacy', 'IEEE S&P'],
  ['Symposium on Security and Privacy', 'IEEE S&P'],
  ['USENIX Security Symposium', 'USENIX Security'],
  ['Network and Distributed System Security', 'NDSS'],
  ['International Cryptology Conference', 'CRYPTO'],
  ['Theory and Applications of Cryptographic Techniques', 'EUROCRYPT'],
  ['International Conference on the Theory and Application of Cryptology', 'ASIACRYPT'],
  ['Conference on Security and Cryptography', 'SECRYPT'],
  ['Annual Computer Security Applications Conference', 'ACSAC'],
  ['International Symposium on Research in Attacks, Intrusions and Defenses', 'RAID'],

  // ── Networks ──
  ['SIGCOMM', 'SIGCOMM'],
  ['IEEE International Conference on Computer Communications', 'INFOCOM'],
  ['International Conference on Mobile Computing and Networking', 'MobiCom'],
  ['International Conference on Mobile Systems', 'MobiSys'],
  ['Conference on Embedded Networked Sensor Systems', 'SenSys'],
  ['Internet Measurement Conference', 'IMC'],
  ['International Conference on Emerging Networking Experiments and Technologies', 'CoNEXT'],
  ['Passive and Active Measurement', 'PAM'],

  // ── Robotics ──
  ['International Conference on Robotics and Automation', 'ICRA'],
  ['International Conference on Intelligent Robots and Systems', 'IROS'],
  ['Robotics: Science and Systems', 'RSS'],
  ['International Symposium on Experimental Robotics', 'ISER'],
  ['International Symposium on Robotics Research', 'ISRR'],

  // ── Speech & Audio ──
  ['INTERSPEECH', 'INTERSPEECH'],
  ['International Conference on Acoustics, Speech and Signal Processing', 'ICASSP'],
  ['Automatic Speech Recognition and Understanding', 'ASRU'],
  ['Spoken Language Technology', 'SLT'],

  // ── Theory ──
  ['Symposium on Theory of Computing', 'STOC'],
  ['Symposium on Foundations of Computer Science', 'FOCS'],
  ['Symposium on Discrete Algorithms', 'SODA'],
  ['International Colloquium on Automata, Languages, and Programming', 'ICALP'],
  ['Innovations in Theoretical Computer Science', 'ITCS'],
  ['Computational Complexity Conference', 'CCC'],
  ['Symposium on Computational Geometry', 'SoCG'],
  ['Random Structures & Algorithms', 'RANDOM'],
  ['Approximation Algorithms for Combinatorial Optimization Problems', 'APPROX'],

  // ── Medical Imaging ──
  ['Medical Image Computing and Computer.Assisted Intervention', 'MICCAI'],
  ['Information Processing in Medical Imaging', 'IPMI'],
  ['Medical Imaging with Deep Learning', 'MIDL'],
  ['International Symposium on Biomedical Imaging', 'ISBI'],

  // ── EDA & Hardware ──
  ['Design Automation Conference', 'DAC'],
  ['Design, Automation and Test in Europe', 'DATE'],
  ['International Conference on Computer-Aided Design', 'ICCAD'],
  ['Field-Programmable Gate Arrays', 'FPGA'],

  // ── Signal Processing & Communications ──
  ['International Symposium on Information Theory', 'ISIT'],
  ['International Conference on Communications', 'ICC'],
  ['Global Communications Conference', 'GLOBECOM'],
  ['Asilomar Conference on Signals, Systems, and Computers', 'Asilomar'],
  ['European Signal Processing Conference', 'EUSIPCO'],

  // ── Multimedia ──
  ['ACM International Conference on Multimedia', 'ACM MM'],
  ['International Conference on Multimedia and Expo', 'ICME'],
  ['International Conference on Multimedia Retrieval', 'ICMR'],

  // ── Other CS ──
  ['International Conference on Distributed Computing Systems', 'ICDCS'],
  ['International Symposium on Distributed Computing', 'DISC'],
  ['International Conference on Parallel Processing', 'ICPP'],
  ['International Conference on Web Services', 'ICWS'],
  ['International Conference on Service-Oriented Computing', 'ICSOC'],
  ['International Conference on Formal Methods', 'FM'],
  ['International Conference on Tools and Algorithms for the Construction', 'TACAS'],
  ['Symposium on Logic in Computer Science', 'LICS'],
  ['IEEE International Conference on Big Data', 'BigData'],
  ['International Conference on Pattern Recognition', 'ICPR'],
  ['International Conference on Document Analysis and Recognition', 'ICDAR'],
  ['International Conference on Bioinformatics', 'ECCB'],
  ['Intelligent Systems for Molecular Biology', 'ISMB'],
  ['Research in Computational Molecular Biology', 'RECOMB'],
];

/**
 * Shorten a verbose venue name to its common acronym.
 * @param {string} name - Full venue name from OpenAlex
 * @returns {string} Shortened name, or original if no match
 */
export function shortenVenueName(name) {
  if (!name || name.length <= 20) return name;

  // Tier 1: exact match
  const exact = EXACT.get(name);
  if (exact) return exact;

  // Extract year from name (e.g., "2023 IEEE/CVF ..." or "... ICCV 2023")
  const yearMatch = name.match(/\b((?:19|20)\d{2})\b/);
  const year = yearMatch?.[1];

  // Tier 2: substring match (first match wins)
  for (const [substr, short] of SUBSTRING_RULES) {
    if (name.includes(substr)) {
      return year ? `${short} ${year}` : short;
    }
  }

  // Tier 3: extract parenthetical acronym — e.g., "Foo Bar Conference (FBC)"
  const parenMatch = name.match(/\(([A-Z][A-Za-z0-9&-]{0,14}(?:\s+\d{4})?)\)\s*$/);
  if (parenMatch) {
    const inner = parenMatch[1];
    // If the parenthetical already contains a year, use as-is
    if (/\d{4}/.test(inner)) return inner;
    return year ? `${inner} ${year}` : inner;
  }

  return name;
}
