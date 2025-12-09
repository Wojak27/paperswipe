/**
 * Fetch Logger Utility
 * Provides easy logging of paper fetching sessions, background jobs, and their outcomes
 * Used by cron jobs to track ingest, embeddings, citations, and other batch operations
 */

import { createServiceClient } from '@/lib/supabase/server';

export type JobType = 'ingest' | 'embeddings' | 'citations' | 'slates' | 'stats' | 'alerts' | 'biorxiv-ingest' | 'medrxiv-ingest';
export type JobStatus = 'pending' | 'running' | 'success' | 'error';

export interface FetchLogOptions {
  job_type: JobType;
  status?: JobStatus;
  papers_processed?: number;
  papers_created?: number;
  papers_updated?: number;
  papers_skipped?: number;
  error_message?: string | null;
  details?: Record<string, any> | null;
}

export interface FetchLogUpdate {
  status?: JobStatus;
  papers_processed?: number;
  papers_created?: number;
  papers_updated?: number;
  papers_skipped?: number;
  error_message?: string | null;
  details?: Record<string, any> | null;
}

/**
 * Create a new fetch log entry
 */
export async function createFetchLog(options: FetchLogOptions): Promise<string | null> {
  try {
    const supabase = await createServiceClient();

    const { data, error } = await supabase
      .from('fetch_logs')
      .insert({
        job_type: options.job_type,
        status: options.status || 'pending',
        papers_processed: options.papers_processed || 0,
        papers_created: options.papers_created || 0,
        papers_updated: options.papers_updated || 0,
        papers_skipped: options.papers_skipped || 0,
        error_message: options.error_message || null,
        details: options.details || null,
      })
      .select('id')
      .single();

    if (error) {
      console.error('[FetchLogger] Error creating log:', error);
      return null;
    }

    return data?.id || null;
  } catch (error) {
    console.error('[FetchLogger] Exception creating log:', error);
    return null;
  }
}

/**
 * Update an existing fetch log
 */
export async function updateFetchLog(
  logId: string,
  updates: FetchLogUpdate
): Promise<boolean> {
  try {
    const supabase = await createServiceClient();

    const { error } = await supabase
      .from('fetch_logs')
      .update(updates)
      .eq('id', logId);

    if (error) {
      console.error('[FetchLogger] Error updating log:', error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('[FetchLogger] Exception updating log:', error);
    return false;
  }
}

/**
 * Log a complete fetch session
 * Use this in cron jobs to track start, progress, and completion
 */
export class FetchSessionLogger {
  private logId: string | null = null;
  private jobType: JobType;
  private startTime: number = Date.now();

  constructor(jobType: JobType) {
    this.jobType = jobType;
  }

  /**
   * Start a new fetch session
   */
  async start(details?: Record<string, any>): Promise<void> {
    this.startTime = Date.now();
    this.logId = await createFetchLog({
      job_type: this.jobType,
      status: 'running',
      details: details || { message: `${this.jobType} job started` },
    });

    console.log(`[${this.jobType}] Fetch session started (ID: ${this.logId})`);
  }

  /**
   * Update progress during execution
   */
  async progress(
    papersProcessed: number,
    papersCreated: number = 0,
    papersUpdated: number = 0,
    details?: Record<string, any>
  ): Promise<void> {
    if (!this.logId) {
      console.warn('[FetchLogger] No active log session, call start() first');
      return;
    }

    await updateFetchLog(this.logId, {
      papers_processed: papersProcessed,
      papers_created: papersCreated,
      papers_updated: papersUpdated,
      details,
    });
  }

  /**
   * Mark session as successfully completed
   */
  async success(
    papersProcessed: number,
    papersCreated: number = 0,
    papersUpdated: number = 0,
    papersSkipped: number = 0,
    details?: Record<string, any>
  ): Promise<void> {
    if (!this.logId) {
      console.warn('[FetchLogger] No active log session, call start() first');
      return;
    }

    const duration = Math.round((Date.now() - this.startTime) / 1000);

    await updateFetchLog(this.logId, {
      status: 'success',
      papers_processed: papersProcessed,
      papers_created: papersCreated,
      papers_updated: papersUpdated,
      papers_skipped: papersSkipped,
      details: {
        ...details,
        duration_seconds: duration,
        completed_at: new Date().toISOString(),
      },
    });

    console.log(
      `[${this.jobType}] Job completed successfully: ${papersProcessed} papers processed in ${duration}s`
    );
  }

  /**
   * Mark session as failed with error message
   */
  async error(errorMessage: string, details?: Record<string, any>): Promise<void> {
    if (!this.logId) {
      console.warn('[FetchLogger] No active log session, call start() first');
      return;
    }

    const duration = Math.round((Date.now() - this.startTime) / 1000);

    await updateFetchLog(this.logId, {
      status: 'error',
      error_message: errorMessage,
      details: {
        ...details,
        duration_seconds: duration,
        error_at: new Date().toISOString(),
      },
    });

    console.error(`[${this.jobType}] Job failed after ${duration}s: ${errorMessage}`);
  }

  /**
   * Get the current log ID
   */
  getLogId(): string | null {
    return this.logId;
  }
}
