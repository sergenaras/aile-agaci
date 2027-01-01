import type {
  LayoutNode,
  OrgDirection,
  OrgGraph,
  OrgLayoutEdge,
  OrgLayoutResult,
  OrgMember,
} from '../types';

export const ORG_CARD_W = 260;
export const ORG_CARD_H = 96;
const H_GAP = 40;
const V_GAP = 72;
const COMP_GAP = 100;

export function computeOrgLayout(
  members: OrgMember[],
  graph: OrgGraph,
  direction: OrgDirection = 'vertical',
): OrgLayoutResult {
  const nodes: Record<string, LayoutNode> = {};
  const edges: OrgLayoutEdge[] = [];

  if (members.length === 0) {
    return {
      nodes,
      edges,
      bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 },
    };
  }

  const isVert = direction === 'vertical';
  const slotStepPrimary = (isVert ? ORG_CARD_W : ORG_CARD_H) + H_GAP;
  const levelStep = (isVert ? ORG_CARD_H : ORG_CARD_W) + V_GAP;

  const spanCache = new Map<string, number>();
  const computeSubtreeSlots = (id: string): number => {
    if (spanCache.has(id)) return spanCache.get(id)!;
    const reports = graph.directReportsById[id] ?? [];
    if (reports.length === 0) {
      spanCache.set(id, 1);
      return 1;
    }
    const sum = reports.reduce((acc, r) => acc + computeSubtreeSlots(r), 0);
    spanCache.set(id, sum);
    return sum;
  };

  let globalCompOffset = 0;

  for (const compIds of graph.components) {
    const compSet = new Set(compIds);
    const roots = compIds.filter((id) => {
      const mgr = graph.managerById[id];
      return !mgr || !compSet.has(mgr);
    });

    const placeSubtree = (
      id: string,
      depth: number,
      startSlot: number,
    ): number => {
      const reports = (graph.directReportsById[id] ?? []).filter((r) =>
        compSet.has(r),
      );
      const totalSlots = computeSubtreeSlots(id);
      const centerSlot = startSlot + (totalSlots - 1) / 2;

      const primaryPx = globalCompOffset + centerSlot * slotStepPrimary;
      const depthPx = depth * levelStep;

      const member = graph.membersById[id];
      const autoX = isVert ? primaryPx : depthPx;
      const autoY = isVert ? depthPx : primaryPx;

      nodes[id] = {
        id,
        x: member.manualPos ? member.manualPos.x : Math.round(autoX),
        y: member.manualPos ? member.manualPos.y : Math.round(autoY),
        width: ORG_CARD_W,
        height: ORG_CARD_H,
        generation: depth,
      };

      let curSlot = startSlot;
      for (const rId of reports) {
        const used = placeSubtree(rId, depth + 1, curSlot);
        curSlot += used;
      }
      return totalSlots;
    };

    let compSlots = 0;
    for (const rootId of roots) {
      compSlots += placeSubtree(rootId, 0, compSlots);
    }

    globalCompOffset += compSlots * slotStepPrimary + COMP_GAP;
  }

  // Direct reporting edges (solid orthogonal bus bar)
  for (const m of members) {
    const reports = (graph.directReportsById[m.id] ?? []).filter((rid) =>
      Boolean(nodes[rid]),
    );
    const mgrNode = nodes[m.id];
    if (!mgrNode || reports.length === 0) continue;

    const childNodes = reports.map((rid) => nodes[rid]);

    if (isVert) {
      childNodes.sort((a, b) => a.x - b.x);
      const ox = mgrNode.x + mgrNode.width / 2;
      const oy = mgrNode.y + mgrNode.height;
      const minChildTop = Math.min(...childNodes.map((c) => c.y));
      const busY = Math.max(oy + 22, minChildTop - 26);

      const parts: string[] = [];
      if (childNodes.length === 1) {
        const c = childNodes[0];
        const cx = c.x + c.width / 2;
        if (Math.abs(ox - cx) < 2) {
          parts.push(`M ${ox} ${oy} L ${cx} ${c.y}`);
        } else {
          parts.push(`M ${ox} ${oy} L ${ox} ${busY} L ${cx} ${busY} L ${cx} ${c.y}`);
        }
      } else {
        const firstX = childNodes[0].x + childNodes[0].width / 2;
        const lastX =
          childNodes[childNodes.length - 1].x +
          childNodes[childNodes.length - 1].width / 2;
        parts.push(`M ${ox} ${oy} L ${ox} ${busY}`);
        parts.push(`M ${Math.min(ox, firstX)} ${busY} L ${Math.max(ox, lastX)} ${busY}`);
        for (const c of childNodes) {
          const cx = c.x + c.width / 2;
          parts.push(`M ${cx} ${busY} L ${cx} ${c.y}`);
        }
      }

      edges.push({
        id: `dir:${m.id}`,
        kind: 'direct',
        d: parts.join(' '),
        memberIds: [m.id, ...reports],
      });
    } else {
      childNodes.sort((a, b) => a.y - b.y);
      const ox = mgrNode.x + mgrNode.width;
      const oy = mgrNode.y + mgrNode.height / 2;
      const minChildLeft = Math.min(...childNodes.map((c) => c.x));
      const busX = Math.max(ox + 22, minChildLeft - 26);

      const parts: string[] = [];
      if (childNodes.length === 1) {
        const c = childNodes[0];
        const cy = c.y + c.height / 2;
        if (Math.abs(oy - cy) < 2) {
          parts.push(`M ${ox} ${oy} L ${c.x} ${cy}`);
        } else {
          parts.push(`M ${ox} ${oy} L ${busX} ${oy} L ${busX} ${cy} L ${c.x} ${cy}`);
        }
      } else {
        const firstY = childNodes[0].y + childNodes[0].height / 2;
        const lastY =
          childNodes[childNodes.length - 1].y +
          childNodes[childNodes.length - 1].height / 2;
        parts.push(`M ${ox} ${oy} L ${busX} ${oy}`);
        parts.push(`M ${busX} ${Math.min(oy, firstY)} L ${busX} ${Math.max(oy, lastY)}`);
        for (const c of childNodes) {
          const cy = c.y + c.height / 2;
          parts.push(`M ${busX} ${cy} L ${c.x} ${cy}`);
        }
      }

      edges.push({
        id: `dir:${m.id}`,
        kind: 'direct',
        d: parts.join(' '),
        memberIds: [m.id, ...reports],
      });
    }
  }

  // Matrix reporting edges (curved dashed lines)
  for (const me of graph.matrixEdges) {
    const from = nodes[me.fromId];
    const to = nodes[me.toId];
    if (!from || !to) continue;

    const x1 = from.x + from.width / 2;
    const y1 = from.y + from.height / 2;
    const x2 = to.x + to.width / 2;
    const y2 = to.y + to.height / 2;

    // Anchor to nearest side borders
    const startX = x1 <= x2 ? from.x + from.width : from.x;
    const endX = x1 <= x2 ? to.x : to.x + to.width;
    const midX = (startX + endX) / 2;
    const ctrlY = Math.min(y1, y2) - 24;

    const d = `M ${startX} ${y1} Q ${midX} ${ctrlY} ${endX} ${y2}`;
    const labelX = (startX + 2 * midX + endX) / 4;
    const labelY = (y1 + 2 * ctrlY + y2) / 4 - 4;

    edges.push({
      id: me.id,
      kind: 'matrix',
      label: 'matris',
      d,
      labelX,
      labelY,
      memberIds: [me.fromId, me.toId],
    });
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of Object.values(nodes)) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }

  return {
    nodes,
    edges,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    },
  };
}
