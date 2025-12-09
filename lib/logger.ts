import { createServiceClient } from '@/lib/supabase/server';

type LogLevel = 'info' | 'warn' | 'error';
type LogSource = 'ingest' | 'download-pdfs' | 'generate-embeddings' | 'system' | 'admin';

export class Logger {
    private source: LogSource;

    constructor(source: LogSource) {
        this.source = source;
    }

    private async log(level: LogLevel, message: string, metadata?: any) {
        // 1. Always log to console for immediate debug/real-time logs
        const consoleMsg = `[${this.source.toUpperCase()}] ${message}`;
        if (level === 'error') console.error(consoleMsg, metadata);
        else if (level === 'warn') console.warn(consoleMsg, metadata);
        else console.log(consoleMsg, metadata);

        // 2. Persist to Supabase
        try {
            const supabase = await createServiceClient();
            const { error } = await supabase.from('job_logs').insert({
                level,
                source: this.source,
                message,
                metadata: metadata ? JSON.stringify(metadata) : null
            });

            if (error) {
                console.error('Failed to write log to DB:', error);
            }
        } catch (err) {
            console.error('Logger exception:', err);
        }
    }

    async info(message: string, metadata?: any) {
        await this.log('info', message, metadata);
    }

    async warn(message: string, metadata?: any) {
        await this.log('warn', message, metadata);
    }

    async error(message: string, metadata?: any) {
        await this.log('error', message, metadata);
    }
}
