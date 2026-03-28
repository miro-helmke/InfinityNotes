import type { FocusEvent, KeyboardEvent, MouseEvent, PointerEvent, ReactNode, WheelEvent } from 'react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  FileText,
  FolderOpen,
  Grip,
  Heading1,
  Layers3,
  Link2,
  Sparkles,
  Target,
  Type,
} from 'lucide-react';

import { cn } from '@/components';
import { useI18n } from '@/lib/i18n';
import type { TaskStatus } from '@/types/domain';

import {
  findCanvasMentionQuery,
  findCanvasMentions,
  insertCanvasMention,
  type CanvasMentionQuery,
} from './mentions';
import type { CanvasMentionableNode, CanvasNodeSnapshot } from './types';

interface CanvasItemRendererProps {
  aiPlaybackActive?: boolean;
  aiTouched: boolean;
  connectingModeActive: boolean;
  connectingFrom: boolean;
  connectionTarget: boolean;
  editing: boolean;
  interactive?: boolean;
  mentionableNodes: CanvasMentionableNode[];
  node: CanvasNodeSnapshot;
  onCommitEdit: (values: { content: string; height?: number; status?: TaskStatus; title: string }) => void;
  onContextMenu: (event: MouseEvent<HTMLElement>) => void;
  onMeasure: (size: {
    height: number;
    inputHandle?: { x: number; y: number };
    outputHandle?: { x: number; y: number };
    width: number;
  }) => void;
  onNavigateToMention: (nodeId: string) => void;
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onSelect: () => void;
  onStartConnectionPreview: (event: PointerEvent<HTMLButtonElement>) => void;
  onStartEdit: () => void;
  onStartConnect: () => void;
  selected: boolean;
}

const kindMeta = {
  ai_result: {
    chipClass: 'border-emerald-400/[0.18] bg-emerald-400/10 text-emerald-100',
    icon: Sparkles,
    surfaceClass: '[background:var(--sf-canvas-node-ai)]',
  },
  board: {
    chipClass: 'border-sky-400/[0.18] bg-sky-400/10 text-sky-100',
    icon: Layers3,
    surfaceClass: '[background:var(--sf-canvas-node-board)]',
  },
  folder: {
    chipClass: 'border-amber-400/[0.18] bg-amber-400/10 text-amber-100',
    icon: FolderOpen,
    surfaceClass: '[background:var(--sf-canvas-node-folder)]',
  },
  note: {
    chipClass: 'border-white/10 bg-white/[0.06] text-foreground',
    icon: FileText,
    surfaceClass: '[background:var(--sf-canvas-node-note)]',
  },
  task: {
    chipClass: 'border-blue-400/[0.18] bg-blue-400/10 text-blue-100',
    icon: Target,
    surfaceClass: '[background:var(--sf-canvas-node-task)]',
  },
  text: {
    chipClass: 'border-white/[0.10] bg-white/[0.04] text-foreground',
    icon: Type,
    surfaceClass: 'bg-transparent',
  },
} as const;

const inputClass =
  'sf-canvas-input w-full rounded-[14px] px-3 py-2 outline-none';

const textareaClass =
  'sf-canvas-input w-full resize-none overflow-hidden rounded-[16px] px-3 py-2.5 text-sm leading-6 outline-none';

const getMinimumNodeHeight = (node: CanvasNodeSnapshot) => {
  if (node.kind === 'text') {
    return node.variant === 'h1' ? 96 : 120;
  }

  return 220;
};

const getMinimumEditorHeight = (node: CanvasNodeSnapshot) => {
  if (node.kind === 'text') {
    return node.variant === 'h1' ? 72 : 120;
  }

  return node.kind === 'task' ? 124 : 140;
};

const hexToRgb = (value: string) => {
  const normalized = value.trim().replace('#', '');
  const hex =
    normalized.length === 3
      ? normalized
          .split('')
          .map((character) => character + character)
          .join('')
      : normalized;

  if (!/^[0-9a-f]{6}$/i.test(hex)) {
    return null;
  }

  const numericValue = Number.parseInt(hex, 16);
  return {
    b: numericValue & 255,
    g: (numericValue >> 8) & 255,
    r: (numericValue >> 16) & 255,
  };
};

const colorWithAlpha = (value: string, alpha: number) => {
  const rgb = hexToRgb(value);
  if (!rgb) {
    return undefined;
  }

  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
};

export const CanvasItemRenderer = ({
  aiPlaybackActive = false,
  aiTouched,
  connectingModeActive,
  connectingFrom,
  connectionTarget,
  editing,
  interactive = true,
  mentionableNodes,
  node,
  onCommitEdit,
  onContextMenu,
  onMeasure,
  onNavigateToMention,
  onPointerDown,
  onSelect,
  onStartConnectionPreview,
  onStartEdit,
  onStartConnect,
  selected,
}: CanvasItemRendererProps) => {
  const { text, formatCanvasKindLabel, formatTaskStatus } = useI18n();
  const meta = kindMeta[node.kind];
  const Icon = meta.icon;
  const metaLabel = formatCanvasKindLabel(node.kind);
  const isHeading = node.kind === 'text' && node.variant === 'h1';
  const isTextBlock = node.kind === 'text';
  const isEditable = editing && node.kind !== 'folder';
  const collectionAccentColor =
    node.kind === 'note' || node.kind === 'task' ? node.folderColor ?? null : null;
  const [titleDraft, setTitleDraft] = useState(node.title);
  const [contentDraft, setContentDraft] = useState(node.content);
  const [statusDraft, setStatusDraft] = useState<TaskStatus>(node.status ?? 'open');
  const [activeField, setActiveField] = useState<'content' | 'title' | null>(null);
  const [mentionQuery, setMentionQuery] = useState<CanvasMentionQuery | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const contentInputRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputHandleRef = useRef<HTMLButtonElement>(null);
  const onMeasureRef = useRef(onMeasure);
  const outputHandleRef = useRef<HTMLButtonElement>(null);
  const wasEditingRef = useRef(editing);
  const minimumNodeHeight = getMinimumNodeHeight(node);
  const minimumEditorHeight = getMinimumEditorHeight(node);

  useEffect(() => {
    onMeasureRef.current = onMeasure;
  }, [onMeasure]);

  useEffect(() => {
    setTitleDraft(node.title);
    setContentDraft(node.content);
    setStatusDraft(node.status ?? 'open');
  }, [node.content, node.id, node.status, node.title]);

  useLayoutEffect(() => {
    if (!editing) {
      return;
    }

    const element = contentInputRef.current;
    if (!element) {
      return;
    }

    element.style.height = '0px';
    element.style.height = `${Math.max(element.scrollHeight, minimumEditorHeight)}px`;
  }, [contentDraft, editing, minimumEditorHeight, node.id]);

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    const reportSize = () => {
      const rect = element.getBoundingClientRect();
      const inputHandleRect = inputHandleRef.current?.getBoundingClientRect();
      const outputHandleRect = outputHandleRef.current?.getBoundingClientRect();
      onMeasureRef.current({
        height: Math.max(Math.ceil(rect.height), minimumNodeHeight),
        inputHandle: inputHandleRect
          ? {
              x: Math.round(inputHandleRect.left + inputHandleRect.width / 2 - rect.left),
              y: Math.round(inputHandleRect.top + inputHandleRect.height / 2 - rect.top),
            }
          : undefined,
        outputHandle: outputHandleRect
          ? {
              x: Math.round(outputHandleRect.left + outputHandleRect.width / 2 - rect.left),
              y: Math.round(outputHandleRect.top + outputHandleRect.height / 2 - rect.top),
            }
          : undefined,
        width: Math.ceil(rect.width),
      });
    };

    reportSize();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(() => {
      reportSize();
    });

    observer.observe(element);

    return () => observer.disconnect();
  }, [minimumNodeHeight, node.id]);

  const measureNodeHeight = () => {
    const measuredHeight = containerRef.current?.getBoundingClientRect().height;
    return Math.max(Math.ceil(measuredHeight ?? node.height ?? minimumNodeHeight), minimumNodeHeight);
  };

  const commitDraft = () => {
    const nextHeight = measureNodeHeight();
    const heightChanged = Math.abs(nextHeight - (node.height ?? minimumNodeHeight)) > 1;

    if (
      titleDraft === node.title &&
      contentDraft === node.content &&
      (node.kind !== 'task' || statusDraft === (node.status ?? 'open')) &&
      !heightChanged
    ) {
      return;
    }

    onCommitEdit({
      content: contentDraft,
      height: nextHeight,
      status: node.kind === 'task' ? statusDraft : undefined,
      title: titleDraft,
    });
  };

  useEffect(() => {
    if (wasEditingRef.current && !editing && node.kind !== 'folder') {
      const measuredHeight = containerRef.current?.getBoundingClientRect().height;
      const nextHeight = Math.max(
        Math.ceil(measuredHeight ?? node.height ?? minimumNodeHeight),
        minimumNodeHeight,
      );
      const heightChanged = Math.abs(nextHeight - (node.height ?? minimumNodeHeight)) > 1;

      if (
        titleDraft !== node.title ||
        contentDraft !== node.content ||
        (node.kind === 'task' && statusDraft !== (node.status ?? 'open')) ||
        heightChanged
      ) {
        onCommitEdit({
          content: contentDraft,
          height: nextHeight,
          status: node.kind === 'task' ? statusDraft : undefined,
          title: titleDraft,
        });
      }
    }

    if (!editing) {
      setActiveField(null);
      setMentionQuery(null);
    }

    wasEditingRef.current = editing;
  }, [
    contentDraft,
    editing,
    minimumNodeHeight,
    node.content,
    node.height,
    node.kind,
    node.status,
    node.title,
    onCommitEdit,
    statusDraft,
    titleDraft,
  ]);

  const mentionLookup = useMemo(
    () => new Map(mentionableNodes.map((mentionableNode) => [mentionableNode.id, mentionableNode])),
    [mentionableNodes],
  );

  const filteredMentionableNodes = useMemo(() => {
    if (!mentionQuery) {
      return [];
    }

    const normalizedQuery = mentionQuery.query.trim().toLowerCase();

    return mentionableNodes
      .filter((mentionableNode) => mentionableNode.id !== node.id)
      .filter((mentionableNode) => {
        if (!normalizedQuery) {
          return true;
        }

        return `${mentionableNode.title} ${mentionableNode.kind}`
          .toLowerCase()
          .includes(normalizedQuery);
      })
      .slice(0, 6);
  }, [mentionQuery, mentionableNodes, node.id]);

  const refreshMentionQuery = (field: 'content' | 'title', value: string, caretIndex: number | null) => {
    setActiveField(field);
    setMentionQuery(
      caretIndex === null ? null : findCanvasMentionQuery(value, caretIndex),
    );
  };

  const focusFieldAt = (field: 'content' | 'title', caretIndex: number) => {
    const element = field === 'title' ? titleInputRef.current : contentInputRef.current;
    if (!element) {
      return;
    }

    window.requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(caretIndex, caretIndex);
    });
  };

  const handleMentionSelect = (mentionableNode: CanvasMentionableNode) => {
    if (!mentionQuery || !activeField) {
      return;
    }

    if (activeField === 'title') {
      const nextMention = insertCanvasMention({
        id: mentionableNode.id,
        label: mentionableNode.title,
        query: mentionQuery,
        value: titleDraft,
      });

      setTitleDraft(nextMention.value);
      setMentionQuery(null);
      focusFieldAt('title', nextMention.caretIndex);
      return;
    }

    const nextMention = insertCanvasMention({
      id: mentionableNode.id,
      label: mentionableNode.title,
      query: mentionQuery,
      value: contentDraft,
    });

    setContentDraft(nextMention.value);
    setMentionQuery(null);
    focusFieldAt('content', nextMention.caretIndex);
  };

  const renderMentionText = (value: string, emptyFallback: string) => {
    if (!value) {
      return emptyFallback;
    }

    const mentions = findCanvasMentions(value);
    if (!mentions.length) {
      return value;
    }

    const parts: ReactNode[] = [];
    let cursor = 0;

    const pushText = (text: string) => {
      if (!text) {
        return;
      }

      const lines = text.split('\n');
      lines.forEach((line, index) => {
        if (line) {
          parts.push(line);
        }

        if (index < lines.length - 1) {
          parts.push(<br key={`br-${parts.length}`} />);
        }
      });
    };

    mentions.forEach((mention, index) => {
      pushText(value.slice(cursor, mention.start));

      const linkedNode = mentionLookup.get(mention.id);
      const label = linkedNode?.title ?? mention.label;

      parts.push(
        <button
          key={`${mention.id}-${index}`}
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onNavigateToMention(mention.id);
          }}
          onPointerDown={(event) => event.stopPropagation()}
          className="mx-0.5 inline-flex items-center rounded-full border border-sky-300/20 bg-sky-400/10 px-2 py-0.5 text-[11px] font-medium text-sky-100 transition hover:border-sky-300/40 hover:bg-sky-400/16"
        >
          @{label}
        </button>,
      );

      cursor = mention.end;
    });

    pushText(value.slice(cursor));

    return parts;
  };

  const handleEditorBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }

    commitDraft();
  };

  const handleEditorKeyDown = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      commitDraft();
      (event.currentTarget as HTMLElement).blur();
      return;
    }

    if (mentionQuery && filteredMentionableNodes.length && (event.key === 'Enter' || event.key === 'Tab')) {
      event.preventDefault();
      handleMentionSelect(filteredMentionableNodes[0]);
      return;
    }

    if (event.key === 'Escape') {
      setMentionQuery(null);
    }
  };

  const handleEditorWheel = (event: WheelEvent<HTMLElement>) => {
    if (!isEditable) {
      return;
    }

    event.stopPropagation();
  };

  const handleContextMenu = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea')) {
      event.stopPropagation();
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    onContextMenu(event);
  };

  const handleConnectPointerDown = (event: PointerEvent<HTMLElement>) => {
    event.stopPropagation();
  };

  const handleContentPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (isEditable) {
      event.stopPropagation();
    }
  };

  const handleContentClick = (event: MouseEvent<HTMLDivElement>) => {
    if (isEditable) {
      event.stopPropagation();
    }
  };

  const handleContainerDoubleClick = (event: MouseEvent<HTMLElement>) => {
    if (node.kind === 'folder') {
      return;
    }

    const target = event.target as HTMLElement;
    if (target.closest('button, input, textarea')) {
      return;
    }

    event.stopPropagation();
    event.preventDefault();
    onStartEdit();
  };

  const handleDragPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (isEditable) {
      event.stopPropagation();
      return;
    }

    onPointerDown(event);
  };

  const renderMentionPicker = () => {
    if (!isEditable || !mentionQuery || !filteredMentionableNodes.length) {
      return null;
    }

    return (
      <div
        className="sf-canvas-panel mt-3 rounded-[16px] p-2"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="px-2 pb-2 text-[10px] uppercase tracking-[0.18em] text-muted">{text.canvas.item.mention}</div>
        <div className="space-y-1">
          {filteredMentionableNodes.map((mentionableNode) => (
            <button
              key={mentionableNode.id}
              type="button"
              onClick={() => handleMentionSelect(mentionableNode)}
              className="flex w-full items-center justify-between rounded-[12px] px-2.5 py-2 text-left transition hover:bg-white/[0.05]"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm text-foreground">@{mentionableNode.title}</div>
                <div className="text-[11px] uppercase tracking-[0.14em] text-muted">
                  {formatCanvasKindLabel(mentionableNode.kind)}
                </div>
              </div>
              <span className="rounded-full border border-white/[0.08] px-2 py-0.5 text-[10px] text-muted">
                {text.canvas.item.link}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const collectionAccentStyle = useMemo(() => {
    if (!collectionAccentColor) {
      return undefined;
    }

    const borderColor = colorWithAlpha(collectionAccentColor, selected ? 0.55 : 0.26);
    const ringColor = colorWithAlpha(collectionAccentColor, selected ? 0.22 : 0.12);
    const glowColor = colorWithAlpha(collectionAccentColor, selected ? 0.34 : 0.2);
    const surfaceTint = colorWithAlpha(collectionAccentColor, selected ? 0.12 : 0.08);

    return {
      backgroundImage: `linear-gradient(180deg, ${surfaceTint ?? 'rgba(255,255,255,0.06)'} 0%, rgba(255,255,255,0) 42%)`,
      borderColor,
      boxShadow: `0 0 0 1px ${ringColor ?? 'rgba(255,255,255,0.06)'}, 0 28px 80px -48px ${glowColor ?? 'rgba(0,0,0,0.25)'}, 0 30px 90px -52px rgba(0,0,0,0.92)`,
    } as const;
  }, [collectionAccentColor, selected]);

  const showConnectionHandles =
    interactive &&
    !editing &&
    node.kind !== 'folder' &&
    (selected || connectingFrom || connectingModeActive);

  const renderConnectionHandles = () => {
    if (!showConnectionHandles) {
      return null;
    }

    return (
      <>
        <button
          ref={inputHandleRef}
          type="button"
          aria-label="Select this block as a connection target"
          onClick={(event) => {
            event.stopPropagation();
            onSelect();
          }}
          onPointerDown={handleConnectPointerDown}
          className={cn(
            'absolute left-0 top-1/2 z-20 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border transition duration-150',
            connectionTarget
              ? 'scale-125 border-sky-300/95 bg-sky-400/20 shadow-[0_0_0_6px_rgba(56,189,248,0.18)]'
              : connectingModeActive
              ? 'border-sky-300/70 bg-sky-400/10 shadow-[0_0_0_3px_rgba(56,189,248,0.12)]'
              : 'border-white/18 bg-[color:var(--sf-canvas-panel-soft)] opacity-0 shadow-[0_0_0_3px_rgba(255,255,255,0.04)] group-hover:opacity-100',
          )}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-sky-200/90" />
        </button>
        <button
          ref={outputHandleRef}
          type="button"
          aria-label={connectingFrom ? 'Cancel connection' : 'Start connection'}
          onPointerDown={(event) => {
            handleConnectPointerDown(event);
            onStartConnectionPreview(event);
          }}
          className={cn(
            'absolute right-0 top-1/2 z-20 flex h-4 w-4 translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border transition',
            connectingFrom
              ? 'border-sky-300/80 bg-sky-400/20 shadow-[0_0_0_4px_rgba(56,189,248,0.16)]'
              : 'border-white/18 bg-[color:var(--sf-canvas-panel-soft)] shadow-[0_0_0_3px_rgba(255,255,255,0.04)]',
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              connectingFrom ? 'bg-sky-100' : 'bg-white/80',
            )}
          />
        </button>
      </>
    );
  };

  if (isTextBlock) {
    const DragIcon = isHeading ? Heading1 : Icon;

    return (
      <div
        ref={containerRef}
        role="button"
        tabIndex={0}
        data-canvas-node-id={node.id}
        className={cn(
          'group absolute rounded-[20px] border text-left transition duration-200',
          isEditable ? 'select-text' : 'select-none',
          aiPlaybackActive
            ? 'animate-pulse border-sky-300/[0.78] ring-2 ring-sky-300/[0.34] shadow-[0_24px_72px_-42px_rgba(56,189,248,0.78)]'
            : aiTouched
              ? 'border-sky-300/[0.5] ring-1 ring-sky-300/[0.28] shadow-[0_24px_72px_-42px_rgba(56,189,248,0.7)]'
              : null,
          connectingFrom
            ? 'border-sky-400/[0.45] bg-sky-400/[0.07] shadow-[0_24px_70px_-40px_rgba(56,189,248,0.55)]'
            : selected
              ? 'border-white/[0.12] bg-white/[0.03] shadow-[0_20px_60px_-44px_rgba(0,0,0,0.9)]'
              : 'border-transparent bg-transparent hover:border-white/[0.08] hover:bg-white/[0.02]',
        )}
        style={{
          left: node.x,
          minHeight: node.height ?? minimumNodeHeight,
          top: node.y,
          width: node.width ?? (isHeading ? 520 : 420),
        }}
        onClick={interactive ? onSelect : undefined}
        onContextMenu={handleContextMenu}
        onDoubleClick={interactive ? handleContainerDoubleClick : undefined}
        onDragStart={(event) => event.preventDefault()}
        onPointerDown={interactive ? handleDragPointerDown : undefined}
      >
        {renderConnectionHandles()}
        <div className="flex items-start justify-between gap-3 px-4 pt-4">
          <div
            className="inline-flex cursor-grab items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[11px] uppercase tracking-[0.18em] text-muted active:cursor-grabbing"
            onPointerDown={handleDragPointerDown}
          >
            <DragIcon className="h-3.5 w-3.5" />
            {isHeading ? text.canvas.item.heading : metaLabel}
          </div>

          <div className="flex items-center gap-2" onPointerDown={handleConnectPointerDown}>
            {selected ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onStartConnect();
                }}
                onPointerDown={handleConnectPointerDown}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] uppercase tracking-[0.18em] transition',
                  connectingFrom
                    ? 'border-sky-400/[0.34] bg-sky-400/[0.16] text-sky-100'
                    : 'border-white/[0.08] bg-white/[0.05] text-muted hover:text-foreground',
                )}
              >
                <Link2 className="h-3.5 w-3.5" />
                {connectingFrom ? text.canvas.item.linking : text.canvas.item.connect}
              </button>
            ) : null}
            <button
              type="button"
              onPointerDown={handleDragPointerDown}
              onClick={(event) => event.stopPropagation()}
              className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-white/[0.08] bg-white/[0.04] text-muted transition hover:text-foreground"
            >
              <Grip className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          className={cn('min-w-0 p-4 pt-3', isEditable ? 'select-text' : 'select-none')}
          onBlurCapture={handleEditorBlur}
          onClick={handleContentClick}
          onWheelCapture={handleEditorWheel}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {isEditable ? (
            <>
              <input
                ref={titleInputRef}
                value={titleDraft}
                onChange={(event) => {
                  setTitleDraft(event.target.value);
                  refreshMentionQuery('title', event.target.value, event.target.selectionStart);
                }}
                onFocus={(event) =>
                  refreshMentionQuery('title', event.target.value, event.target.selectionStart)
                }
                onKeyDown={handleEditorKeyDown}
                onSelect={(event) =>
                  refreshMentionQuery('title', event.currentTarget.value, event.currentTarget.selectionStart)
                }
                className={cn(
                  inputClass,
                  isHeading
                    ? 'border-transparent bg-transparent px-0 py-0 text-[38px] font-semibold leading-[1.05]'
                    : 'text-[17px] font-medium',
                )}
                placeholder={isHeading ? text.canvas.item.heading : text.canvas.item.textBlock}
              />
              <textarea
                ref={contentInputRef}
                rows={isHeading ? 2 : 4}
                value={contentDraft}
                onChange={(event) => {
                  setContentDraft(event.target.value);
                  refreshMentionQuery('content', event.target.value, event.target.selectionStart);
                }}
                onFocus={(event) =>
                  refreshMentionQuery('content', event.target.value, event.target.selectionStart)
                }
                onKeyDown={handleEditorKeyDown}
                onSelect={(event) =>
                  refreshMentionQuery('content', event.currentTarget.value, event.currentTarget.selectionStart)
                }
              className={cn(
                  textareaClass,
                  isHeading ? 'mt-3 min-h-[72px]' : 'mt-3 min-h-[120px]',
                )}
                style={{ minHeight: minimumEditorHeight }}
                placeholder={isHeading ? text.canvas.item.optionalSupportingText : text.canvas.item.writeFreely}
              />
              {renderMentionPicker()}
            </>
          ) : (
            <>
              <div
                className={cn(
              'break-words text-foreground',
                  isHeading
                    ? 'text-[38px] font-semibold leading-[1.05]'
                    : 'text-[17px] font-medium leading-7',
                )}
              >
                {renderMentionText(node.title, isHeading ? text.canvas.item.heading : text.canvas.item.textBlock)}
              </div>
              {node.content ? (
                <div className="mt-3 whitespace-pre-line text-sm leading-7 text-muted">
                  {renderMentionText(node.content, '')}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      data-canvas-node-id={node.id}
      className={cn(
        'group absolute rounded-[26px] border p-4 text-left text-foreground shadow-[0_30px_90px_-52px_rgba(0,0,0,0.92)] transition duration-200',
        isEditable ? 'select-text' : 'select-none',
        meta.surfaceClass,
        aiPlaybackActive
          ? 'animate-pulse border-sky-300/[0.78] ring-2 ring-sky-300/[0.34] shadow-[0_24px_72px_-42px_rgba(56,189,248,0.78)]'
          : aiTouched
            ? 'border-sky-300/[0.5] ring-1 ring-sky-300/[0.28] shadow-[0_24px_72px_-42px_rgba(56,189,248,0.7)]'
            : null,
        connectingFrom
          ? 'border-sky-400/[0.45] ring-1 ring-sky-400/[0.24] shadow-[0_26px_70px_-44px_rgba(56,189,248,0.55)]'
          : selected
            ? collectionAccentColor
              ? ''
              : 'border-accent/[0.60] ring-1 ring-accent/[0.28]'
            : collectionAccentColor
              ? 'hover:-translate-y-px'
              : 'border-white/[0.08] hover:-translate-y-px hover:border-white/[0.14]',
      )}
      style={{
        ...(connectingFrom ? undefined : collectionAccentStyle),
        left: node.x,
        minHeight: node.height ?? minimumNodeHeight,
        top: node.y,
        width: node.width ?? 300,
      }}
      onClick={interactive ? onSelect : undefined}
      onContextMenu={handleContextMenu}
      onDoubleClick={interactive ? handleContainerDoubleClick : undefined}
      onDragStart={(event) => event.preventDefault()}
      onPointerDown={interactive ? handleDragPointerDown : undefined}
    >
      {renderConnectionHandles()}
      <div
        className="flex cursor-grab items-center justify-between gap-3 rounded-[18px] px-1 py-1 active:cursor-grabbing"
        onPointerDown={handleDragPointerDown}
      >
        <div
          className={cn(
            'inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] uppercase tracking-[0.18em]',
            meta.chipClass,
          )}
        >
          <Icon className="h-3.5 w-3.5" />
              {metaLabel}
        </div>
        <div className="flex items-center gap-2" onPointerDown={handleConnectPointerDown}>
          {selected ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onStartConnect();
              }}
              onPointerDown={handleConnectPointerDown}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[11px] uppercase tracking-[0.18em] transition',
                connectingFrom
                  ? 'border-sky-400/[0.34] bg-sky-400/[0.16] text-sky-100'
                  : 'border-white/[0.08] bg-white/[0.05] text-muted hover:text-foreground',
              )}
            >
              <Link2 className="h-3.5 w-3.5" />
                {connectingFrom ? text.canvas.item.linking : text.canvas.item.connect}
            </button>
          ) : null}
          <button
            type="button"
            onPointerDown={handleDragPointerDown}
            onClick={(event) => event.stopPropagation()}
            className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-white/[0.08] bg-white/[0.04] text-muted transition hover:text-foreground"
          >
            <Grip className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        className={cn('mt-4', isEditable ? 'select-text' : 'select-none')}
        onBlurCapture={handleEditorBlur}
        onClick={handleContentClick}
        onWheelCapture={handleEditorWheel}
        onPointerDown={handleContentPointerDown}
      >
        {isEditable ? (
          <>
            <input
              ref={titleInputRef}
              value={titleDraft}
              onChange={(event) => {
                setTitleDraft(event.target.value);
                refreshMentionQuery('title', event.target.value, event.target.selectionStart);
              }}
              onFocus={(event) =>
                refreshMentionQuery('title', event.target.value, event.target.selectionStart)
              }
              onKeyDown={handleEditorKeyDown}
              onSelect={(event) =>
                refreshMentionQuery('title', event.currentTarget.value, event.currentTarget.selectionStart)
              }
              className={cn(inputClass, 'text-[17px] font-semibold leading-6')}
              placeholder={
                node.kind === 'note'
                  ? text.canvas.item.notePlaceholder
                  : node.kind === 'task'
                    ? text.canvas.item.taskPlaceholder
                    : text.canvas.item.genericTitlePlaceholder(metaLabel)
              }
            />
            <textarea
              ref={contentInputRef}
              rows={node.kind === 'task' ? 5 : 6}
              value={contentDraft}
              onChange={(event) => {
                setContentDraft(event.target.value);
                refreshMentionQuery('content', event.target.value, event.target.selectionStart);
              }}
              onFocus={(event) =>
                refreshMentionQuery('content', event.target.value, event.target.selectionStart)
              }
              onKeyDown={handleEditorKeyDown}
              onSelect={(event) =>
                refreshMentionQuery('content', event.currentTarget.value, event.currentTarget.selectionStart)
              }
              className={cn(textareaClass, 'mt-3 min-h-[124px]')}
              style={{ minHeight: minimumEditorHeight }}
              placeholder={
                node.kind === 'task'
                  ? text.canvas.item.taskWritePlaceholder
                  : text.canvas.item.writeSupportingText
              }
            />
            {renderMentionPicker()}
          </>
        ) : (
          <>
            <div className="text-[17px] font-semibold leading-6 text-foreground">
              {renderMentionText(node.title, metaLabel)}
            </div>
            <div className="mt-2 whitespace-pre-line text-sm leading-6 text-muted">
              {renderMentionText(node.content, text.canvas.item.emptyBlock)}
            </div>
          </>
        )}
      </div>

      {node.kind === 'task' ? (
        <div className="mt-4 flex items-center gap-2 text-xs text-muted">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              const nextStatus = statusDraft === 'done' ? 'open' : 'done';
              setStatusDraft(nextStatus);
              onCommitEdit({
                content: contentDraft,
                status: nextStatus,
                title: titleDraft,
              });
            }}
            className="flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 transition hover:text-foreground"
          >
            {statusDraft === 'done' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
            ) : (
              <Circle className="h-4 w-4" />
            )}
            <span>{formatTaskStatus(statusDraft)}</span>
          </button>
          {node.priority ? (
            <span className="rounded-full border border-white/[0.08] px-2 py-1 uppercase tracking-[0.16em] text-[10px] text-foreground">
              {node.priority}
            </span>
          ) : null}
        </div>
      ) : null}

      {selected && node.kind === 'text' && isHeading ? (
        <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[11px] uppercase tracking-[0.18em] text-muted">
          <Heading1 className="h-3.5 w-3.5" />
          {text.canvas.item.heading}
        </div>
      ) : null}
    </div>
  );
};
