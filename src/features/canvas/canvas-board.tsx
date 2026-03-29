import { useCallback, useMemo, useRef, useState } from 'react';

import type { CanvasConnection } from '@/types/domain';

import type { CanvasMentionableNode, CanvasNodeSnapshot, CanvasViewport } from './types';
import { CanvasItemRenderer } from './canvas-item-renderer';
import { EmptyCanvasState } from './empty-canvas-state';

interface CanvasBoardProps {
  aiTouchedNodeIds: string[];
  animateViewport: boolean;
  connectionDraftStartId: string | null;
  connections: CanvasConnection[];
  draftNode: CanvasNodeSnapshot | null;
  editingNodeId: string | null;
  mentionableNodes: CanvasMentionableNode[];
  nodes: CanvasNodeSnapshot[];
  onCanvasContextMenu: (payload: {
    canvasX: number;
    canvasY: number;
    clientX: number;
    clientY: number;
  }) => void;
  onCommitEdit: (
    nodeId: string,
    values: { content: string; height?: number; status?: 'done' | 'in_progress' | 'open'; title: string },
  ) => void;
  onCommitNode: (nodeIds: string[]) => void;
  onConnectionContextMenu: (payload: { clientX: number; clientY: number; connectionId: string }) => void;
  onDragNode: (nodeIds: string[], delta: { x: number; y: number }) => void;
  onNavigateToMention: (nodeId: string) => void;
  onNodeContextMenu: (payload: { clientX: number; clientY: number; nodeId: string }) => void;
  onSelectNode: (nodeId: string | null) => void;
  onSelectNodes: (nodeIds: string[]) => void;
  onStartEdit: (nodeId: string) => void;
  onStartConnect: (nodeId: string) => void;
  onViewportChange: (viewport: CanvasViewport) => void;
  selectedNodeId: string | null;
  selectedNodeIds: string[];
  viewport: CanvasViewport;
}

type DragState =
  | {
      active: boolean;
      lastX: number;
      lastY: number;
      mode: 'pan';
      startX: number;
      startY: number;
    }
  | {
      active: boolean;
      lastX: number;
      lastY: number;
      mode: 'node';
      nodeIds: string[];
      startX: number;
      startY: number;
    }
  | {
      active: boolean;
      mode: 'select';
      startLocalX: number;
      startLocalY: number;
    };

type ConnectionPreviewState = {
  pointerId: number;
  sourceId: string;
  targetNodeId: string | null;
  x: number;
  y: number;
};

type MeasuredNodeGeometry = {
  height: number;
  inputHandle?: { x: number; y: number };
  outputHandle?: { x: number; y: number };
  width: number;
};

const clampScale = (scale: number) => Math.min(1.8, Math.max(0.25, scale));
const CONNECTION_SNAP_RADIUS_PX = 84;
const getFallbackNodeWidth = (node: CanvasNodeSnapshot) =>
  node.width ?? (node.kind === 'text' ? (node.variant === 'h1' ? 520 : 420) : 300);
const getFallbackNodeHeight = (node: CanvasNodeSnapshot) =>
  node.height ?? (node.kind === 'text' ? (node.variant === 'h1' ? 96 : 120) : 220);
const getNodeHandlePoint = (
  node: CanvasNodeSnapshot,
  size: MeasuredNodeGeometry,
  side: 'input' | 'output',
) => ({
  x:
    node.x +
    (side === 'output'
      ? size.outputHandle?.x ?? size.width
      : size.inputHandle?.x ?? 0),
  y:
    node.y +
    (side === 'output'
      ? size.outputHandle?.y ?? size.height / 2
      : size.inputHandle?.y ?? size.height / 2),
});

const buildConnectionPath = (
  start: { x: number; y: number },
  end: { x: number; y: number },
) => {
  const control = Math.max(90, Math.abs(end.x - start.x) * 0.35);
  return `M ${start.x} ${start.y} C ${start.x + control} ${start.y}, ${end.x - control} ${end.y}, ${end.x} ${end.y}`;
};

export const CanvasBoard = ({
  aiTouchedNodeIds,
  animateViewport,
  connectionDraftStartId,
  connections,
  draftNode,
  editingNodeId,
  mentionableNodes,
  nodes,
  onCanvasContextMenu,
  onCommitEdit,
  onCommitNode,
  onConnectionContextMenu,
  onDragNode,
  onNavigateToMention,
  onNodeContextMenu,
  onSelectNode,
  onSelectNodes,
  onStartEdit,
  onStartConnect,
  onViewportChange,
  selectedNodeId,
  selectedNodeIds,
  viewport,
}: CanvasBoardProps) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const [connectionPreview, setConnectionPreview] = useState<ConnectionPreviewState | null>(null);
  const [hoveredConnectionId, setHoveredConnectionId] = useState<string | null>(null);
  const [measuredNodeSizes, setMeasuredNodeSizes] = useState<Record<string, MeasuredNodeGeometry>>({});
  const [selectionRect, setSelectionRect] = useState<null | { x: number; y: number; width: number; height: number }>(null);
  const dragStateRef = useRef<DragState | null>(null);
  const suppressContextMenuRef = useRef(false);

  const selectedNodeIdSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds]);
  const aiTouchedNodeIdSet = useMemo(() => new Set(aiTouchedNodeIds), [aiTouchedNodeIds]);
  const nodeLookup = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const getNodeSize = useCallback((node: CanvasNodeSnapshot): MeasuredNodeGeometry =>
    measuredNodeSizes[node.id] ?? {
      height: getFallbackNodeHeight(node),
      width: getFallbackNodeWidth(node),
    }, [measuredNodeSizes]);
  const connectionPaths = useMemo(() => {
    return connections
      .map((connection) => {
        const source = nodeLookup.get(connection.source_item_id);
        const target = nodeLookup.get(connection.target_item_id);
        if (!source || !target) {
          return null;
        }

        const sourceSize = getNodeSize(source);
        const targetSize = getNodeSize(target);
        const start = getNodeHandlePoint(source, sourceSize, 'output');
        const end = getNodeHandlePoint(target, targetSize, 'input');

        return {
          id: connection.id,
          path: buildConnectionPath(start, end),
        };
      })
      .filter((entry): entry is { id: string; path: string } => Boolean(entry));
  }, [connections, getNodeSize, nodeLookup]);

  const previewPath = useMemo(() => {
    if (!connectionPreview) {
      return null;
    }

    const source = nodeLookup.get(connectionPreview.sourceId);
    if (!source) {
      return null;
    }

    const sourceSize = getNodeSize(source);
    const target = connectionPreview.targetNodeId ? nodeLookup.get(connectionPreview.targetNodeId) : null;
    const targetSize = target ? getNodeSize(target) : null;
    const start = getNodeHandlePoint(source, sourceSize, 'output');
    const end = target && targetSize
      ? getNodeHandlePoint(target, targetSize, 'input')
      : {
          x: connectionPreview.x,
          y: connectionPreview.y,
        };

    return buildConnectionPath(start, end);
  }, [connectionPreview, getNodeSize, nodeLookup]);

  const getCanvasPointFromClient = (clientX: number, clientY: number) => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) {
      return null;
    }

    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    return {
      canvasX: (localX - viewport.x) / viewport.scale,
      canvasY: (localY - viewport.y) / viewport.scale,
    };
  };

  const getConnectionTargetAtCanvasPoint = (canvasX: number, canvasY: number, excludeNodeId?: string) => {
    const snapRadius = CONNECTION_SNAP_RADIUS_PX / viewport.scale;
    let closestNodeId: string | null = null;
    let closestDistance = Number.POSITIVE_INFINITY;

    for (let index = nodes.length - 1; index >= 0; index -= 1) {
      const node = nodes[index];
      if (!node || node.id === excludeNodeId) {
        continue;
      }

      const nodeSize = getNodeSize(node);
      const handlePoint = getNodeHandlePoint(node, nodeSize, 'input');
      const handleCenterX = handlePoint.x;
      const handleCenterY = handlePoint.y;
      const deltaX = canvasX - handleCenterX;
      const deltaY = canvasY - handleCenterY;
      const distance = Math.hypot(deltaX, deltaY);

      if (distance <= snapRadius && distance < closestDistance) {
        closestDistance = distance;
        closestNodeId = node.id;
      }
    }

    return closestNodeId;
  };

  const finalizeSelection = () => {
    if (!selectionRect) {
      onSelectNodes([]);
      return;
    }

    const selectedIds = nodes
      .filter((node) => {
        const nodeLeft = viewport.x + node.x * viewport.scale;
        const nodeTop = viewport.y + node.y * viewport.scale;
        const nodeSize = getNodeSize(node);
        const nodeWidth = nodeSize.width * viewport.scale;
        const nodeHeight = nodeSize.height * viewport.scale;

        return !(
          nodeLeft + nodeWidth < selectionRect.x ||
          nodeLeft > selectionRect.x + selectionRect.width ||
          nodeTop + nodeHeight < selectionRect.y ||
          nodeTop > selectionRect.y + selectionRect.height
        );
      })
      .map((node) => node.id);

    onSelectNodes(selectedIds);
  };

  return (
    <div
      ref={boardRef}
      className="absolute inset-0 overflow-hidden select-none"
      style={{
        backgroundColor: 'var(--sf-canvas-board)',
        backgroundImage:
          'radial-gradient(circle at 1px 1px, var(--sf-canvas-dot) 1px, transparent 0)',
        backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        backgroundSize: `${24 * viewport.scale}px ${24 * viewport.scale}px`,
        transition: animateViewport
          ? 'background-position 460ms cubic-bezier(0.22, 1, 0.36, 1), background-size 460ms cubic-bezier(0.22, 1, 0.36, 1)'
          : undefined,
      }}
      onContextMenu={(event) => {
        event.preventDefault();

        if (event.ctrlKey || suppressContextMenuRef.current) {
          suppressContextMenuRef.current = false;
          return;
        }

        const rect = boardRef.current?.getBoundingClientRect();
        if (!rect) {
          return;
        }

        const localX = event.clientX - rect.left;
        const localY = event.clientY - rect.top;

        onCanvasContextMenu({
          canvasX: (localX - viewport.x) / viewport.scale,
          canvasY: (localY - viewport.y) / viewport.scale,
          clientX: event.clientX,
          clientY: event.clientY,
        });
      }}
      onPointerDown={(event) => {
        const target = event.target as HTMLElement | null;
        if (target?.closest('[data-canvas-node-id], [data-canvas-connection-hit="true"]')) {
          return;
        }

        const rect = boardRef.current?.getBoundingClientRect();
        if (!rect) {
          return;
        }

        const modifierPressed = event.ctrlKey || event.metaKey;

        if (modifierPressed) {
          suppressContextMenuRef.current = event.ctrlKey;
          dragStateRef.current = {
            active: false,
            mode: 'select',
            startLocalX: event.clientX - rect.left,
            startLocalY: event.clientY - rect.top,
          };
          setSelectionRect({
            height: 0,
            width: 0,
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
          return;
        }

        dragStateRef.current = {
          active: false,
          lastX: event.clientX,
          lastY: event.clientY,
          mode: 'pan',
          startX: event.clientX,
          startY: event.clientY,
        };
        onSelectNode(null);
      }}
      onPointerMove={(event) => {
        if (connectionPreview) {
          const point = getCanvasPointFromClient(event.clientX, event.clientY);
          if (!point) {
            return;
          }
          const hoveredNodeId = getConnectionTargetAtCanvasPoint(
            point.canvasX,
            point.canvasY,
            connectionPreview.sourceId,
          );

          setConnectionPreview((current) =>
            current
              ? {
                  ...current,
                  targetNodeId: hoveredNodeId,
                  x: point.canvasX,
                  y: point.canvasY,
                }
              : current,
          );
          return;
        }

        const state = dragStateRef.current;
        if (!state) {
          return;
        }

        if (state.mode === 'select') {
          const rect = boardRef.current?.getBoundingClientRect();
          if (!rect) {
            return;
          }

          const localX = event.clientX - rect.left;
          const localY = event.clientY - rect.top;

          setSelectionRect({
            height: Math.abs(localY - state.startLocalY),
            width: Math.abs(localX - state.startLocalX),
            x: Math.min(localX, state.startLocalX),
            y: Math.min(localY, state.startLocalY),
          });
          dragStateRef.current = { ...state, active: true };
          return;
        }

        const deltaX = event.clientX - state.lastX;
        const deltaY = event.clientY - state.lastY;
        const totalDeltaX = event.clientX - state.startX;
        const totalDeltaY = event.clientY - state.startY;
        const crossedDragThreshold = Math.abs(totalDeltaX) > 4 || Math.abs(totalDeltaY) > 4;

        if (!state.active && !crossedDragThreshold) {
          return;
        }

        if (!state.active && crossedDragThreshold && !event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.setPointerCapture(event.pointerId);
        }

        if (state.mode === 'pan') {
          const nextState = state.active ? state : { ...state, active: true };
          onViewportChange({
            ...viewport,
            x: viewport.x + deltaX,
            y: viewport.y + deltaY,
          });
          dragStateRef.current = {
            ...nextState,
            lastX: event.clientX,
            lastY: event.clientY,
          };
          return;
        }

        const nextState = state.active ? state : { ...state, active: true };
        onDragNode(state.nodeIds, {
          x: deltaX / viewport.scale,
          y: deltaY / viewport.scale,
        });
        dragStateRef.current = {
          ...nextState,
          lastX: event.clientX,
          lastY: event.clientY,
        };
      }}
      onPointerUp={(event) => {
        if (connectionPreview) {
          const point = getCanvasPointFromClient(event.clientX, event.clientY);
          const targetNodeId = point
            ? getConnectionTargetAtCanvasPoint(point.canvasX, point.canvasY, connectionPreview.sourceId)
            : connectionPreview.targetNodeId;

          if (targetNodeId) {
            onSelectNode(targetNodeId);
          } else {
            onStartConnect(connectionPreview.sourceId);
          }

          if (event.currentTarget.hasPointerCapture(connectionPreview.pointerId)) {
            event.currentTarget.releasePointerCapture(connectionPreview.pointerId);
          }

          setConnectionPreview(null);
          suppressContextMenuRef.current = false;
          return;
        }

        if (dragStateRef.current?.mode === 'node' && dragStateRef.current.active) {
          onCommitNode(dragStateRef.current.nodeIds);
        }

        if (dragStateRef.current?.mode === 'select') {
          finalizeSelection();
        }

        setSelectionRect(null);
        suppressContextMenuRef.current = false;

        if (dragStateRef.current) {
          dragStateRef.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }
      }}
      onPointerCancel={(event) => {
        if (connectionPreview) {
          onStartConnect(connectionPreview.sourceId);
          if (event.currentTarget.hasPointerCapture(connectionPreview.pointerId)) {
            event.currentTarget.releasePointerCapture(connectionPreview.pointerId);
          }
          setConnectionPreview(null);
          suppressContextMenuRef.current = false;
          return;
        }

        if (dragStateRef.current?.mode === 'node') {
          onCommitNode(dragStateRef.current.nodeIds);
        }

        setSelectionRect(null);
        suppressContextMenuRef.current = false;

        if (dragStateRef.current) {
          dragStateRef.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }
      }}
      onWheel={(event) => {
        event.preventDefault();

        if (event.ctrlKey || event.metaKey) {
          const rect = boardRef.current?.getBoundingClientRect();
          if (!rect) {
            return;
          }

          const pointerX = event.clientX - rect.left;
          const pointerY = event.clientY - rect.top;
          const nextScale = clampScale(viewport.scale - event.deltaY * 0.0012);
          const scaleFactor = nextScale / viewport.scale;

          onViewportChange({
            scale: nextScale,
            x: pointerX - (pointerX - viewport.x) * scaleFactor,
            y: pointerY - (pointerY - viewport.y) * scaleFactor,
          });
          return;
        }

        onViewportChange({
          ...viewport,
          x: viewport.x - event.deltaX,
          y: viewport.y - event.deltaY,
        });
      }}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: 'var(--sf-canvas-board-aura)' }}
      />
      {!nodes.length ? <EmptyCanvasState /> : null}

      {selectionRect ? (
        <div
          className="pointer-events-none absolute z-20 rounded-[18px] border border-sky-300/60 bg-sky-400/10"
          style={{
            height: selectionRect.height,
            left: selectionRect.x,
            top: selectionRect.y,
            width: selectionRect.width,
          }}
        />
      ) : null}

      <div
        className={`absolute left-0 top-0 h-full w-full select-none ${animateViewport ? 'transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]' : ''}`}
        style={{
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})`,
          transformOrigin: '0 0',
        }}
      >
        <svg className="absolute left-0 top-0 h-full w-full overflow-visible">
          <defs>
            <marker
              id="canvas-connection-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M 0 0 L 8 4 L 0 8 z" fill="rgba(148, 163, 184, 0.55)" />
            </marker>
          </defs>
          {connectionPaths.map((connection) => {
            const isHovered = hoveredConnectionId === connection.id;

            return (
              <g key={connection.id}>
                <path
                  d={connection.path}
                  fill="none"
                  markerEnd="url(#canvas-connection-arrow)"
                  pointerEvents="none"
                  stroke={isHovered ? 'rgba(125, 211, 252, 0.9)' : 'rgba(148, 163, 184, 0.55)'}
                  strokeWidth={isHovered ? 2.5 : 2}
                />
                <path
                  d={connection.path}
                  data-canvas-connection-hit="true"
                  fill="none"
                  stroke="transparent"
                  strokeWidth="18"
                  className="cursor-pointer"
                  onPointerEnter={() => setHoveredConnectionId(connection.id)}
                  onPointerLeave={() => setHoveredConnectionId((current) => (current === connection.id ? null : current))}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onConnectionContextMenu({
                      clientX: event.clientX,
                      clientY: event.clientY,
                      connectionId: connection.id,
                    });
                  }}
                />
              </g>
            );
          })}
          {previewPath ? (
            <path
              d={previewPath}
              fill="none"
              markerEnd="url(#canvas-connection-arrow)"
              pointerEvents="none"
              stroke="rgba(125, 211, 252, 0.95)"
              strokeDasharray="7 7"
              strokeWidth="2.5"
            />
          ) : null}
        </svg>

        {nodes.map((node) => (
          <CanvasItemRenderer
            aiTouched={aiTouchedNodeIdSet.has(node.id)}
            connectingModeActive={connectionDraftStartId !== null}
            connectingFrom={connectionDraftStartId === node.id}
            connectionTarget={connectionPreview?.targetNodeId === node.id}
            editing={editingNodeId === node.id}
            key={node.id}
            mentionableNodes={mentionableNodes}
            node={node}
            onCommitEdit={(values) => onCommitEdit(node.id, values)}
            onContextMenu={(event) => {
              onNodeContextMenu({
                clientX: event.clientX,
                clientY: event.clientY,
                nodeId: node.id,
              });
            }}
            onMeasure={(size) => {
              setMeasuredNodeSizes((current) => {
                const existing = current[node.id];
                if (
                  existing &&
                  existing.height === size.height &&
                  existing.width === size.width &&
                  existing.inputHandle?.x === size.inputHandle?.x &&
                  existing.inputHandle?.y === size.inputHandle?.y &&
                  existing.outputHandle?.x === size.outputHandle?.x &&
                  existing.outputHandle?.y === size.outputHandle?.y
                ) {
                  return current;
                }

                return {
                  ...current,
                  [node.id]: size,
                };
              });
            }}
            onNavigateToMention={onNavigateToMention}
            onSelect={() => onSelectNode(node.id)}
            onStartConnectionPreview={(event) => {
              const point = getCanvasPointFromClient(event.clientX, event.clientY);
              if (!point) {
                return;
              }

              try {
                boardRef.current?.setPointerCapture(event.pointerId);
              } catch {
                // Pointer capture is best-effort here.
              }

              onStartConnect(node.id);
              setConnectionPreview({
                pointerId: event.pointerId,
                sourceId: node.id,
                targetNodeId: null,
                x: point.canvasX,
                y: point.canvasY,
              });
            }}
            onStartEdit={() => onStartEdit(node.id)}
            onStartConnect={() => onStartConnect(node.id)}
            onPointerDown={(event) => {
              if (connectionDraftStartId) {
                event.stopPropagation();
                return;
              }

              const draggedNodeIds =
                selectedNodeIdSet.has(node.id) && selectedNodeIds.length > 1
                  ? selectedNodeIds
                  : [node.id];

              dragStateRef.current = {
                active: false,
                lastX: event.clientX,
                lastY: event.clientY,
                mode: 'node',
                nodeIds: draggedNodeIds,
                startX: event.clientX,
                startY: event.clientY,
              };
              onSelectNodes(draggedNodeIds);
              event.stopPropagation();
            }}
            selected={selectedNodeId === node.id || selectedNodeIdSet.has(node.id)}
          />
        ))}
        {draftNode ? (
          <div className="pointer-events-none">
            <CanvasItemRenderer
              aiPlaybackActive
              aiTouched={false}
              connectingModeActive={false}
              connectingFrom={false}
              connectionTarget={false}
              editing={false}
              interactive={false}
              mentionableNodes={mentionableNodes}
              node={draftNode}
              onCommitEdit={() => undefined}
              onContextMenu={() => undefined}
              onMeasure={() => undefined}
              onNavigateToMention={() => undefined}
              onPointerDown={() => undefined}
              onSelect={() => undefined}
              onStartConnectionPreview={() => undefined}
              onStartEdit={() => undefined}
              onStartConnect={() => undefined}
              selected
            />
          </div>
        ) : null}
      </div>
    </div>
  );
};
