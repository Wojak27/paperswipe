# Comparative Analysis: ASReview vs. Current Recommender

This document compares the learning solution of **ASReview** (a tool for systematic reviews) with the current **PaperSwipe Recommender System**.

## Executive Summary

**ASReview** is a specialized tool designed for **high-recall** tasks (finding *all* relevant papers in a fixed dataset), utilizing a tight **active learning loop** where the model retrains after every human decision.

**PaperSwipe** is a **discovery-oriented** system designed for **continuous engagement** and **serendipity**, utilizing a **hybrid ranking** approach (Recency + Content + Semantic) on an open, growing corpus.

## Detailed Comparison

| Feature | ASReview (Active Learning) | PaperSwipe (Current Solution) |
| :--- | :--- | :--- |
| **Primary Goal** | **Total Recall**: Identify *every* relevant paper in a dataset with minimal effort. | **Engagement & Discovery**: Surface *interesting* papers to keep the user swiping. |
| **Workflow** | **Finite Task**: Starts with a pool, ends when all relevant papers are found. | **Infinite Stream**: Continuous feed of new and relevant papers. |
| **Feedback Loop** | **Immediate Retraining**: Model limits retraining after every 1-N labels to update rankings immediately. | **Session/Batch**: User interactions (swipes) accumulate; slates are regenerated periodically (e.g., daily cron or on-demand). |
| **Core Algorithm** | **Binary Classifier**: Trains a classifier (Naive Bayes, SVM, LR, NN) to distinguish Relevant vs. Irrelevant. | **Hybrid Ranking**: Combines: <br>1. **New**: Time-decay popularity.<br>2. **Relevant**: TF-IDF style text matching.<br>3. **Smart**: Vector semantic search (Pro). |
| **Selection Strategy** | **Query Strategies**: Uses "Uncertainty Sampling" (hardest to classify) or "Certainty" (most likely relevant) to pick the next record. | **Slate Generation**: Generates a static list (Slate) of top-ranked items, interleaved with "Exploration" items (random/diverse). |
| **Data Scope** | **Closed Corpus**: Operates on a specific, uploaded dataset (e.g., 5,000 search results). | **Open Universe**: Operates on the entire ArXiv dataset (millions of papers), constantly updating. |
| **Cold Start** | **Prior Knowledge**: Requires user to provide at least 1 relevant and 1 irrelevant paper to start. | **Onboarding**: Uses initial category selection or broad popularity (New Mode) until interactions occur. |

## ASReview's Learning Cycle
ASReview's "Electronic Learning Assistant" (ELAS) follows this cycle:
1.  **Train**: Train classifier on labeled data (Prior Knowledge + Swipes).
2.  **Predict**: Predict relevance scores for all *unlabeled* records.
3.  **Query**: Select next record using a query strategy (e.g., Max Certainty).
4.  **Label**: User labels record (Relevant/Irrelevant).
5.  **Repeat**: Go to Step 1.

## Key Takeaways for PaperSwipe

While PaperSwipe has a different goal, we can learn from ASReview's approach:

1.  **Certainty Sampling**: Our "Smart Mode" is effectively a "Max Certainty" strategy (showing items most similar to what satisfied the user previously).
2.  **Uncertainty/Exploration**: ASReview uses uncertainty to improve the model boundary. PaperSwipe uses `interleaveExploration` with random popular papers. We could adopt a more formal "Uncertainty Sampling" (papers where the model is unsure) to faster learn user boundaries.
3.  **Dynamic Retraining**: ASReview retrains constantly. PaperSwipe's vectors are static, and user profiles are implicit. We could move towards more frequent "Online Learning" where the user's vector profile updates immediately after a session.

## Conclusion

ASReview is a powerful **work tool** for exhaustive search. PaperSwipe is a **discovery engine**. Adopting ASReview's full active learning loop would be computationally expensive for an open-ended app (retraining on millions of papers per swipe), but elements of its **Query Strategy** could refine our "Exploration" logic.
