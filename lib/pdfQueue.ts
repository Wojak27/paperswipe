/**
 * PDF Loading Queue
 * Limits concurrent PDF loads to prevent overwhelming the server
 */

type QueuedTask = {
  id: string;
  execute: () => Promise<void>;
  resolve: () => void;
  reject: (error: Error) => void;
};

class PDFLoadQueue {
  private queue: QueuedTask[] = [];
  private activeCount = 0;
  private maxConcurrent = 2; // Only 2 PDFs loading at once
  private activeIds = new Set<string>();

  async add(paperId: string, task: () => Promise<void>): Promise<void> {
    // If this paper is already loading, skip
    if (this.activeIds.has(paperId)) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      this.queue.push({
        id: paperId,
        execute: task,
        resolve,
        reject,
      });
      this.process();
    });
  }

  private async process() {
    // If we're at max concurrency or no items in queue, return
    if (this.activeCount >= this.maxConcurrent || this.queue.length === 0) {
      return;
    }

    const task = this.queue.shift();
    if (!task) return;

    this.activeCount++;
    this.activeIds.add(task.id);

    try {
      await task.execute();
      task.resolve();
    } catch (error) {
      task.reject(error as Error);
    } finally {
      this.activeCount--;
      this.activeIds.delete(task.id);
      // Process next item in queue
      this.process();
    }
  }

  // Remove pending tasks for a specific paper (when component unmounts)
  cancel(paperId: string) {
    this.queue = this.queue.filter(task => task.id !== paperId);
    this.activeIds.delete(paperId);
  }
}

// Global singleton queue
export const pdfQueue = new PDFLoadQueue();
