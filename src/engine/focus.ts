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

export function computeVisiblePeople(
  people: Person[],
  graph: FamilyGraph,
  focus: FocusState | null,
): Person[] {
  if (!focus || focus.mode === 'all' || !graph.peopleById[focus.personId]) {
    return people;
  }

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

  return people.filter((p) => focused.has(p.id));
}
