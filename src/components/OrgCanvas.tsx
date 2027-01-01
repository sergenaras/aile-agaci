import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { fullName, normTr } from '../engine/normalize';
import { getDepartmentColor } from '../org/departments';
import type { OrgDirection, OrgGraph, OrgLayoutResult } from '../types';
import { OrgCard } from './OrgCard';
import type { TreeCanvasHandle } from './TreeCanvas';

interface OrgCanvasProps {
  layout: OrgLayoutResult;
  graph: OrgGraph;
  allMembersCountByDept: Array<{ name: string; count: number; color: string }>;
  departmentFilter: string | null;
  direction: OrgDirection;
  showMatrix: boolean;
  selectedIds: Set<string>;
  selectionMode: boolean;
  hasReportsById: Record<string, boolean>;
  collapsedIds: Set<string>;
  hiddenCountByManager: Record<string, number>;
  hasManualPositions: boolean;
  onSelectMember: (id: string | null, additive?: boolean) => void;
  onMarqueeSelect: (ids: string[], additive: boolean) => void;
  onMoveMembers: (ids: string[], dx: number, dy: number) => void;
  onResetPositions: () => void;
  onToggleCollapse: (id: string) => void;
  onExpandAll: () => void;
  onToggleDirection: () => void;
  onToggleMatrix: () => void;
  onSetDepartmentFilter: (dept: string | null) => void;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const OrgCanvas = React.forwardRef<TreeCanvasHandle, OrgCanvasProps>(
  (
    {
      layout,
      graph,
      allMembersCountByDept,
      departmentFilter,
      direction,
      showMatrix,
      selectedIds,
      selectionMode,
      hasReportsById,
      collapsedIds,
      hiddenCountByManager,
      hasManualPositions,
      onSelectMember,
      onMarqueeSelect,
      onMoveMembers,
      onResetPositions,
      onToggleCollapse,
      onExpandAll,
      onToggleDirection,
      onToggleMatrix,
      onSetDepartmentFilter,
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

    const visibleEdges = useMemo(
      () =>
        showMatrix
          ? layout.edges
          : layout.edges.filter((e) => e.kind !== 'matrix'),
      [layout.edges, showMatrix],
    );

    const buildExportSvg = useCallback(() => {
      const pad = 48;
      const { minX, minY, width, height } = layout.bounds;
      const vbX = minX - pad;
      const vbY = minY - pad;
      const vbW = Math.max(400, width + pad * 2);
      const vbH = Math.max(300, height + pad * 2);

      const edgeSvg = visibleEdges
        .map((edge) => {
          const isMat = edge.kind === 'matrix';
          const color = isMat ? '#7c3aed' : '#374151';
          const dash = isMat ? ' stroke-dasharray="6 4"' : '';
          const label =
            isMat && edge.label && edge.labelX !== undefined && edge.labelY !== undefined
              ? `<rect x="${edge.labelX - 24}" y="${edge.labelY - 9}" width="48" height="16" rx="4" fill="#faf9f6" />
                 <text x="${edge.labelX}" y="${edge.labelY + 3}" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="11" font-weight="500" fill="${color}">${escapeXml(edge.label)}</text>`
              : '';
          return `<path d="${escapeXml(edge.d)}" fill="none" stroke="${color}" stroke-width="1.8"${dash} stroke-linecap="round" stroke-linejoin="round" />${label}`;
        })
        .join('');

      const clipDefs: string[] = [];
      const nodeSvg = Object.values(layout.nodes)
        .map((node) => {
          const m = graph.membersById[node.id];
          if (!m) return '';
          const displayName = m.acikPozisyon
            ? fullName(m) || 'Açık Pozisyon'
            : fullName(m) || 'İsimsiz';
          const deptColor = getDepartmentColor(m.departman);
          const totalReports = graph.totalReportsById[m.id] ?? 0;
          const sub = [m.departman, totalReports > 0 ? `${totalReports} kişi` : '']
            .filter(Boolean)
            .join(' · ');

          const boxSize = 50;
          const ax = node.x + 14;
          const ay = node.y + (node.height - boxSize) / 2;
          const clipId = `org-clip-${escapeXml(m.id)}`;
          clipDefs.push(`<clipPath id="${clipId}"><rect x="${ax}" y="${ay}" width="${boxSize}" height="${boxSize}" rx="8" /></clipPath>`);

          const avatarSvg = m.foto
            ? `<image href="${escapeXml(m.foto)}" x="${ax}" y="${ay}" width="${boxSize}" height="${boxSize}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice" />`
            : `<g clip-path="url(#${clipId})">
                 <rect x="${ax}" y="${ay}" width="${boxSize}" height="${boxSize}" fill="#cfd9de" />
                 <circle cx="${ax + boxSize / 2}" cy="${ay + boxSize / 2 - 6}" r="8.5" fill="#657786" />
                 <path d="M ${ax + 8} ${ay + boxSize - 3} c 2.4 -9 9.5 -14 17 -14 s 14.6 5 17 14" fill="#657786" />
               </g>`;

          const textX = node.x + 76;
          return `
  <rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="14" fill="${m.acikPozisyon ? '#fafaf9' : '#ffffff'}" stroke="#1f1f1f" stroke-width="1.6"${m.acikPozisyon ? ' stroke-dasharray="5 3"' : ''} />
  <rect x="${node.x}" y="${node.y + 8}" width="4" height="${node.height - 16}" rx="2" fill="${deptColor}" />
  ${avatarSvg}
  <text x="${textX}" y="${node.y + 34}" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="14" font-weight="600" fill="#161616">${escapeXml(displayName)}</text>
  <text x="${textX}" y="${node.y + 53}" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="12" fill="#4a4842">${escapeXml(m.unvan || '')}</text>
  <text x="${textX}" y="${node.y + 72}" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="11.5" fill="#77736a">${escapeXml(sub)}</text>`;
        })
        .join('');

      const defsBlock = clipDefs.length > 0 ? `<defs>${clipDefs.join('')}</defs>` : '';
      return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}">
  ${defsBlock}
  <rect x="${vbX}" y="${vbY}" width="${vbW}" height="${vbH}" fill="#faf9f6" />${edgeSvg}${nodeSvg}
</svg>`;
    }, [graph.membersById, graph.totalReportsById, layout.bounds, layout.nodes, visibleEdges]);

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

    const singleSelectedId =
      selectedIds.size === 1 ? Array.from(selectedIds)[0] : null;

    const relatedIds = new Set<string>();
    if (singleSelectedId) {
      for (const edge of visibleEdges) {
        if (edge.memberIds.includes(singleSelectedId)) {
          for (const m of edge.memberIds) relatedIds.add(m);
        }
      }
    }

    const ambiguousIds = new Set(graph.ambiguities.map((a) => a.memberId));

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
          onMoveMembers(moved, dx, dy);
        }
      },
      [onMoveMembers, selectedIds],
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
        setMarquee({ startX: x, startY: y, curX: x, curY: y, additive: e.shiftKey });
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
            ? { ...prev, curX: e.clientX - rect.left, curY: e.clientY - rect.top }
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
        setTransform((prev) => ({ ...prev, x: pan.origX + dx, y: pan.origY + dy }));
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
          onSelectMember(null);
        }
        setMarquee(null);
        return;
      }

      const pan = panRef.current;
      if (!pan) return;
      panRef.current = null;
      if (!pan.moved) onSelectMember(null);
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

    const isMulti = selectedIds.size > 1;

    return (
      <div
        ref={containerRef}
        className={`tree-canvas ${selectionMode ? 'is-selection-mode' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        {allMembersCountByDept.length > 0 && (
          <div
            className="dept-filter-bar"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={`dept-chip ${departmentFilter === null ? 'active' : ''}`}
              onClick={() => onSetDepartmentFilter(null)}
            >
              Tümü
            </button>
            {allMembersCountByDept.map((d) => (
              <button
                key={d.name}
                type="button"
                className={`dept-chip ${departmentFilter === d.name ? 'active' : ''}`}
                onClick={() =>
                  onSetDepartmentFilter(departmentFilter === d.name ? null : d.name)
                }
              >
                <span className="dept-dot" style={{ backgroundColor: d.color }} />
                {d.name} ({d.count})
              </button>
            ))}
          </div>
        )}

        <div
          ref={stageRef}
          className="canvas-stage"
          style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
          }}
        >
          <svg className="edges-layer" overflow="visible">
            {visibleEdges.map((edge) => {
              const isHighlighted =
                singleSelectedId !== null && edge.memberIds.includes(singleSelectedId);
              const isDimmed = singleSelectedId !== null && !isHighlighted;
              return (
                <g
                  key={edge.id}
                  className={[
                    'edge-group',
                    edge.kind === 'matrix' ? 'edge-org-matrix' : 'edge-org-direct',
                    isHighlighted ? 'is-highlighted' : '',
                    isDimmed ? 'is-dimmed' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <path d={edge.d} className="edge-path" />
                  {edge.label && edge.labelX !== undefined && edge.labelY !== undefined && (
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
                  )}
                </g>
              );
            })}
          </svg>

          {Object.values(layout.nodes).map((node) => {
            const member = graph.membersById[node.id];
            if (!member) return null;
            const isSel = selectedIds.has(node.id);
            const dimmed =
              departmentFilter !== null &&
              normTr(member.departman) !== normTr(departmentFilter);
            return (
              <OrgCard
                key={node.id}
                member={member}
                node={node}
                totalReports={graph.totalReportsById[node.id] ?? 0}
                selected={isSel && !isMulti}
                multiSelected={isSel && isMulti}
                related={relatedIds.has(node.id)}
                dimmedByFilter={dimmed}
                isGroupDragging={draggingIds.has(node.id)}
                hasAmbiguity={ambiguousIds.has(node.id)}
                hasReports={Boolean(hasReportsById[node.id])}
                collapsed={collapsedIds.has(node.id)}
                hiddenDescendantCount={hiddenCountByManager[node.id] ?? 0}
                scale={transform.scale}
                onSelect={onSelectMember}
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
            <span className="legend-swatch swatch-org-direct" />
            doğrudan
          </span>
          <span className="legend-item">
            <span className="legend-swatch swatch-org-matrix" />
            matris
          </span>
        </div>

        <div
          className="canvas-controls"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button type="button" onClick={onToggleDirection}>
            {direction === 'vertical' ? 'Yatay' : 'Dikey'}
          </button>
          <button type="button" onClick={onToggleMatrix}>
            {showMatrix ? 'Matrisi gizle' : 'Matrisi göster'}
          </button>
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
          {collapsedIds.size > 0 && (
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
