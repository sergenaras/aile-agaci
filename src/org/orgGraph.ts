import { fullName, normTr } from '../engine/normalize';
import type {
  OrgAmbiguity,
  OrgGraph,
  OrgMatrixEdge,
  OrgMember,
} from '../types';

function matchesManager(member: OrgMember, query: string): boolean {
  const q = normTr(query);
  if (!q) return false;
  if (normTr(fullName(member)) === q) return true;
  if (normTr(member.isim) === q) return true;
  if (normTr(member.unvan) === q) return true;
  return false;
}

export function computeOrgGraph(members: OrgMember[]): OrgGraph {
  const membersById: Record<string, OrgMember> = {};
  for (const m of members) membersById[m.id] = m;

  const managerById: Record<string, string | null> = {};
  const ambiguities: OrgAmbiguity[] = [];

  for (const m of members) {
    if (m.yoneticiId && m.yoneticiId !== m.id && membersById[m.yoneticiId]) {
      managerById[m.id] = m.yoneticiId;
      continue;
    }

    const q = normTr(m.yonetici);
    if (!q) {
      managerById[m.id] = null;
      continue;
    }

    const candidates = members.filter(
      (cand) => cand.id !== m.id && matchesManager(cand, q),
    );
    if (candidates.length === 0) {
      managerById[m.id] = null;
    } else if (candidates.length === 1) {
      managerById[m.id] = candidates[0].id;
    } else {
      // Prefer same department when ambiguous
      const sameDept = candidates.find(
        (c) => normTr(c.departman) === normTr(m.departman),
      );
      managerById[m.id] = (sameDept ?? candidates[0]).id;
      ambiguities.push({
        memberId: m.id,
        query: m.yonetici,
        candidateIds: candidates.map((c) => c.id),
      });
    }
  }

  // Cycle guard: break reporting cycles
  for (const m of members) {
    const seen = new Set<string>([m.id]);
    let curr = managerById[m.id];
    while (curr) {
      if (seen.has(curr)) {
        managerById[m.id] = null;
        break;
      }
      seen.add(curr);
      curr = managerById[curr];
    }
  }

  const directReportsById: Record<string, string[]> = {};
  for (const m of members) directReportsById[m.id] = [];
  for (const m of members) {
    const mgr = managerById[m.id];
    if (mgr && directReportsById[mgr]) {
      directReportsById[mgr].push(m.id);
    }
  }

  const totalReportsById: Record<string, number> = {};
  const countReports = (id: string): number => {
    if (totalReportsById[id] !== undefined) return totalReportsById[id];
    let total = 0;
    for (const rid of directReportsById[id] ?? []) {
      total += 1 + countReports(rid);
    }
    totalReportsById[id] = total;
    return total;
  };
  for (const m of members) countReports(m.id);

  // Matrix edges
  const matrixEdges: OrgMatrixEdge[] = [];
  const seenMatrix = new Set<string>();
  for (const m of members) {
    for (const mgrId of m.matrisYoneticiIds ?? []) {
      if (
        mgrId !== m.id &&
        mgrId !== managerById[m.id] &&
        membersById[mgrId]
      ) {
        const key = `${mgrId}->${m.id}`;
        if (!seenMatrix.has(key)) {
          seenMatrix.add(key);
          matrixEdges.push({ id: `mat:${key}`, fromId: mgrId, toId: m.id });
        }
      }
    }
  }

  // Connected components (via direct + matrix links)
  const adj: Record<string, Set<string>> = {};
  for (const m of members) adj[m.id] = new Set();
  for (const m of members) {
    const mgr = managerById[m.id];
    if (mgr) {
      adj[m.id].add(mgr);
      adj[mgr].add(m.id);
    }
  }
  for (const me of matrixEdges) {
    adj[me.fromId]?.add(me.toId);
    adj[me.toId]?.add(me.fromId);
  }

  const visited = new Set<string>();
  const components: string[][] = [];
  for (const m of members) {
    if (visited.has(m.id)) continue;
    const comp: string[] = [];
    const q = [m.id];
    visited.add(m.id);
    while (q.length > 0) {
      const curr = q.shift()!;
      comp.push(curr);
      for (const next of adj[curr]) {
        if (!visited.has(next)) {
          visited.add(next);
          q.push(next);
        }
      }
    }
    components.push(comp);
  }

  return {
    membersById,
    managerById,
    directReportsById,
    totalReportsById,
    matrixEdges,
    ambiguities,
    components,
  };
}

export function computeVisibleOrgMembers(
  members: OrgMember[],
  graph: OrgGraph,
  focusId: string | null,
  collapsedIds: Set<string>,
): {
  visibleMembers: OrgMember[];
  hiddenCountByManager: Record<string, number>;
  hasReportsById: Record<string, boolean>;
} {
  const hasReportsById: Record<string, boolean> = {};
  for (const m of members) {
    hasReportsById[m.id] = (graph.directReportsById[m.id]?.length ?? 0) > 0;
  }

  let includedIds = new Set<string>(members.map((m) => m.id));

  if (focusId && graph.membersById[focusId]) {
    const focused = new Set<string>([focusId]);
    // Peers (same direct manager)
    const mgr = graph.managerById[focusId];
    if (mgr) {
      for (const peerId of graph.directReportsById[mgr] ?? []) {
        focused.add(peerId);
      }
    }
    // Upward reporting chain
    let curr = mgr;
    while (curr && !focused.has(curr)) {
      focused.add(curr);
      curr = graph.managerById[curr];
    }
    includedIds = focused;
  }

  const hiddenByCollapse = new Set<string>();
  const hiddenCountByManager: Record<string, number> = {};

  for (const mid of collapsedIds) {
    if (!includedIds.has(mid)) continue;
    const desc = new Set<string>();
    const q = [...(graph.directReportsById[mid] ?? [])];
    while (q.length > 0) {
      const curr = q.shift()!;
      if (!includedIds.has(curr) || desc.has(curr)) continue;
      desc.add(curr);
      for (const childId of graph.directReportsById[curr] ?? []) {
        q.push(childId);
      }
    }
    if (desc.size > 0) {
      hiddenCountByManager[mid] = desc.size;
      for (const id of desc) hiddenByCollapse.add(id);
    }
  }

  const visibleMembers = members.filter(
    (m) => includedIds.has(m.id) && !hiddenByCollapse.has(m.id),
  );

  return { visibleMembers, hiddenCountByManager, hasReportsById };
}
