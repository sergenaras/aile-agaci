import type { FamilyGraph, Person } from '../types';

export type FocusMode =
  | 'all'
  | 'ancestors'
  | 'descendants'
  | 'hourglass'
  | 'ancestors_siblings';

export interface FocusState {
  personId: string;
  mode: FocusMode;
}

export interface VisibilityResult {
  visiblePeople: Person[];
  hiddenCountByParent: Record<string, number>;
  hasChildrenById: Record<string, boolean>;
}

export function computeVisiblePeople(
  people: Person[],
  graph: FamilyGraph,
  focus: FocusState | null,
  collapsedIds: Set<string>,
): VisibilityResult {
  const childrenByParent: Record<string, string[]> = {};
  const spousesById: Record<string, string[]> = {};
  for (const p of people) {
    childrenByParent[p.id] = [];
    spousesById[p.id] = [];
  }

  for (const link of Object.values(graph.parentLinks)) {
    if (link.motherId && childrenByParent[link.motherId]) {
      childrenByParent[link.motherId].push(link.childId);
    }
    if (link.fatherId && childrenByParent[link.fatherId]) {
      childrenByParent[link.fatherId].push(link.childId);
    }
  }

  for (const sp of graph.spouseEdges) {
    spousesById[sp.a]?.push(sp.b);
    spousesById[sp.b]?.push(sp.a);
  }

  const hasChildrenById: Record<string, boolean> = {};
  for (const p of people) {
    hasChildrenById[p.id] = childrenByParent[p.id].length > 0;
  }

  let includedIds = new Set<string>(people.map((p) => p.id));

  if (focus && focus.mode !== 'all' && graph.peopleById[focus.personId]) {
    const focused = new Set<string>([focus.personId]);

    if (
      focus.mode === 'ancestors' ||
      focus.mode === 'hourglass' ||
      focus.mode === 'ancestors_siblings'
    ) {
      const q = [focus.personId];
      while (q.length > 0) {
        const curr = q.shift()!;
        const link = graph.parentLinks[curr];
        if (link?.motherId && !focused.has(link.motherId)) {
          focused.add(link.motherId);
          q.push(link.motherId);
        }
        if (link?.fatherId && !focused.has(link.fatherId)) {
          focused.add(link.fatherId);
          q.push(link.fatherId);
        }
      }
    }

    if (focus.mode === 'ancestors_siblings') {
      for (const sg of graph.siblingGroups) {
        if (sg.memberIds.includes(focus.personId)) {
          for (const sibId of sg.memberIds) {
            focused.add(sibId);
          }
        }
      }
    }

    if (focus.mode === 'descendants' || focus.mode === 'hourglass') {
      const desc = new Set<string>([focus.personId]);
      const q = [focus.personId];
      while (q.length > 0) {
        const curr = q.shift()!;
        for (const childId of childrenByParent[curr] ?? []) {
          if (!desc.has(childId)) {
            desc.add(childId);
            q.push(childId);
          }
        }
      }
      for (const id of desc) {
        focused.add(id);
        for (const spId of spousesById[id] ?? []) {
          focused.add(spId);
        }
      }
    }

    includedIds = focused;
  }

  // Collapse branches from collapsedIds
  const hiddenByCollapse = new Set<string>();
  const hiddenCountByParent: Record<string, number> = {};

  for (const pid of collapsedIds) {
    if (!includedIds.has(pid)) continue;
    const desc = new Set<string>();
    const q = [...(childrenByParent[pid] ?? [])];
    while (q.length > 0) {
      const curr = q.shift()!;
      if (!includedIds.has(curr) || desc.has(curr)) continue;
      desc.add(curr);
      for (const childId of childrenByParent[curr] ?? []) {
        q.push(childId);
      }
    }
    if (desc.size > 0) {
      hiddenCountByParent[pid] = desc.size;
      for (const id of desc) {
        hiddenByCollapse.add(id);
      }
    }
  }

  const visiblePeople = people.filter(
    (p) => includedIds.has(p.id) && !hiddenByCollapse.has(p.id),
  );

  return {
    visiblePeople,
    hiddenCountByParent,
    hasChildrenById,
  };
}
