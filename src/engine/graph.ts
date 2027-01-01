import type {
  Ambiguity,
  FamilyGraph,
  ParentLink,
  Person,
  SiblingGroup,
  SpouseEdge,
} from '../types';
import { matchesName, normTr } from './normalize';

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function computeFamilyGraph(people: Person[]): FamilyGraph {
  const peopleById: Record<string, Person> = {};
  for (const p of people) {
    peopleById[p.id] = p;
  }

  // Track explicit spouse pairs first for disambiguation scoring
  const explicitSpouseSet = new Set<string>();
  for (const p of people) {
    for (const sid of p.esIds ?? []) {
      if (sid !== p.id && peopleById[sid]) {
        explicitSpouseSet.add(pairKey(p.id, sid));
      }
    }
  }

  // First pass: find candidate matches for anne and baba
  const motherCandidates: Record<string, string[]> = {};
  const fatherCandidates: Record<string, string[]> = {};

  for (const p of people) {
    if (p.anneId && p.anneId !== p.id && peopleById[p.anneId]) {
      motherCandidates[p.id] = [p.anneId];
    } else if (normTr(p.anne)) {
      motherCandidates[p.id] = people
        .filter((cand) => cand.id !== p.id && matchesName(cand, p.anne))
        .map((c) => c.id);
    } else {
      motherCandidates[p.id] = [];
    }

    if (p.babaId && p.babaId !== p.id && peopleById[p.babaId]) {
      fatherCandidates[p.id] = [p.babaId];
    } else if (normTr(p.baba)) {
      fatherCandidates[p.id] = people
        .filter((cand) => cand.id !== p.id && matchesName(cand, p.baba))
        .map((c) => c.id);
    } else {
      fatherCandidates[p.id] = [];
    }
  }

  // Score candidates when multiple match
  function pickBest(
    child: Person,
    candidates: string[],
    otherParentCandidates: string[],
  ): string | null {
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];

    const childLast = normTr(child.soyisim);
    let bestId = candidates[0];
    let bestScore = -1;

    for (const cid of candidates) {
      const cand = peopleById[cid];
      let score = 0;

      for (const oid of otherParentCandidates) {
        if (explicitSpouseSet.has(pairKey(cid, oid))) {
          score += 10;
        }
      }

      if (childLast && normTr(cand.soyisim) === childLast) {
        score += 6;
      }

      // Check if candidate co-parents another child with one of otherParentCandidates
      for (const otherChild of people) {
        if (otherChild.id === child.id) continue;
        const mCands = motherCandidates[otherChild.id] ?? [];
        const fCands = fatherCandidates[otherChild.id] ?? [];
        const sharesWithOther = otherParentCandidates.some(
          (oid) =>
            (mCands.includes(cid) && fCands.includes(oid)) ||
            (fCands.includes(cid) && mCands.includes(oid)),
        );
        if (sharesWithOther) {
          score += 5;
          break;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestId = cid;
      }
    }

    return bestId;
  }

  const parentLinks: Record<string, ParentLink> = {};
  const ambiguities: Ambiguity[] = [];

  for (const p of people) {
    const mCands = motherCandidates[p.id];
    const fCands = fatherCandidates[p.id];

    const motherId = pickBest(p, mCands, fCands);
    const fatherId = pickBest(p, fCands, motherId ? [motherId] : fCands);

    if (mCands.length > 1 && !p.anneId) {
      ambiguities.push({
        personId: p.id,
        field: 'anne',
        query: p.anne,
        candidateIds: mCands,
      });
    }
    if (fCands.length > 1 && !p.babaId) {
      ambiguities.push({
        personId: p.id,
        field: 'baba',
        query: p.baba,
        candidateIds: fCands,
      });
    }

    parentLinks[p.id] = {
      childId: p.id,
      motherId: motherId !== p.id ? motherId : null,
      fatherId:
        fatherId !== p.id && fatherId !== motherId ? fatherId : null,
    };
  }

  // Cycle guard: break any parent link that creates an ancestor cycle
  const childrenMap: Record<string, string[]> = {};
  for (const p of people) {
    childrenMap[p.id] = [];
  }
  for (const p of people) {
    const link = parentLinks[p.id];
    if (link.motherId) childrenMap[link.motherId].push(p.id);
    if (link.fatherId) childrenMap[link.fatherId].push(p.id);
  }

  const state: Record<string, 0 | 1 | 2> = {};
  const breakCycleDfs = (nodeId: string) => {
    state[nodeId] = 1;
    const kids = [...childrenMap[nodeId]];
    for (const childId of kids) {
      if (state[childId] === 1) {
        const link = parentLinks[childId];
        if (link.motherId === nodeId) link.motherId = null;
        if (link.fatherId === nodeId) link.fatherId = null;
      } else if (!state[childId]) {
        breakCycleDfs(childId);
      }
    }
    state[nodeId] = 2;
  };
  for (const p of people) {
    if (!state[p.id]) breakCycleDfs(p.id);
  }

  // Spouse edges: explicit + inferred from shared child
  const spouseMap = new Map<string, SpouseEdge>();
  for (const key of explicitSpouseSet) {
    const [a, b] = key.split('|');
    spouseMap.set(key, { id: `sp:${key}`, a, b, inferred: false });
  }
  for (const p of people) {
    const { motherId, fatherId } = parentLinks[p.id];
    if (motherId && fatherId && motherId !== fatherId) {
      const key = pairKey(motherId, fatherId);
      if (!spouseMap.has(key)) {
        const [a, b] = key.split('|');
        spouseMap.set(key, { id: `sp:${key}`, a, b, inferred: true });
      }
    }
  }
  const spouseEdges = Array.from(spouseMap.values());

  // Sibling groups
  const groupBuckets = new Map<
    string,
    { memberIds: string[]; motherId: string | null; fatherId: string | null }
  >();

  for (const p of people) {
    const { motherId, fatherId } = parentLinks[p.id];
    const mKey = motherId
      ? `id:${motherId}`
      : normTr(p.anne)
        ? `name:${normTr(p.anne)}`
        : '';
    const fKey = fatherId
      ? `id:${fatherId}`
      : normTr(p.baba)
        ? `name:${normTr(p.baba)}`
        : '';

    const hasBothNames = mKey !== '' && fKey !== '';
    const hasResolvedParent = mKey.startsWith('id:') || fKey.startsWith('id:');
    if (!hasBothNames && !hasResolvedParent) continue;

    const key = `${mKey}|${fKey}`;
    const existing = groupBuckets.get(key);
    if (existing) {
      existing.memberIds.push(p.id);
      if (!existing.motherId && motherId) existing.motherId = motherId;
      if (!existing.fatherId && fatherId) existing.fatherId = fatherId;
    } else {
      groupBuckets.set(key, {
        memberIds: [p.id],
        motherId,
        fatherId,
      });
    }
  }

  const siblingGroups: SiblingGroup[] = [];
  for (const [key, group] of groupBuckets.entries()) {
    if (group.memberIds.length >= 2) {
      siblingGroups.push({
        key,
        memberIds: group.memberIds,
        motherId: group.motherId,
        fatherId: group.fatherId,
      });
    }
  }

  // Connected components
  const adj: Record<string, Set<string>> = {};
  for (const p of people) adj[p.id] = new Set();

  const connect = (u: string, v: string) => {
    if (u !== v && adj[u] && adj[v]) {
      adj[u].add(v);
      adj[v].add(u);
    }
  };

  for (const p of people) {
    const { motherId, fatherId } = parentLinks[p.id];
    if (motherId) connect(p.id, motherId);
    if (fatherId) connect(p.id, fatherId);
  }
  for (const sp of spouseEdges) {
    connect(sp.a, sp.b);
  }
  for (const sg of siblingGroups) {
    for (let i = 1; i < sg.memberIds.length; i++) {
      connect(sg.memberIds[0], sg.memberIds[i]);
    }
  }

  const visited = new Set<string>();
  const components: string[][] = [];
  for (const p of people) {
    if (visited.has(p.id)) continue;
    const comp: string[] = [];
    const queue = [p.id];
    visited.add(p.id);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      comp.push(curr);
      for (const next of adj[curr]) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    components.push(comp);
  }

  return {
    peopleById,
    parentLinks,
    spouseEdges,
    siblingGroups,
    ambiguities,
    components,
  };
}
