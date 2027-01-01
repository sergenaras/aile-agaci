import type { LayoutNode } from '../types';

export type PositionMap = Record<string, { x: number; y: number }>;

function getActiveNodes(
  ids: string[],
  nodes: Record<string, LayoutNode>,
): LayoutNode[] {
  return ids.map((id) => nodes[id]).filter((n): n is LayoutNode => Boolean(n));
}

export function alignRow(
  ids: string[],
  nodes: Record<string, LayoutNode>,
): PositionMap {
  const list = getActiveNodes(ids, nodes);
  if (list.length < 2) return {};
  const avgY = Math.round(list.reduce((s, n) => s + n.y, 0) / list.length);
  const out: PositionMap = {};
  for (const n of list) {
    out[n.id] = { x: n.x, y: avgY };
  }
  return out;
}

export function alignColumn(
  ids: string[],
  nodes: Record<string, LayoutNode>,
): PositionMap {
  const list = getActiveNodes(ids, nodes);
  if (list.length < 2) return {};
  const avgX = Math.round(list.reduce((s, n) => s + n.x, 0) / list.length);
  const out: PositionMap = {};
  for (const n of list) {
    out[n.id] = { x: avgX, y: n.y };
  }
  return out;
}

export function spaceHorizontally(
  ids: string[],
  nodes: Record<string, LayoutNode>,
  gapPx: number,
): PositionMap {
  const list = getActiveNodes(ids, nodes).sort((a, b) => a.x - b.x);
  if (list.length < 2) return {};
  const gap = Math.max(0, Math.round(gapPx));
  const out: PositionMap = {};
  let cursorX = list[0].x;
  for (const n of list) {
    out[n.id] = { x: Math.round(cursorX), y: n.y };
    cursorX += n.width + gap;
  }
  return out;
}

export function spaceVertically(
  ids: string[],
  nodes: Record<string, LayoutNode>,
  gapPx: number,
): PositionMap {
  const list = getActiveNodes(ids, nodes).sort((a, b) => a.y - b.y);
  if (list.length < 2) return {};
  const gap = Math.max(0, Math.round(gapPx));
  const out: PositionMap = {};
  let cursorY = list[0].y;
  for (const n of list) {
    out[n.id] = { x: n.x, y: Math.round(cursorY) };
    cursorY += n.height + gap;
  }
  return out;
}

export function distributeHorizontally(
  ids: string[],
  nodes: Record<string, LayoutNode>,
): PositionMap {
  const list = getActiveNodes(ids, nodes).sort((a, b) => a.x - b.x);
  if (list.length < 3) return {};
  const first = list[0];
  const last = list[list.length - 1];
  const totalInnerWidths = list
    .slice(1, -1)
    .reduce((s, n) => s + n.width, 0);
  const availableSpan = last.x - (first.x + first.width) - totalInnerWidths;
  const gap = availableSpan / (list.length - 1);

  const out: PositionMap = {};
  let cursorX = first.x;
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    if (i === 0) {
      out[n.id] = { x: n.x, y: n.y };
      cursorX = n.x + n.width + gap;
    } else if (i === list.length - 1) {
      out[n.id] = { x: n.x, y: n.y };
    } else {
      out[n.id] = { x: Math.round(cursorX), y: n.y };
      cursorX += n.width + gap;
    }
  }
  return out;
}

export function distributeVertically(
  ids: string[],
  nodes: Record<string, LayoutNode>,
): PositionMap {
  const list = getActiveNodes(ids, nodes).sort((a, b) => a.y - b.y);
  if (list.length < 3) return {};
  const first = list[0];
  const last = list[list.length - 1];
  const totalInnerHeights = list
    .slice(1, -1)
    .reduce((s, n) => s + n.height, 0);
  const availableSpan = last.y - (first.y + first.height) - totalInnerHeights;
  const gap = availableSpan / (list.length - 1);

  const out: PositionMap = {};
  let cursorY = first.y;
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    if (i === 0) {
      out[n.id] = { x: n.x, y: n.y };
      cursorY = n.y + n.height + gap;
    } else if (i === list.length - 1) {
      out[n.id] = { x: n.x, y: n.y };
    } else {
      out[n.id] = { x: n.x, y: Math.round(cursorY) };
      cursorY += n.height + gap;
    }
  }
  return out;
}
