'use client';

import { useRef, useState, useEffect } from 'react';
import { Upload, CheckCircle, AlertCircle, Loader2, FileUp, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { UploadState, UploadCredits } from '@/hooks/useWorkPdfUpload';
import { validatePdfTitle } from '@/lib/pdf-utils';
import { cn } from '@/lib/utils';

interface PdfUploadPromptProps {
  paperTitle?: string;
  onUploadComplete?: (pdfUrl: string) => void;
  className?: string;
  compact?: boolean;
  state: UploadState;
  credits: UploadCredits | null;
  hasOwnUpload: boolean;
  upload: (file: File) => Promise<string | undefined | void>;
  reset: () => void;
  removeUpload: () => Promise<boolean>;
  prepareUpload?: () => Promise<void>;
}

export function PdfUploadPrompt({
  paperTitle,
  onUploadComplete,
  className,
  compact = false,
  state,
  credits,
  hasOwnUpload,
  upload,
  reset,
  removeUpload,
  prepareUpload,
}: PdfUploadPromptProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hasNotified, setHasNotified] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [showTitleWarning, setShowTitleWarning] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  // Lazy-fetch can-upload and credits when this component mounts
  useEffect(() => {
    prepareUpload?.();
  }, [prepareUpload]);

  // Notify parent when upload completes (only once)
  useEffect(() => {
    if (state.status === 'success' && state.pdfUrl && onUploadComplete && !hasNotified) {
      setHasNotified(true);
      onUploadComplete(state.pdfUrl);
    }
  }, [state.status, state.pdfUrl, onUploadComplete, hasNotified]);

  const handleFileSelect = async (file: File) => {
    setHasNotified(false);

    // If we have a paper title, validate the PDF contains it
    if (paperTitle) {
      setIsValidating(true);
      try {
        const result = await validatePdfTitle(file, paperTitle);
        setIsValidating(false);

        if (!result.containsTitle || result.confidence === 'low') {
          // Title not found or low confidence - ask for confirmation
          setPendingFile(file);
          setShowTitleWarning(true);
          return;
        }
      } catch (error) {
        console.warn('Title validation failed, proceeding with upload:', error);
        setIsValidating(false);
      }
    }

    // Proceed with upload
    await upload(file);
  };

  const handleConfirmUpload = async () => {
    if (pendingFile) {
      setShowTitleWarning(false);
      await upload(pendingFile);
      setPendingFile(null);
    }
  };

  const handleCancelUpload = () => {
    setShowTitleWarning(false);
    setPendingFile(null);
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveUpload = async () => {
    setIsRemoving(true);
    const success = await removeUpload();
    setIsRemoving(false);
    if (!success) {
      console.error('Failed to remove upload');
    }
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

  // Show title warning dialog
  if (showTitleWarning) {
    return (
      <div className={cn('flex flex-col items-center gap-3 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg', className)}>
        <AlertTriangle className="h-8 w-8 text-yellow-500" />
        <div className="text-center">
          <p className="text-sm font-medium text-yellow-700 dark:text-yellow-300 mb-1">
            Title not found in PDF
          </p>
          <p className="text-xs text-yellow-600 dark:text-yellow-400 mb-2">
            This PDF doesn&apos;t appear to contain the paper title:
          </p>
          <p className="text-xs text-yellow-800 dark:text-yellow-200 font-medium italic mb-3 max-w-sm">
            &quot;{paperTitle?.substring(0, 100)}{paperTitle && paperTitle.length > 100 ? '...' : ''}&quot;
          </p>
          <p className="text-xs text-yellow-600 dark:text-yellow-400">
            Are you sure this is the correct PDF?
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCancelUpload}
          >
            Cancel
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={handleConfirmUpload}
            className="bg-yellow-600 hover:bg-yellow-700"
          >
            Upload Anyway
          </Button>
        </div>
      </div>
    );
  }

  // Show validating state
  if (isValidating) {
    return (
      <div className={cn('flex flex-col items-center gap-2 p-4', className)}>
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Checking PDF content...</p>
      </div>
    );
  }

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
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="gap-2"
          >
            <Upload className="h-4 w-4" />
            {hasOwnUpload ? 'Replace PDF' : 'Upload PDF'}
          </Button>
          {hasOwnUpload && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRemoveUpload}
              disabled={isRemoving}
              className="text-red-600 hover:text-red-700 hover:bg-red-50"
            >
              {isRemoving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                'Remove'
              )}
            </Button>
          )}
        </div>
        {credits && !credits.isPro && (
          <p className="text-xs text-muted-foreground mt-1">
            {credits.remaining} uploads remaining
          </p>
        )}
      </div>
    );
  }

  // Full drag-and-drop mode - but show simpler UI if already uploaded
  if (hasOwnUpload) {
    return (
      <div className={cn('flex flex-col items-center gap-3', className)}>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleInputChange}
          className="hidden"
        />

        <div className="w-full max-w-sm bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-4">
          <div className="flex items-center gap-3">
            <CheckCircle className="h-8 w-8 text-green-500 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium text-green-700 dark:text-green-300">
                PDF uploaded
              </p>
              <p className="text-xs text-green-600 dark:text-green-400">
                Your institutional copy is ready
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-green-200 dark:border-green-700">
            <Button
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 gap-2"
            >
              <Upload className="h-4 w-4" />
              Reupload
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRemoveUpload}
              disabled={isRemoving}
              className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
            >
              {isRemoving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                'Remove'
              )}
            </Button>
          </div>
        </div>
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
            Auto-compressed for upload (max 50MB)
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
