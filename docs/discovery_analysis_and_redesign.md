# Discovery System Analysis & Redesign Proposal

## 1. Current Implementation Analysis: "The ArXiv Illusion"

You correctly suspected that we are not using the ArXiv API. Our analysis confirms:

*   **`lib/papers.ts` is an OpenAlex Wrapper**: All "fetching" functions (`fetchById`, `searchByKeyword`, `fetchRecentByCategories`) call `lib/openalex.ts`.
*   **The "ArXiv Query Generator" is disconnected**: The file `lib/arxiv-query-generator.ts` uses an LLM to generate complex ArXiv-syntax queries (e.g., `ti:transformers`), but `app/api/papers/recommended` **ignores these queries**. It extracts the *category* if present (e.g., `cat:cs.LG`) or defaults to `cs.AI`, and then fetches recent papers from OpenAlex by mapping that category to keywords.
*   **Conclusion**: We are 100% dependent on OpenAlex. The "Smart ArXiv Queries" feature is currently a placebo.

## 2. OpenAlex API Deep Dive

OpenAlex is a graph database of 250M+ works. It is significantly more powerful than ArXiv's API for recommender systems because of its structured metadata (Concepts/Topics) and Citation Graph.

### Key Endpoints & Capabilities

| Endpoint | Relevance | Key Features |
| :--- | :--- | :--- |
| **`/works`** | **Critical** | The main search engine. Supports: <br>• **Full-text search** (`search=query`) <br>• **Filtering** (`filter=...`) <br>• **Sorting** (`sort=cited_by_count:desc`) |
| **`/authors`** | High | Author metadata, H-index, institution. Good for "Follow Author" features. |
| **`/topics`** | **Critical** | Replaces "Concepts". Granular clusters of research (e.g., "Transformer Models", "Large Language Models"). |

### Powerful Filters for Discovery

*   `filter=related_to:<work_id>`: **Magic Feature**. Returns papers algorithmically related to a specific paper.
*   `filter=has_fulltext:true`: Ensures we only show papers where we can likely get a PDF.
*   `filter=authorships.author.id:<id>`: Get all papers by a specific author.
*   `filter=topics.id:<id>`: Get papers in a specific granular topic.
*   `filter=cited_by:<work_id>`: Get papers that cite a specific paper (Forward Citations).
*   `filter=cites:<work_id>`: Get papers referenced by a specific paper (Backward Citations).

## 3. Redesigning Discovery Modes

We should leverage OpenAlex's graph features to replace our basic keyword/category logic.

### Mode 1: NEW (Redesign: "Trending Topics")

**Current**: Fetches recent papers in broad categories (e.g., "Computer Science").
**Problem**: Too noisy. "New" != "Interesting".
**Proposal**:
*   **Action**: Use OpenAlex **Topics** instead of broad Categories.
*   **Implementation**: Identify the user's top 5 recent Topics (from their swiped papers). Fetch `filter=topics.id:<user_topics>` AND `from_publication_date:<last_7_days>`.
*   **Benefit**: Highly personalized "New" feed. If I like LLMs, show me new LLM papers, not new "Computer Science" papers.

### Mode 2: RELATED (Redesign: "Graph Surfing")

**Current**: Uses TF-IDF (text overlap) on abstract text.
**Problem**: Ignores the citation graph.
**Proposal**:
*   **Action**: Use OpenAlex's **Related Works** and **Citation Graph**.
*   **Implementation**: 
    1. Take the user's last liked paper (Seed).
    2. Fetch `filter=related_to:<seed_id>`.
    3. *Optional*: Fetch `filter=cites:<seed_id>` (papers this paper cites - likely foundational) and `filter=cited_by:<seed_id>` (papers citing this paper - likely newer follow-ups).
*   **Benefit**: Graph-based recommendations are typically higher quality than simple text similarity.

### Mode 3: SMART (Redesign: "Hybrid Vector + Graph")

**Current**: Embeddings (OpenRouter) + Vector Search.
**Problem**: Good, but expensive and ignores graph signals.
**Proposal**:
*   **Action**: Use OpenAlex filters to create a high-quality *candidate pool*, then Re-Rank with Vectors.
*   **Implementation**:
    1. **Candidate Generation**: Fetch 100 papers using `filter=related_to:<user_last_liked>` OR `filter=topics:<user_top_topics>`.
    2. **Re-Ranking**: Embed these 100 papers on the fly (or look up cached embeddings) and calculate Cosine Similarity to User Profile Vector.
*   **Benefit**: Drastically reduces search space (don't need to vector search 100M papers) while maintaining semantic precision.

## 4. New Feature Ideas

1.  **"Follow Author" Feed**:
    *   Allow users to "Follow" an author (e.g., "Ashish Vaswani").
    *   API: `/works?filter=authorships.author.id:<id>`.
    *   Notification when they publish new work.

2.  **"Seminal Papers" (Foundation Mode)**:
    *   For a given topic, find the most cited papers of all time.
    *   API: `/works?filter=topics.id:<topic>&sort=cited_by_count:desc`.

3.  **"Undiscovered Gems"**:
    *   High-quality papers with few citations (new or overlooked).
    *   API: `/works?filter=cited_by_count:<5,from_publication_date:<last_year>`.
