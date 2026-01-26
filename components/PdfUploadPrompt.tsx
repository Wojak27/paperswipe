'use client';

import { useRef, useState, useEffect } from 'react';
import { Upload, CheckCircle, AlertCircle, Loader2, FileUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWorkPdfUpload } from '@/hooks/useWorkPdfUpload';
import { cn } from '@/lib/utils';

interface PdfUploadPromptProps {
  workId: string;
  onUploadComplete?: (pdfUrl: string) => void;
  className?: string;
  compact?: boolean;
}

export function PdfUploadPrompt({
  workId,
  onUploadComplete,
  className,
  compact = false,
}: PdfUploadPromptProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hasNotified, setHasNotified] = useState(false);
  const { state, credits, upload, reset } = useWorkPdfUpload(workId);

  // Notify parent when upload completes (only once)
  useEffect(() => {
    if (state.status === 'success' && state.pdfUrl && onUploadComplete && !hasNotified) {
      setHasNotified(true);
      onUploadComplete(state.pdfUrl);
    }
  }, [state.status, state.pdfUrl, onUploadComplete, hasNotified]);

  const handleFileSelect = async (file: File) => {
    setHasNotified(false); // Reset for new upload
    await upload(file);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file && file.type === 'application/pdf') {
      handleFileSelect(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  // Show success state
  if (state.status === 'success') {
    return (
      <div className={cn('flex flex-col items-center gap-2 p-4', className)}>
        <CheckCircle className="h-8 w-8 text-green-500" />
        <p className="text-sm text-green-600 font-medium">PDF uploaded successfully!</p>
        {state.isDuplicate && (
          <p className="text-xs text-muted-foreground">
            (File already existed - linked to this work)
          </p>
        )}
        {state.compressionRatio && state.compressionRatio < 0.95 && (
          <p className="text-xs text-muted-foreground">
            Compressed to {Math.round(state.compressionRatio * 100)}% of original size
          </p>
        )}
      </div>
    );
  }

  // Show error state
  if (state.status === 'error') {
    return (
      <div className={cn('flex flex-col items-center gap-2 p-4', className)}>
        <AlertCircle className="h-8 w-8 text-red-500" />
        <p className="text-sm text-red-600">{state.error}</p>
        <Button variant="outline" size="sm" onClick={reset}>
          Try Again
        </Button>
      </div>
    );
  }

  // Show loading state
  if (state.status !== 'idle') {
    return (
      <div className={cn('flex flex-col items-center gap-2 p-4', className)}>
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">
          {state.status === 'validating' && 'Validating PDF...'}
          {state.status === 'compressing' && 'Compressing PDF...'}
          {state.status === 'hashing' && 'Processing...'}
          {state.status === 'uploading' && 'Uploading...'}
        </p>
        <div className="w-32 h-2 bg-secondary rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${state.progress}%` }}
          />
        </div>
      </div>
    );
  }

  // Always show upload option - even if PDF exists, user may want to upload a different version

  // Check credits
  if (credits && !credits.isPro && credits.remaining <= 0) {
    return (
      <div className={cn('flex flex-col items-center gap-2 p-4', className)}>
        <p className="text-sm text-muted-foreground">Upload limit reached</p>
        <p className="text-xs text-muted-foreground">
          Upgrade to Pro for unlimited uploads
        </p>
      </div>
    );
  }

  // Compact mode - just a button
  if (compact) {
    return (
      <div className={className}>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleInputChange}
          className="hidden"
        />
        <Button
          variant="outline"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          className="gap-2"
        >
          <Upload className="h-4 w-4" />
          Upload PDF
        </Button>
        {credits && !credits.isPro && (
          <p className="text-xs text-muted-foreground mt-1">
            {credits.remaining} uploads remaining
          </p>
        )}
      </div>
    );
  }

  // Full drag-and-drop mode
  return (
    <div className={cn('flex flex-col items-center gap-3', className)}>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleInputChange}
        className="hidden"
      />

      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => fileInputRef.current?.click()}
        className={cn(
          'w-full max-w-sm border-2 border-dashed rounded-lg p-6 cursor-pointer transition-colors',
          'hover:border-primary hover:bg-primary/5',
          isDragging ? 'border-primary bg-primary/10' : 'border-muted-foreground/30'
        )}
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <FileUp className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm font-medium">
            This PDF is unavailable
          </p>
          <p className="text-xs text-muted-foreground">
            Upload your institutional copy to read it here
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Drag and drop or click to select
          </p>
          <p className="text-xs text-muted-foreground">
            Max 50MB
          </p>
        </div>
      </div>

      {credits && !credits.isPro && (
        <p className="text-xs text-muted-foreground">
          {credits.remaining} of {credits.limit} uploads remaining
        </p>
      )}
    </div>
  );
}
