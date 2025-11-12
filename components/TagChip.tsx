'use client';

import { X } from 'lucide-react';
import { UserTag } from '@/lib/types/tags';
import { cn } from '@/lib/utils';

interface TagChipProps {
  tag: UserTag;
  onRemove?: (tag: UserTag) => void;
  onClick?: (tag: UserTag) => void;
  size?: 'sm' | 'md';
  showType?: boolean; // Show tag type badge (default/custom/category)
  className?: string;
}

export default function TagChip({
  tag,
  onRemove,
  onClick,
  size = 'sm',
  showType = false,
  className,
}: TagChipProps) {
  const isClickable = !!onClick;
  const isRemovable = !!onRemove;

  // Determine background opacity based on tag type
  const bgOpacity = tag.tag_type === 'category' ? 'bg-opacity-10' : 'bg-opacity-20';

  // Parse hex color and create lighter version for background
  const hexToRgb = (hex: string) => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result
      ? {
          r: parseInt(result[1], 16),
          g: parseInt(result[2], 16),
          b: parseInt(result[3], 16),
        }
      : { r: 107, g: 114, b: 128 }; // fallback gray
  };

  const rgb = hexToRgb(tag.color);
  const bgColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.15)`;
  const borderColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.3)`;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border font-medium transition-all',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm',
        isClickable && 'cursor-pointer hover:scale-105 hover:shadow-sm',
        className
      )}
      style={{
        backgroundColor: bgColor,
        borderColor: borderColor,
        color: tag.color,
      }}
      onClick={isClickable ? () => onClick(tag) : undefined}
    >
      {/* Tag name */}
      <span className="truncate max-w-[120px]">{tag.name}</span>

      {/* Tag type indicator (optional) */}
      {showType && tag.tag_type !== 'custom' && (
        <span
          className="text-[10px] opacity-60 uppercase tracking-wide"
          style={{ fontSize: '9px' }}
        >
          {tag.tag_type === 'default' ? '★' : '📁'}
        </span>
      )}

      {/* Remove button */}
      {isRemovable && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(tag);
          }}
          className="hover:bg-black/10 rounded-full p-0.5 transition-colors"
          aria-label={`Remove ${tag.name} tag`}
        >
          <X className={size === 'sm' ? 'h-3 w-3' : 'h-4 w-4'} />
        </button>
      )}
    </span>
  );
}

/**
 * TagList Component - Display multiple tags
 */
interface TagListProps {
  tags: UserTag[];
  onRemove?: (tag: UserTag) => void;
  onClick?: (tag: UserTag) => void;
  size?: 'sm' | 'md';
  maxTags?: number; // Show only first N tags, with "+X more" indicator
  showType?: boolean;
  className?: string;
}

export function TagList({
  tags,
  onRemove,
  onClick,
  size = 'sm',
  maxTags,
  showType = false,
  className,
}: TagListProps) {
  if (!tags || tags.length === 0) {
    return null;
  }

  const displayTags = maxTags ? tags.slice(0, maxTags) : tags;
  const remainingCount = maxTags && tags.length > maxTags ? tags.length - maxTags : 0;

  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {displayTags.map((tag) => (
        <TagChip
          key={tag.id}
          tag={tag}
          onRemove={onRemove}
          onClick={onClick}
          size={size}
          showType={showType}
        />
      ))}
      {remainingCount > 0 && (
        <span
          className={cn(
            'inline-flex items-center px-2 rounded-full bg-gray-100 text-gray-600 font-medium',
            size === 'sm' ? 'py-0.5 text-xs' : 'py-1 text-sm'
          )}
        >
          +{remainingCount} more
        </span>
      )}
    </div>
  );
}
