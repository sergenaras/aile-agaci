import type {
  FamilyGraph,
  LayoutEdge,
  LayoutNode,
  LayoutResult,
  Person,
  SiblingGroup,
} from '../types';

export const CARD_W = 260;
export const CARD_H = 92;
const SPOUSE_GAP = 48;
const SIBLING_GAP = 64;
const UNIT_GAP = 92;
const ROW_GAP = 108;
const COMPONENT_GAP = 140;

interface RowBlock {
  ids: string[];
  parentPairKey: string | null;
}

function parentPairKey(motherId: string | null, fatherId: string | null): string | null {
  if (!motherId && !fatherId) return null;
  return `${motherId ?? ''}|${fatherId ?? ''}`;
}

function assignComponentGenerations(
  compIds: string[],
  graph: FamilyGraph,
): Record<string, number> {
  const compSet = new Set(compIds);
  const gen: Record<string, number> = {};
  for (const id of compIds) gen[id] = 0;

  const maxIter = compIds.length + 4;
  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;

    for (const id of compIds) {
      const link = graph.parentLinks[id];
      if (link.motherId && compSet.has(link.motherId)) {
        const next = gen[link.motherId] + 1;
        if (next > gen[id]) {
          gen[id] = next;
          changed = true;
        }
      }
      if (link.fatherId && compSet.has(link.fatherId)) {
        const next = gen[link.fatherId] + 1;
        if (next > gen[id]) {
          gen[id] = next;
          changed = true;
        }
      }
    }

    for (const sp of graph.spouseEdges) {
      if (compSet.has(sp.a) && compSet.has(sp.b)) {
        const target = Math.max(gen[sp.a], gen[sp.b]);
        if (gen[sp.a] !== target || gen[sp.b] !== target) {
          gen[sp.a] = target;
          gen[sp.b] = target;
          changed = true;
        }
      }
    }

    for (const sg of graph.siblingGroups) {
      if (!compSet.has(sg.memberIds[0])) continue;
      let target = 0;
      for (const m of sg.memberIds) target = Math.max(target, gen[m]);
      for (const m of sg.memberIds) {
        if (gen[m] !== target) {
          gen[m] = target;
          changed = true;
        }
      }
    }

    if (!changed) break;
  }

  let minGen = Infinity;
  for (const id of compIds) minGen = Math.min(minGen, gen[id]);
  if (Number.isFinite(minGen) && minGen !== 0) {
    for (const id of compIds) gen[id] -= minGen;
  }
  return gen;
}

function buildRowBlocks(
  rowIds: string[],
  graph: FamilyGraph,
  siblingGroupByMember: Record<string, SiblingGroup>,
  spousesById: Record<string, string[]>,
  prevRowCenterX: Record<string, number>,
): RowBlock[] {
  const rowSet = new Set(rowIds);
  const placed = new Set<string>();
  const blocks: RowBlock[] = [];

  const getParentCenter = (id: string): number | null => {
    const link = graph.parentLinks[id];
    const xs: number[] = [];
    if (link.motherId && prevRowCenterX[link.motherId] !== undefined) {
      xs.push(prevRowCenterX[link.motherId]);
    }
    if (link.fatherId && prevRowCenterX[link.fatherId] !== undefined) {
      xs.push(prevRowCenterX[link.fatherId]);
    }
    if (xs.length === 0) return null;
    return xs.reduce((a, b) => a + b, 0) / xs.length;
  };

  // Helper to get siblings in the same row not yet placed
  const unplacedSiblings = (id: string): string[] => {
    const sg = siblingGroupByMember[id];
    if (!sg) return [];
    return sg.memberIds.filter((m) => m !== id && rowSet.has(m) && !placed.has(m));
  };

  // 1. Place couples first so left-sibling-group -> A -> B -> right-sibling-group stays natural
  for (const id of rowIds) {
    if (placed.has(id)) continue;
    const rowSpouses = (spousesById[id] ?? []).filter(
      (sid) => rowSet.has(sid) && !placed.has(sid),
    );
    if (rowSpouses.length === 0) continue;

    const partner = rowSpouses[0];
    placed.add(id);
    placed.add(partner);

    const leftSibs = unplacedSiblings(id);
    for (const s of leftSibs) placed.add(s);

    const rightSibs = unplacedSiblings(partner);
    for (const s of rightSibs) placed.add(s);

    // If any sibling in leftSibs/rightSibs also has a spouse in this row, attach them next to that sibling
    const expandWithSpouses = (list: string[], side: 'left' | 'right'): string[] => {
      const out: string[] = [];
      for (const s of list) {
        const sSpouses = (spousesById[s] ?? []).filter(
          (sid) => rowSet.has(sid) && !placed.has(sid),
        );
        for (const sp of sSpouses) placed.add(sp);
        if (side === 'left') {
          out.push(...sSpouses, s);
        } else {
          out.push(s, ...sSpouses);
        }
      }
      return out;
    };

    const chain = [
      ...expandWithSpouses(leftSibs, 'left'),
      id,
      partner,
      ...expandWithSpouses(rightSibs, 'right'),
    ];

    blocks.push({
      ids: chain,
      parentPairKey: null,
    });
  }

  // 2. Place remaining sibling groups or solo people
  for (const id of rowIds) {
    if (placed.has(id)) continue;
    const sg = siblingGroupByMember[id];
    const link = graph.parentLinks[id];
    if (sg) {
      const members = sg.memberIds.filter((m) => rowSet.has(m) && !placed.has(m));
      for (const m of members) placed.add(m);
      blocks.push({
        ids: members,
        parentPairKey: parentPairKey(link.motherId, link.fatherId),
      });
    } else {
      placed.add(id);
      blocks.push({
        ids: [id],
        parentPairKey: parentPairKey(link.motherId, link.fatherId),
      });
    }
  }

  // Sort blocks by parent center X if available (stable sort)
  blocks.sort((a, b) => {
    const aCenters = a.ids
      .map(getParentCenter)
      .filter((v): v is number => v !== null);
    const bCenters = b.ids
      .map(getParentCenter)
      .filter((v): v is number => v !== null);
    if (aCenters.length === 0 && bCenters.length === 0) return 0;
    if (aCenters.length === 0) return 1;
    if (bCenters.length === 0) return -1;
    const aAvg = aCenters.reduce((s, v) => s + v, 0) / aCenters.length;
    const bAvg = bCenters.reduce((s, v) => s + v, 0) / bCenters.length;
    return aAvg - bAvg;
  });

  return blocks;
}

export function computeFamilyLayout(
  people: Person[],
  graph: FamilyGraph,
): LayoutResult {
  const nodes: Record<string, LayoutNode> = {};
  const edges: LayoutEdge[] = [];

  if (people.length === 0) {
    return {
      nodes,
      edges,
      bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 },
    };
  }

  const siblingGroupByMember: Record<string, SiblingGroup> = {};
  for (const sg of graph.siblingGroups) {
    for (const m of sg.memberIds) {
      siblingGroupByMember[m] = sg;
    }
  }

  const spousesById: Record<string, string[]> = {};
  const spousePairSet = new Set<string>();
  for (const p of people) spousesById[p.id] = [];
  for (const sp of graph.spouseEdges) {
    spousesById[sp.a]?.push(sp.b);
    spousesById[sp.b]?.push(sp.a);
    spousePairSet.add(sp.a < sp.b ? `${sp.a}|${sp.b}` : `${sp.b}|${sp.a}`);
  }

  const areSpouses = (a: string, b: string) =>
    spousePairSet.has(a < b ? `${a}|${b}` : `${b}|${a}`);

  let componentOffsetX = 0;

  for (const compIds of graph.components) {
    const genMap = assignComponentGenerations(compIds, graph);
    let maxGen = 0;
    for (const id of compIds) maxGen = Math.max(maxGen, genMap[id]);

    const rows: string[][] = Array.from({ length: maxGen + 1 }, () => []);
    for (const id of compIds) {
      rows[genMap[id]].push(id);
    }

    const compNodes: Record<string, LayoutNode> = {};
    const rowBlocksList: RowBlock[][] = [];
    const prevCenterX: Record<string, number> = {};

    for (let g = 0; g <= maxGen; g++) {
      const blocks = buildRowBlocks(
        rows[g],
        graph,
        siblingGroupByMember,
        spousesById,
        prevCenterX,
      );
      rowBlocksList.push(blocks);

      let cursorX = 0;
      const y = g * (CARD_H + ROW_GAP);

      for (let bi = 0; bi < blocks.length; bi++) {
        const block = blocks[bi];
        if (bi > 0) cursorX += UNIT_GAP;

        for (let ii = 0; ii < block.ids.length; ii++) {
          const id = block.ids[ii];
          if (ii > 0) {
            const prevId = block.ids[ii - 1];
            cursorX += areSpouses(prevId, id) ? SPOUSE_GAP : SIBLING_GAP;
          }
          compNodes[id] = {
            id,
            x: cursorX,
            y,
            width: CARD_W,
            height: CARD_H,
            generation: g,
          };
          prevCenterX[id] = cursorX + CARD_W / 2;
          cursorX += CARD_W;
        }
      }
    }

    // Helper to shift a node and everything to its right in the same row to preserve order & avoid overlap
    const shiftRowFrom = (g: number, startId: string, delta: number) => {
      if (Math.abs(delta) < 0.5) return;
      const blocks = rowBlocksList[g];
      const flat = blocks.flatMap((b) => b.ids);
      const startIdx = flat.indexOf(startId);
      if (startIdx === -1) return;

      if (delta > 0) {
        for (let i = startIdx; i < flat.length; i++) {
          compNodes[flat[i]].x += delta;
        }
      } else {
        // Shift left only up to available slack before previous node
        const prevNode = startIdx > 0 ? compNodes[flat[startIdx - 1]] : null;
        const minAllowedX = prevNode
          ? prevNode.x +
            CARD_W +
            (areSpouses(flat[startIdx - 1], flat[startIdx])
              ? SPOUSE_GAP
              : SIBLING_GAP)
          : -Infinity;
        const actualDelta = Math.max(
          delta,
          minAllowedX - compNodes[flat[startIdx]].x,
        );
        if (actualDelta < -0.5) {
          for (let i = startIdx; i < flat.length; i++) {
            compNodes[flat[i]].x += actualDelta;
          }
        }
      }
    };

    // Alignment sweeps: top-down then bottom-up
    for (let pass = 0; pass < 2; pass++) {
      // Top-down: align child blocks under their parents
      for (let g = 1; g <= maxGen; g++) {
        for (const block of rowBlocksList[g]) {
          const sampleId = block.ids[0];
          const link = graph.parentLinks[sampleId];
          const pXs: number[] = [];
          if (link.motherId && compNodes[link.motherId]) {
            pXs.push(compNodes[link.motherId].x + CARD_W / 2);
          }
          if (link.fatherId && compNodes[link.fatherId]) {
            pXs.push(compNodes[link.fatherId].x + CARD_W / 2);
          }
          if (pXs.length === 0) continue;
          const targetMid = pXs.reduce((a, b) => a + b, 0) / pXs.length;
          const firstNode = compNodes[block.ids[0]];
          const lastNode = compNodes[block.ids[block.ids.length - 1]];
          const blockMid = (firstNode.x + lastNode.x + CARD_W) / 2;
          shiftRowFrom(g, block.ids[0], targetMid - blockMid);
        }
      }

      // Bottom-up: center parent couple over their children if children are wider
      for (let g = maxGen - 1; g >= 0; g--) {
        const flat = rowBlocksList[g].flatMap((b) => b.ids);
        for (let i = 0; i < flat.length; i++) {
          const id = flat[i];
          const nextId = flat[i + 1];
          const isPair = nextId && areSpouses(id, nextId);

          const children = compIds.filter((cid) => {
            const l = graph.parentLinks[cid];
            if (isPair) {
              return (
                (l.motherId === id && l.fatherId === nextId) ||
                (l.fatherId === id && l.motherId === nextId)
              );
            }
            return l.motherId === id || l.fatherId === id;
          });

          if (children.length === 0) continue;
          const minChildX = Math.min(...children.map((c) => compNodes[c].x));
          const maxChildX = Math.max(
            ...children.map((c) => compNodes[c].x + CARD_W),
          );
          const childrenMid = (minChildX + maxChildX) / 2;

          const curMid = isPair
            ? (compNodes[id].x + compNodes[nextId].x + CARD_W) / 2
            : compNodes[id].x + CARD_W / 2;

          const delta = childrenMid - curMid;
          if (delta > 0.5) {
            shiftRowFrom(g, id, delta);
          }
          if (isPair) i++;
        }
      }
    }

    // Normalize component minX to 0, then offset by componentOffsetX
    let compMinX = Infinity;
    let compMaxX = -Infinity;
    for (const id of compIds) {
      compMinX = Math.min(compMinX, compNodes[id].x);
      compMaxX = Math.max(compMaxX, compNodes[id].x + CARD_W);
    }

    for (const id of compIds) {
      const p = graph.peopleById[id];
      const baseX = compNodes[id].x - compMinX + componentOffsetX;
      const baseY = compNodes[id].y;
      nodes[id] = {
        ...compNodes[id],
        x: p.manualPos ? p.manualPos.x : baseX,
        y: p.manualPos ? p.manualPos.y : baseY,
      };
    }

    componentOffsetX += compMaxX - compMinX + COMPONENT_GAP;
  }

  // Generate Spouse ("eş") edges
  for (const sp of graph.spouseEdges) {
    const nA = nodes[sp.a];
    const nB = nodes[sp.b];
    if (!nA || !nB) continue;

    const left = nA.x <= nB.x ? nA : nB;
    const right = nA.x <= nB.x ? nB : nA;
    const y1 = left.y + left.height / 2;
    const y2 = right.y + right.height / 2;
    const x1 = left.x + left.width;
    const x2 = right.x;

    let d: string;
    let labelX: number;
    let labelY: number;

    if (Math.abs(y1 - y2) < 4 && x2 >= x1) {
      d = `M ${x1} ${y1} L ${x2} ${y2}`;
      labelX = (x1 + x2) / 2;
      labelY = y1 - 10;
    } else {
      const midX = (x1 + x2) / 2;
      d = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
      labelX = midX;
      labelY = (y1 + y2) / 2 - 10;
    }

    edges.push({
      id: sp.id,
      kind: 'spouse',
      label: 'eş',
      d,
      labelX,
      labelY,
      memberIds: [sp.a, sp.b],
    });
  }

  // Generate Sibling ("kardeş") edges
  for (const sg of graph.siblingGroups) {
    const sorted = [...sg.memberIds]
      .filter((id) => Boolean(nodes[id]))
      .sort((a, b) => nodes[a].x - nodes[b].x);

    for (let i = 0; i < sorted.length - 1; i++) {
      const aId = sorted[i];
      const bId = sorted[i + 1];
      const left = nodes[aId];
      const right = nodes[bId];

      // Check if any other card sits horizontally between left and right on the same row
      const hasInterveningCard = Object.values(nodes).some(
        (other) =>
          other.id !== left.id &&
          other.id !== right.id &&
          Math.abs(other.y - left.y) < CARD_H * 0.8 &&
          other.x + other.width > left.x + left.width &&
          other.x < right.x,
      );

      const x1 = left.x + left.width;
      const y1 = left.y + left.height / 2;
      const x2 = right.x;
      const y2 = right.y + right.height / 2;

      let d: string;
      let labelX: number;
      let labelY: number;

      if (!hasInterveningCard && Math.abs(y1 - y2) < 4 && x2 >= x1) {
        d = `M ${x1} ${y1} L ${x2} ${y2}`;
        labelX = (x1 + x2) / 2;
        labelY = y1 - 10;
      } else {
        const railY = Math.min(left.y, right.y) - 30;
        const cx1 = left.x + left.width / 2;
        const cx2 = right.x + right.width / 2;
        d = `M ${cx1} ${left.y} L ${cx1} ${railY} L ${cx2} ${railY} L ${cx2} ${right.y}`;
        labelX = (cx1 + cx2) / 2;
        labelY = railY - 8;
      }

      edges.push({
        id: `sib:${sg.key}:${aId}:${bId}`,
        kind: 'sibling',
        label: 'kardeş',
        d,
        labelX,
        labelY,
        memberIds: [aId, bId],
      });
    }
  }

  // Generate Parent ("ebeveyn") edges grouped by (motherId, fatherId)
  const parentGroups = new Map<
    string,
    { motherId: string | null; fatherId: string | null; childIds: string[] }
  >();

  for (const p of people) {
    const link = graph.parentLinks[p.id];
    const m = link.motherId && nodes[link.motherId] ? link.motherId : null;
    const f = link.fatherId && nodes[link.fatherId] ? link.fatherId : null;
    if (!m && !f) continue;
    const key = `${m ?? ''}|${f ?? ''}`;
    const existing = parentGroups.get(key);
    if (existing) {
      existing.childIds.push(p.id);
    } else {
      parentGroups.set(key, { motherId: m, fatherId: f, childIds: [p.id] });
    }
  }

  for (const [key, pg] of parentGroups.entries()) {
    const mNode = pg.motherId ? nodes[pg.motherId] : null;
    const fNode = pg.fatherId ? nodes[pg.fatherId] : null;
    const childNodes = pg.childIds
      .map((cid) => nodes[cid])
      .filter(Boolean)
      .sort((a, b) => a.x - b.x);
    if (childNodes.length === 0) continue;

    let originX: number;
    let originY: number;

    if (mNode && fNode) {
      const left = mNode.x <= fNode.x ? mNode : fNode;
      const right = mNode.x <= fNode.x ? fNode : mNode;
      originX = (left.x + left.width + right.x) / 2;
      originY = (left.y + left.height / 2 + right.y + right.height / 2) / 2;
    } else {
      const single = (mNode ?? fNode)!;
      originX = single.x + single.width / 2;
      originY = single.y + single.height;
    }

    const minChildTop = Math.min(...childNodes.map((c) => c.y));
    const busY = Math.max(originY + 28, minChildTop - 28);

    const parts: string[] = [];
    if (childNodes.length === 1) {
      const c = childNodes[0];
      const cx = c.x + c.width / 2;
      if (Math.abs(originX - cx) < 2) {
        parts.push(`M ${originX} ${originY} L ${cx} ${c.y}`);
      } else {
        parts.push(
          `M ${originX} ${originY} L ${originX} ${busY} L ${cx} ${busY} L ${cx} ${c.y}`,
        );
      }
    } else {
      const firstX = childNodes[0].x + childNodes[0].width / 2;
      const lastX =
        childNodes[childNodes.length - 1].x +
        childNodes[childNodes.length - 1].width / 2;
      const barMinX = Math.min(originX, firstX);
      const barMaxX = Math.max(originX, lastX);

      parts.push(`M ${originX} ${originY} L ${originX} ${busY}`);
      parts.push(`M ${barMinX} ${busY} L ${barMaxX} ${busY}`);
      for (const c of childNodes) {
        const cx = c.x + c.width / 2;
        parts.push(`M ${cx} ${busY} L ${cx} ${c.y}`);
      }
    }

    const parentIds = [pg.motherId, pg.fatherId].filter(
      (id): id is string => Boolean(id),
    );

    const parentBottomY = Math.max(
      mNode ? mNode.y + mNode.height : 0,
      fNode ? fNode.y + fNode.height : 0,
    );
    const stemLabelY =
      busY > parentBottomY + 20
        ? (parentBottomY + busY) / 2
        : Math.max(originY + 24, busY - 12);

    edges.push({
      id: `par:${key}`,
      kind: 'parent',
      label: 'ebeveyn',
      d: parts.join(' '),
      labelX: originX + 32,
      labelY: stemLabelY,
      memberIds: [...parentIds, ...pg.childIds],
    });
  }

  // Compute overall bounds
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
