import type { FamilyGraph } from '../types';
import { fullName } from './normalize';
import { inferGender } from './surname';

export type KinshipRelation =
  | 'mother'
  | 'father'
  | 'child'
  | 'spouse'
  | 'sibling';

export interface KinshipStep {
  fromId: string;
  toId: string;
  relation: KinshipRelation;
}

export interface KinshipResult {
  fromId: string;
  toId: string;
  term: string;
  summary: string;
  nodeIds: string[];
  steps: KinshipStep[];
}

function stepLabel(
  step: KinshipStep,
  graph: FamilyGraph,
  isFirst: boolean,
): string {
  const target = graph.peopleById[step.toId];
  const g = target ? inferGender(target, graph) : null;
  if (isFirst) {
    switch (step.relation) {
      case 'mother':
        return 'annesi';
      case 'father':
        return 'babası';
      case 'spouse':
        return 'eşi';
      case 'sibling':
        return g === 'k' ? 'kız kardeşi' : g === 'e' ? 'erkek kardeşi' : 'kardeşi';
      case 'child':
        return g === 'k' ? 'kızı' : g === 'e' ? 'oğlu' : 'çocuğu';
    }
  }
  switch (step.relation) {
    case 'mother':
      return 'annesinin';
    case 'father':
      return 'babasının';
    case 'spouse':
      return 'eşinin';
    case 'sibling':
      return 'kardeşinin';
    case 'child':
      return 'çocuğunun';
  }
}

function describeTerm(steps: KinshipStep[], graph: FamilyGraph): string {
  if (steps.length === 0) return 'Aynı kişi';

  const target = graph.peopleById[steps[steps.length - 1].toId];
  const targetGender = target ? inferGender(target, graph) : null;
  const rels = steps.map((s) => s.relation);
  const key = rels.join('->');

  // 1-step
  if (key === 'mother') return 'Anne';
  if (key === 'father') return 'Baba';
  if (key === 'spouse') return 'Eş';
  if (key === 'sibling') {
    return targetGender === 'k'
      ? 'Kız kardeş'
      : targetGender === 'e'
        ? 'Erkek kardeş'
        : 'Kardeş';
  }
  if (key === 'child') {
    return targetGender === 'k'
      ? 'Kızı'
      : targetGender === 'e'
        ? 'Oğlu'
        : 'Çocuğu';
  }

  // 2-step
  if (key === 'mother->mother') return 'Anneanne';
  if (key === 'father->mother') return 'Babaanne';
  if (key === 'mother->father' || key === 'father->father') return 'Dede';
  if (key === 'child->child') return 'Torun';
  if (key === 'father->sibling') {
    return targetGender === 'k' ? 'Hala' : targetGender === 'e' ? 'Amca' : 'Hala / Amca';
  }
  if (key === 'mother->sibling') {
    return targetGender === 'k' ? 'Teyze' : targetGender === 'e' ? 'Dayı' : 'Teyze / Dayı';
  }
  if (key === 'sibling->child') return 'Yeğen';
  if (key === 'sibling->spouse') {
    const sib = graph.peopleById[steps[0].toId];
    const sibGender = sib ? inferGender(sib, graph) : null;
    if (targetGender === 'k' || sibGender === 'e') return 'Yenge';
    if (targetGender === 'e' || sibGender === 'k') return 'Enişte';
    return 'Yenge / Enişte';
  }
  if (key === 'spouse->mother') return 'Kayınvalide';
  if (key === 'spouse->father') return 'Kayınpeder';
  if (key === 'child->spouse') {
    return targetGender === 'k' ? 'Gelin' : targetGender === 'e' ? 'Damat' : 'Gelin / Damat';
  }
  if (key === 'spouse->sibling') {
    const spouse = graph.peopleById[steps[0].toId];
    const spouseGender = spouse ? inferGender(spouse, graph) : null;
    if (targetGender === 'e') return 'Kayınbirader';
    if (targetGender === 'k') {
      if (spouseGender === 'e') return 'Görümce';
      if (spouseGender === 'k') return 'Baldız';
      return 'Görümce / Baldız';
    }
    return 'Kayınbirader / Görümce / Baldız';
  }

  // 3-step
  if (key === 'mother->mother->mother') return 'Büyük anneanne';
  if (key === 'father->mother->mother') return 'Büyük babaanne';
  if (
    key === 'mother->father->mother' ||
    key === 'father->father->mother'
  ) {
    return 'Büyük büyükanne';
  }
  if (
    (rels[0] === 'mother' || rels[0] === 'father') &&
    (rels[1] === 'mother' || rels[1] === 'father') &&
    rels[2] === 'father'
  ) {
    return 'Büyük dede';
  }
  if (key === 'child->child->child') return 'Torun çocuğu';
  if (key === 'father->sibling->child') {
    const auntUncle = graph.peopleById[steps[1].toId];
    const auGender = auntUncle ? inferGender(auntUncle, graph) : null;
    if (auGender === 'k') return 'Kuzen (hala çocuğu)';
    if (auGender === 'e') return 'Kuzen (amca çocuğu)';
    return 'Kuzen';
  }
  if (key === 'mother->sibling->child') {
    const auntUncle = graph.peopleById[steps[1].toId];
    const auGender = auntUncle ? inferGender(auntUncle, graph) : null;
    if (auGender === 'k') return 'Kuzen (teyze çocuğu)';
    if (auGender === 'e') return 'Kuzen (dayı çocuğu)';
    return 'Kuzen';
  }
  if (key === 'father->sibling->spouse' || key === 'mother->sibling->spouse') {
    const auntUncle = graph.peopleById[steps[1].toId];
    const auGender = auntUncle ? inferGender(auntUncle, graph) : null;
    if (targetGender === 'k' || auGender === 'e') return 'Yenge';
    if (targetGender === 'e' || auGender === 'k') return 'Enişte';
    return 'Yenge / Enişte';
  }
  if (key === 'spouse->sibling->spouse') {
    const spouse = graph.peopleById[steps[0].toId];
    const spouseGender = spouse ? inferGender(spouse, graph) : null;
    if (spouseGender === 'k' || targetGender === 'e') return 'Bacanak';
    if (spouseGender === 'e' || targetGender === 'k') return 'Elti';
    return 'Bacanak / Elti';
  }

  // Fallback chain
  const parts = steps.map((s, idx) =>
    stepLabel(s, graph, idx === steps.length - 1),
  );
  const raw = parts.join(' ');
  return raw.charAt(0).toLocaleUpperCase('tr-TR') + raw.slice(1);
}

export function findKinship(
  fromId: string,
  toId: string,
  graph: FamilyGraph,
): KinshipResult | null {
  const fromPerson = graph.peopleById[fromId];
  const toPerson = graph.peopleById[toId];
  if (!fromPerson || !toPerson) return null;

  if (fromId === toId) {
    return {
      fromId,
      toId,
      term: 'Aynı kişi',
      summary: `${fullName(fromPerson)} (aynı kişi)`,
      nodeIds: [fromId],
      steps: [],
    };
  }

  const adj: Record<string, KinshipStep[]> = {};
  for (const id of Object.keys(graph.peopleById)) {
    adj[id] = [];
  }

  for (const link of Object.values(graph.parentLinks)) {
    if (link.motherId && adj[link.childId] && adj[link.motherId]) {
      adj[link.childId].push({
        fromId: link.childId,
        toId: link.motherId,
        relation: 'mother',
      });
      adj[link.motherId].push({
        fromId: link.motherId,
        toId: link.childId,
        relation: 'child',
      });
    }
    if (link.fatherId && adj[link.childId] && adj[link.fatherId]) {
      adj[link.childId].push({
        fromId: link.childId,
        toId: link.fatherId,
        relation: 'father',
      });
      adj[link.fatherId].push({
        fromId: link.fatherId,
        toId: link.childId,
        relation: 'child',
      });
    }
  }

  for (const sp of graph.spouseEdges) {
    if (adj[sp.a] && adj[sp.b]) {
      adj[sp.a].push({ fromId: sp.a, toId: sp.b, relation: 'spouse' });
      adj[sp.b].push({ fromId: sp.b, toId: sp.a, relation: 'spouse' });
    }
  }

  for (const sg of graph.siblingGroups) {
    for (let i = 0; i < sg.memberIds.length; i++) {
      for (let j = i + 1; j < sg.memberIds.length; j++) {
        const a = sg.memberIds[i];
        const b = sg.memberIds[j];
        if (adj[a] && adj[b]) {
          adj[a].push({ fromId: a, toId: b, relation: 'sibling' });
          adj[b].push({ fromId: b, toId: a, relation: 'sibling' });
        }
      }
    }
  }

  const visited = new Set<string>([fromId]);
  const prevStep: Record<string, KinshipStep> = {};
  const queue: string[] = [fromId];

  let found = false;
  while (queue.length > 0 && !found) {
    const curr = queue.shift()!;
    for (const edge of adj[curr] ?? []) {
      if (visited.has(edge.toId)) continue;
      visited.add(edge.toId);
      prevStep[edge.toId] = edge;
      if (edge.toId === toId) {
        found = true;
        break;
      }
      queue.push(edge.toId);
    }
  }

  if (!found) return null;

  const steps: KinshipStep[] = [];
  const nodeIds: string[] = [toId];
  let cursor = toId;
  while (cursor !== fromId) {
    const step = prevStep[cursor];
    steps.unshift(step);
    nodeIds.unshift(step.fromId);
    cursor = step.fromId;
  }

  const term = describeTerm(steps, graph);
  return {
    fromId,
    toId,
    term,
    summary: `${fullName(toPerson)} — ${fullName(fromPerson)} için: ${term}`,
    nodeIds,
    steps,
  };
}
