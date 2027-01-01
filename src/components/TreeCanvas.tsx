import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { formatLifeSummary } from '../engine/dates';
import { displayNameWithMaiden, titleCaseTr } from '../engine/normalize';
import type { Ambiguity, EdgeKind, FamilyGraph, LayoutResult } from '../types';
import { PersonCard } from './PersonCard';

export interface TreeCanvasHandle {
  fitToView: () => void;
  focusNode: (id: string) => void;
  buildExportSvg: () => string;
}

interface TreeCanvasProps {
  layout: LayoutResult;
  graph: FamilyGraph;
  selectedIds: Set<string>;
  selectionMode: boolean;
  kinshipPathNodeIds?: Set<string>;
  hasChildrenById?: Record<string, boolean>;
  collapsedIds?: Set<string>;
  hiddenCountByParent?: Record<string, number>;
  hasManualPositions: boolean;
  onSelectPerson: (id: string | null, additive?: boolean) => void;
  onMarqueeSelect: (ids: string[], additive: boolean) => void;
  onMovePeople: (ids: string[], dx: number, dy: number) => void;
  onResetPositions: () => void;
  onToggleCollapse?: (id: string) => void;
  onExpandAll?: () => void;
}

const EDGE_COLORS: Record<EdgeKind, string> = {
  spouse: '#be185d',
  parent: '#1d4ed8',
  sibling: '#0f766e',
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const TreeCanvas = React.forwardRef<TreeCanvasHandle, TreeCanvasProps>(
  (
    {
      layout,
      graph,
      selectedIds,
      selectionMode,
      kinshipPathNodeIds,
      hasChildrenById = {},
      collapsedIds = new Set(),
      hiddenCountByParent = {},
      hasManualPositions,
      onSelectPerson,
      onMarqueeSelect,
      onMovePeople,
      onResetPositions,
      onToggleCollapse,
      onExpandAll,
    },
    ref,
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const stageRef = useRef<HTMLDivElement | null>(null);
    const [transform, setTransform] = useState({ x: 60, y: 80, scale: 0.9 });
    const [draggingIds, setDraggingIds] = useState<Set<string>>(() => new Set());
    const [marquee, setMarquee] = useState<{
      startX: number;
      startY: number;
      curX: number;
      curY: number;
      additive: boolean;
    } | null>(null);

    const panRef = useRef<{
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      moved: boolean;
    } | null>(null);
    const hasAutoFittedRef = useRef(false);

    const fitToView = useCallback(() => {
      const el = containerRef.current;
      if (!el || Object.keys(layout.nodes).length === 0) return;
      const rect = el.getBoundingClientRect();
      const pad = 64;
      const availW = Math.max(200, rect.width - pad * 2);
      const availH = Math.max(200, rect.height - pad * 2);
      const { minX, minY, width, height } = layout.bounds;
      const nextScale = Math.min(
        1.15,
        Math.max(0.25, Math.min(availW / Math.max(1, width), availH / Math.max(1, height))),
      );
      const nextX = (rect.width - width * nextScale) / 2 - minX * nextScale;
      const nextY = (rect.height - height * nextScale) / 2 - minY * nextScale;
      setTransform({ x: nextX, y: nextY, scale: nextScale });
    }, [layout]);

    const focusNode = useCallback(
      (id: string) => {
        const el = containerRef.current;
        const node = layout.nodes[id];
        if (!el || !node) return;
        const rect = el.getBoundingClientRect();
        const scale = Math.max(0.85, transform.scale);
        const cx = node.x + node.width / 2;
        const cy = node.y + node.height / 2;
        setTransform({
          x: rect.width / 2 - cx * scale,
          y: rect.height / 2 - cy * scale,
          scale,
        });
      },
      [layout.nodes, transform.scale],
    );

    const buildExportSvg = useCallback(() => {
      const pad = 48;
      const { minX, minY, width, height } = layout.bounds;
      const vbX = minX - pad;
      const vbY = minY - pad;
      const vbW = Math.max(400, width + pad * 2);
      const vbH = Math.max(300, height + pad * 2);

      const edgeSvg = layout.edges
        .map((edge) => {
          const color = EDGE_COLORS[edge.kind];
          return `
  <path d="${escapeXml(edge.d)}" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
  <rect x="${edge.labelX - 24}" y="${edge.labelY - 10}" width="48" height="16" rx="4" fill="#faf9f6" />
  <text x="${edge.labelX}" y="${edge.labelY + 2}" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="12" font-weight="500" fill="${color}">${escapeXml(edge.label)}</text>`;
        })
        .join('');

      const clipDefs: string[] = [];
      const nodeSvg = Object.values(layout.nodes)
        .map((node) => {
          const p = graph.peopleById[node.id];
          if (!p) return '';
          const displayName = displayNameWithMaiden(p) || 'İsimsiz';
          const lifeSummary = formatLifeSummary(p.dogumTarihi, p.vefatTarihi);
          const parentsText = [titleCaseTr(p.anne), titleCaseTr(p.baba)]
            .filter(Boolean)
            .join(' · ');

          const boxSize = 52;
          const ax = node.x + 14;
          const ay = node.y + (node.height - boxSize) / 2;
          const clipId = `clip-${escapeXml(p.id)}`;
          clipDefs.push(`<clipPath id="${clipId}"><rect x="${ax}" y="${ay}" width="${boxSize}" height="${boxSize}" rx="8" /></clipPath>`);

          let avatarSvg: string;
          if (p.foto) {
            avatarSvg = `<image href="${escapeXml(p.foto)}" x="${ax}" y="${ay}" width="${boxSize}" height="${boxSize}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice" />`;
          } else {
            const cx = ax + boxSize / 2;
            const cy = ay + boxSize / 2;
            avatarSvg = `
    <g clip-path="url(#${clipId})">
      <rect x="${ax}" y="${ay}" width="${boxSize}" height="${boxSize}" fill="#cfd9de" />
      <circle cx="${cx}" cy="${cy - 6}" r="8.8" fill="#657786" />
      <path d="M ${cx - 17} ${ay + boxSize - 3} c 2.4 -9 9.5 -14 17 -14 s 14.6 5 17 14" fill="#657786" />
    </g>`;
          }

          const textX = node.x + 78;
          const birthSvg = lifeSummary
            ? `<text x="${textX}" y="${node.y + 53}" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="11.5" fill="#5d5a52">${escapeXml(lifeSummary)}</text>`
            : '';
          const parentsY = lifeSummary ? node.y + 71 : node.y + 55;
          const parentsSvg = parentsText
            ? `<text x="${textX}" y="${parentsY}" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="11.5" fill="#77736a">${escapeXml(parentsText)}</text>`
            : '';

          return `
  <rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="16" fill="#ffffff" stroke="#1f1f1f" stroke-width="1.8" />${avatarSvg}
  <text x="${textX}" y="${node.y + 34}" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="14" font-weight="600" fill="#161616">${escapeXml(displayName)}</text>${birthSvg}${parentsSvg}`;
        })
        .join('');

      const defsBlock = clipDefs.length > 0 ? `<defs>${clipDefs.join('')}</defs>` : '';

      return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}">
  ${defsBlock}
  <rect x="${vbX}" y="${vbY}" width="${vbW}" height="${vbH}" fill="#faf9f6" />${edgeSvg}${nodeSvg}
</svg>`;
    }, [graph.peopleById, layout]);

    useImperativeHandle(ref, () => ({ fitToView, focusNode, buildExportSvg }), [
      fitToView,
      focusNode,
      buildExportSvg,
    ]);

    useEffect(() => {
      if (!hasAutoFittedRef.current && Object.keys(layout.nodes).length > 0) {
        hasAutoFittedRef.current = true;
        fitToView();
      }
    }, [fitToView, layout.nodes]);

    const singleSelectedId =
      selectedIds.size === 1 ? Array.from(selectedIds)[0] : null;

    const relatedIds = new Set<string>();
    if (singleSelectedId) {
      for (const edge of layout.edges) {
        if (edge.memberIds.includes(singleSelectedId)) {
          for (const m of edge.memberIds) relatedIds.add(m);
        }
      }
    }

    const ambiguousPersonIds = new Set<string>(
      graph.ambiguities.map((a: Ambiguity) => a.personId),
    );

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.09 : 0.92;

        setTransform((prev) => {
          const nextScale = Math.min(2.2, Math.max(0.2, prev.scale * factor));
          const ratio = nextScale / prev.scale;
          return {
            scale: nextScale,
            x: mouseX - (mouseX - prev.x) * ratio,
            y: mouseY - (mouseY - prev.y) * ratio,
          };
        });
      };
      el.addEventListener('wheel', onWheel, { passive: false });
      return () => el.removeEventListener('wheel', onWheel);
    }, []);

    const handleCardDragStart = useCallback(
      (id: string) => {
        if (selectedIds.has(id) && selectedIds.size > 1) {
          setDraggingIds(new Set(selectedIds));
        } else {
          setDraggingIds(new Set([id]));
        }
      },
      [selectedIds],
    );

    const handleCardDragMove = useCallback((dx: number, dy: number) => {
      if (!stageRef.current) return;
      stageRef.current.style.setProperty('--drag-dx', `${dx}px`);
      stageRef.current.style.setProperty('--drag-dy', `${dy}px`);
    }, []);

    const handleCardDragEnd = useCallback(
      (id: string, dx: number, dy: number) => {
        if (stageRef.current) {
          stageRef.current.style.removeProperty('--drag-dx');
          stageRef.current.style.removeProperty('--drag-dy');
        }
        const moved =
          selectedIds.has(id) && selectedIds.size > 1
            ? Array.from(selectedIds)
            : [id];
        setDraggingIds(new Set());
        if (dx !== 0 || dy !== 0) {
          onMovePeople(moved, dx, dy);
        }
      },
      [onMovePeople, selectedIds],
    );

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      const el = containerRef.current;
      if (!el) return;
      e.currentTarget.setPointerCapture(e.pointerId);

      if (selectionMode || e.shiftKey) {
        const rect = el.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        setMarquee({
          startX: x,
          startY: y,
          curX: x,
          curY: y,
          additive: e.shiftKey,
        });
        return;
      }

      panRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: transform.x,
        origY: transform.y,
        moved: false,
      };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (marquee && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setMarquee((prev) =>
          prev
            ? {
                ...prev,
                curX: e.clientX - rect.left,
                curY: e.clientY - rect.top,
              }
            : null,
        );
        return;
      }

      const pan = panRef.current;
      if (!pan) return;
      const dx = e.clientX - pan.startX;
      const dy = e.clientY - pan.startY;
      if (!pan.moved && Math.hypot(dx, dy) > 4) pan.moved = true;
      if (pan.moved) {
        setTransform((prev) => ({
          ...prev,
          x: pan.origX + dx,
          y: pan.origY + dy,
        }));
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      if (marquee) {
        const leftPx = Math.min(marquee.startX, marquee.curX);
        const rightPx = Math.max(marquee.startX, marquee.curX);
        const topPx = Math.min(marquee.startY, marquee.curY);
        const bottomPx = Math.max(marquee.startY, marquee.curY);

        if (rightPx - leftPx > 6 && bottomPx - topPx > 6) {
          const wLeft = (leftPx - transform.x) / transform.scale;
          const wRight = (rightPx - transform.x) / transform.scale;
          const wTop = (topPx - transform.y) / transform.scale;
          const wBottom = (bottomPx - transform.y) / transform.scale;

          const hitIds = Object.values(layout.nodes)
            .filter(
              (n) =>
                n.x < wRight &&
                n.x + n.width > wLeft &&
                n.y < wBottom &&
                n.y + n.height > wTop,
            )
            .map((n) => n.id);
          onMarqueeSelect(hitIds, marquee.additive);
        } else if (!marquee.additive) {
          onSelectPerson(null);
        }
        setMarquee(null);
        return;
      }

      const pan = panRef.current;
      if (!pan) return;
      panRef.current = null;
      if (!pan.moved) {
        onSelectPerson(null);
      }
    };

    const zoomBy = (factor: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      setTransform((prev) => {
        const nextScale = Math.min(2.2, Math.max(0.2, prev.scale * factor));
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
        };
      });
    };

    const hasKinship = Boolean(kinshipPathNodeIds && kinshipPathNodeIds.size > 0);
    const isMulti = selectedIds.size > 1;

    return (
      <div
        ref={containerRef}
        className={`tree-canvas ${selectionMode ? 'is-selection-mode' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <div
          ref={stageRef}
          className="canvas-stage"
          style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
          }}
        >
          <svg className="edges-layer" overflow="visible">
            {layout.edges.map((edge) => {
              const inKinship =
                hasKinship &&
                edge.memberIds.filter((id) => kinshipPathNodeIds!.has(id)).length >= 2;
              const isHighlighted =
                inKinship ||
                (!hasKinship &&
                  singleSelectedId !== null &&
                  edge.memberIds.includes(singleSelectedId));
              const isDimmed = hasKinship
                ? !inKinship
                : singleSelectedId !== null && !isHighlighted;
              return (
                <g
                  key={edge.id}
                  className={[
                    'edge-group',
                    `edge-${edge.kind}`,
                    isHighlighted ? 'is-highlighted' : '',
                    isDimmed ? 'is-dimmed' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <path d={edge.d} className="edge-path" />
                  <g transform={`translate(${edge.labelX}, ${edge.labelY})`}>
                    <rect
                      x={-24}
                      y={-9}
                      width={48}
                      height={16}
                      rx={4}
                      className="edge-label-bg"
                    />
                    <text y={3} textAnchor="middle" className="edge-label-text">
                      {edge.label}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          {Object.values(layout.nodes).map((node) => {
            const person = graph.peopleById[node.id];
            if (!person) return null;
            const isSel = selectedIds.has(node.id);
            return (
              <PersonCard
                key={node.id}
                person={person}
                node={node}
                selected={isSel && !isMulti}
                multiSelected={isSel && isMulti}
                related={relatedIds.has(node.id)}
                inKinshipPath={Boolean(kinshipPathNodeIds?.has(node.id))}
                isGroupDragging={draggingIds.has(node.id)}
                hasAmbiguity={ambiguousPersonIds.has(node.id)}
                hasChildren={Boolean(hasChildrenById[node.id])}
                collapsed={collapsedIds.has(node.id)}
                hiddenDescendantCount={hiddenCountByParent[node.id] ?? 0}
                scale={transform.scale}
                onSelect={onSelectPerson}
                onDragStart={handleCardDragStart}
                onDragMove={handleCardDragMove}
                onDragEnd={handleCardDragEnd}
                onToggleCollapse={onToggleCollapse}
              />
            );
          })}
        </div>

        {marquee && (
          <div
            className="marquee-box"
            style={{
              left: `${Math.min(marquee.startX, marquee.curX)}px`,
              top: `${Math.min(marquee.startY, marquee.curY)}px`,
              width: `${Math.abs(marquee.curX - marquee.startX)}px`,
              height: `${Math.abs(marquee.curY - marquee.startY)}px`,
            }}
          />
        )}

        <div
          className="canvas-legend"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="legend-item">
            <span className="legend-swatch swatch-spouse" />
            eş
          </span>
          <span className="legend-item">
            <span className="legend-swatch swatch-parent" />
            ebeveyn
          </span>
          <span className="legend-item">
            <span className="legend-swatch swatch-sibling" />
            kardeş
          </span>
        </div>

        <div
          className="canvas-controls"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button type="button" onClick={() => zoomBy(0.85)} title="Uzaklaştır">
            −
          </button>
          <span className="zoom-readout">%{Math.round(transform.scale * 100)}</span>
          <button type="button" onClick={() => zoomBy(1.18)} title="Yakınlaştır">
            +
          </button>
          <button type="button" onClick={fitToView}>
            Ortala
          </button>
          {collapsedIds.size > 0 && onExpandAll && (
            <button type="button" onClick={onExpandAll}>
              Tüm dalları aç
            </button>
          )}
          {hasManualPositions && (
            <button type="button" onClick={onResetPositions}>
              Düzeni sıfırla
            </button>
          )}
        </div>
      </div>
    );
  },
);
