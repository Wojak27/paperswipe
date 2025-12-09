'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Terminal, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';

export default function LogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const supabase = createClient();

  const fetchLogs = async () => {
    setIsLoading(true);
    const { data } = await supabase
      .from('job_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    
    setLogs(data || []);
    setIsLoading(false);
  };

  useEffect(() => {
    fetchLogs();
    
    // Subscribe to new logs
    const channel = supabase
      .channel('job_logs_changes')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'job_logs' },
        (payload) => {
          setLogs((prev) => [payload.new, ...prev].slice(0, 100));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const getLevelColor = (level: string) => {
    switch (level) {
      case 'error': return 'destructive';
      case 'warn': return 'warning'; // 'warning' might not exist in default shadcn, falling back to yellow/orange manually if needed or 'secondary'
      case 'info': return 'default'; // primary
      default: return 'outline';
    }
  };

  const formatTime = (isoString: string) => {
    return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  return (
    <div className="flex flex-col h-[calc(100vh-theme(spacing.16))] w-full">
      <div className="border-b bg-background/95 backdrop-blur p-4 flex items-center justify-between">
        <div>
           <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
             <Terminal className="h-6 w-6" />
             System Logs
           </h1>
           <p className="text-sm text-muted-foreground">Real-time logs from background jobs</p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchLogs} disabled={isLoading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
        </Button>
      </div>
      
      <div className="flex-1 p-4 overflow-hidden">
        <div className="rounded-md border bg-black text-green-400 font-mono text-xs h-full overflow-hidden flex flex-col shadow-inner">
            <div className="p-2 border-b border-gray-800 bg-gray-900/50 flex gap-4 text-gray-500">
                <span className="w-24">TIMESTAMP</span>
                <span className="w-16">LEVEL</span>
                <span className="w-32">SOURCE</span>
                <span>MESSAGE</span>
            </div>
            <ScrollArea className="flex-1">
                <div className="p-2 space-y-1">
                    {logs.map((log) => (
                        <div key={log.id} className="flex gap-4 hover:bg-white/5 p-1 rounded transition-colors group">
                            <span className="w-24 text-gray-500 shrink-0">{formatTime(log.created_at)}</span>
                            <span className={`w-16 uppercase font-bold shrink-0 ${
                                log.level === 'error' ? 'text-red-500' : 
                                log.level === 'warn' ? 'text-yellow-500' : 'text-blue-400'
                            }`}>
                                {log.level}
                            </span>
                             <span className="w-32 text-purple-400 shrink-0 opacity-80 group-hover:opacity-100">
                                [{log.source}]
                            </span>
                            <span className="break-all whitespace-pre-wrap">
                                {log.message} 
                                {log.metadata && (
                                    <span className="block text-gray-600 mt-1 pl-4 border-l-2 border-gray-800">
                                        {JSON.stringify(log.metadata)}
                                    </span>
                                )}
                            </span>
                        </div>
                    ))}
                    {logs.length === 0 && !isLoading && (
                        <div className="p-8 text-center text-gray-600 italic">No logs found</div>
                    )}
                </div>
            </ScrollArea>
        </div>
      </div>
    </div>
  );
}
