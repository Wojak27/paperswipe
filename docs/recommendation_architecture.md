# Paper Recommendation Architecture

This document outlines the architecture of the paper recommendation system, including the data flow for generating and retrieving personalized "slates" of papers.

## System Overview

The recommendation system operates on a hybrid model:
1.  **New Mode**: Time-decay popularity ranking of recent papers (~48h).
2.  **Related Mode**: Content-based filtering using TF-IDF style text similarity and metadata overlap.
3.  **Smart Mode**: Semantic vector search using embeddings (OpenRouter/Qwen) + metadata boosting.

## Architecture Component Diagram

```mermaid
graph TD
    User[User / Client]
    
    subgraph "Frontend"
        DeckLoader[DeckSmartLoader.tsx]
        SwipeCard[SwipeCard.tsx]
    end
    
    subgraph "API Layer"
        SearchAPI["POST /api/search"]
        DecksAPI["GET /api/decks"]
        CronJob["Cron: /api/jobs/generate-slates"]
    end
    
    subgraph "Core Services"
        SlateGen[Slate Generator Service]
        Ranking[Ranking Service]
        VectorService[Vector Search Service]
        Recs[Recommendation Logic]
    end
    
    subgraph "Data Storage"
        Postgres[(Supabase / Postgres)]
        VectorStore[(pgvector Embeddings)]
        Redis[(Redis Cache)]
    end
    
    subgraph "External Providers"
        OpenAlex[OpenAlex API]
        ArXiv[ArXiv API]
        LLM[OpenRouter API]
    end
    
    User --> DeckLoader
    DeckLoader --> SearchAPI
    DeckLoader --> DecksAPI
    
    DecksAPI --> Postgres
    
    CronJob --> SlateGen
    SlateGen --> Ranking
    SlateGen --> VectorService
    SlateGen --> Recs
    
    VectorService --> LLM
    VectorService --> VectorStore
    
    Ranking --> Postgres
    Recs --> Postgres
    
    SearchAPI --> OpenAlex
    SearchAPI --> ArXiv
    SearchAPI --> Postgres
```

## Slate Generation Sequence

This sequence describes how the backend generates personalized recommendation slates for a user.

```mermaid
sequenceDiagram
    participant Cron as Cron Job / Trigger
    participant Gen as SlateGenerator
    participant DB as Supabase DB
    participant Vector as VectorSearch
    participant Rank as RankingService
    
    Cron->>Gen: generateSlatesForUser(userId)
    
    %% NEW MODE
    Gen->>DB: Fetch recent papers (48h)
    DB-->>Gen: Return papers + stats (hot/skip counts)
    Gen->>Rank: rankNewMode(papers)
    Rank-->>Gen: Ranked "New" Papers
    
    %% RELEVANT MODE
    Gen->>DB: Fetch user interactions (hot/bookmarks)
    DB-->>Gen: User's liked papers
    Gen->>DB: Full-text Search (keywords from liked papers)
    DB-->>Gen: Candidate papers
    Gen->>Rank: rankRelevantMode(candidates, userProfile)
    Rank-->>Gen: Ranked "Relevant" Papers
    
    %% SMART MODE (Pro)
    opt User is Pro
        Gen->>Vector: searchSimilarPapers(userId)
        Vector->>DB: Fetch user embeddings
        Vector->>DB: RPC match_papers (Cosine Similarity)
        DB-->>Vector: Similar Paper IDs
        Vector-->>Gen: Similar Paper IDs
        Gen->>Rank: rankSmartMode(papers, scores)
        Rank-->>Gen: Ranked "Smart" Papers
    end
    
    %% Storage
    Gen->>DB: Store User Slates (New, Relevant, Smart)
```

## Class Structure

Key classes and interfaces involved in the recommendation logic.

```mermaid
classDiagram
    class SlateGenerator {
        +generateSlatesForUser(userId)
        +generateNewModeSlate()
        +generateRelevantModeSlate()
        +generateSmartModeSlate()
    }
    
    class VectorSearchService {
        -model: string
        +embedPaper(paper)
        +searchSimilarPapers(userId)
        +findRelatedPapers(paperId)
    }
    
    class RankingService {
        +rankNewMode(papers): RankedPaper[]
        +rankRelevantMode(papers, profile): RankedPaper[]
        +rankSmartMode(papers, scores): RankedPaper[]
        +interleaveExploration(ranked, exploration): RankedPaper[]
    }
    
    class ArxivPaper {
        +id: string
        +title: string
        +abstract: string
        +authors: string[]
        +categories: string[]
        +vector: number[]
    }
    
    SlateGenerator --> RankingService
    SlateGenerator --> VectorSearchService
    VectorSearchService ..> ArxivPaper : processes
```
