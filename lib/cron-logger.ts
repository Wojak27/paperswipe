/**
 * Cron Job Logging Utility
 * Provides structured logging for debugging cron jobs
 */

export interface CronJobLog {
  jobName: string;
  startTime: string;
  endTime?: string;
  status: 'started' | 'success' | 'error';
  duration?: number;
  details?: Record<string, any>;
  error?: string;
  errorStack?: string;
}

class CronLogger {
  private logs: CronJobLog[] = [];
  private maxLogs = 100;

  /**
   * Start logging a cron job execution
   */
  start(jobName: string, details?: Record<string, any>): string {
    const startTime = new Date().toISOString();
    const log: CronJobLog = {
      jobName,
      startTime,
      status: 'started',
      details,
    };

    this.logs.unshift(log);
    if (this.logs.length > this.maxLogs) {
      this.logs = this.logs.slice(0, this.maxLogs);
    }

    console.log(`[CRON START] ${jobName}`, details || '');
    return startTime;
  }

  /**
   * Mark a cron job as successful
   */
  success(jobName: string, startTime: string, details?: Record<string, any>) {
    const endTime = new Date().toISOString();
    const duration = new Date(endTime).getTime() - new Date(startTime).getTime();

    const log = this.logs.find(
      (l) => l.jobName === jobName && l.startTime === startTime
    );

    if (log) {
      log.status = 'success';
      log.endTime = endTime;
      log.duration = duration;
      if (details) {
        log.details = { ...log.details, ...details };
      }
    }

    console.log(
      `[CRON SUCCESS] ${jobName} - ${duration}ms`,
      details || ''
    );
  }

  /**
   * Mark a cron job as failed
   */
  error(jobName: string, startTime: string, error: Error | string, details?: Record<string, any>) {
    const endTime = new Date().toISOString();
    const duration = new Date(endTime).getTime() - new Date(startTime).getTime();

    const log = this.logs.find(
      (l) => l.jobName === jobName && l.startTime === startTime
    );

    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorStack = error instanceof Error ? error.stack : undefined;

    if (log) {
      log.status = 'error';
      log.endTime = endTime;
      log.duration = duration;
      log.error = errorMessage;
      log.errorStack = errorStack;
      if (details) {
        log.details = { ...log.details, ...details };
      }
    }

    console.error(
      `[CRON ERROR] ${jobName} - ${duration}ms`,
      errorMessage,
      details || '',
      errorStack
    );
  }

  /**
   * Get recent logs
   */
  getLogs(limit = 50): CronJobLog[] {
    return this.logs.slice(0, limit);
  }

  /**
   * Get logs for a specific job
   */
  getJobLogs(jobName: string, limit = 20): CronJobLog[] {
    return this.logs
      .filter((log) => log.jobName === jobName)
      .slice(0, limit);
  }

  /**
   * Clear all logs
   */
  clear() {
    this.logs = [];
    console.log('[CRON LOGGER] Logs cleared');
  }
}

// Singleton instance
export const cronLogger = new CronLogger();

/**
 * Helper function to wrap async cron job execution with logging
 */
export async function executeCronJob<T>(
  jobName: string,
  details: Record<string, any>,
  fn: () => Promise<T>
): Promise<T> {
  const startTime = cronLogger.start(jobName, details);

  try {
    const result = await fn();
    cronLogger.success(jobName, startTime, { result });
    return result;
  } catch (error) {
    cronLogger.error(jobName, startTime, error as Error, details);
    throw error;
  }
}
