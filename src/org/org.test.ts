import { describe, expect, it } from 'vitest';
import type { LayoutNode, OrgMember } from '../types';
import { computeOrgGraph, computeVisibleOrgMembers } from './orgGraph';
import { computeOrgLayout } from './orgLayout';
import { SAMPLE_ORG } from './sampleOrg';

function assertNoOverlaps(nodes: Record<string, LayoutNode>) {
  const list = Object.values(nodes);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const overlapX = a.x < b.x + b.width && a.x + a.width > b.x;
      const overlapY = a.y < b.y + b.height && a.y + a.height > b.y;
      expect(overlapX && overlapY).toBe(false);
    }
  }
}

describe('Organization chart engine & layout', () => {
  it('computes headcounts, matrix edges, and overlap-free vertical/horizontal layouts', () => {
    const graph = computeOrgGraph(SAMPLE_ORG.members);
    expect(graph.components).toHaveLength(1);
    expect(graph.totalReportsById['o-selim']).toBe(10);
    expect(graph.totalReportsById['o-nehir']).toBe(4);
    expect(graph.matrixEdges).toHaveLength(2);

    const vert = computeOrgLayout(SAMPLE_ORG.members, graph, 'vertical');
    assertNoOverlaps(vert.nodes);
    expect(vert.nodes['o-selim'].generation).toBe(0);
    expect(vert.nodes['o-nehir'].generation).toBe(1);
    expect(vert.nodes['o-emre'].generation).toBe(2);
    expect(vert.nodes['o-tuna'].generation).toBe(3);

    const horiz = computeOrgLayout(SAMPLE_ORG.members, graph, 'horizontal');
    assertNoOverlaps(horiz.nodes);
    expect(horiz.nodes['o-selim'].x).toBeLessThan(horiz.nodes['o-nehir'].x);
    expect(horiz.nodes['o-nehir'].x).toBeLessThan(horiz.nodes['o-emre'].x);
  });

  it('auto-links newly added subordinate by manager name', () => {
    const members: OrgMember[] = [
      ...SAMPLE_ORG.members,
      {
        id: 'o-new',
        isim: 'Deniz',
        soyisim: 'Kaya',
        unvan: 'Test Mühendisi',
        departman: 'Mühendislik',
        yonetici: 'Emre Şen',
      },
    ];
    const graph = computeOrgGraph(members);
    expect(graph.managerById['o-new']).toBe('o-emre');
    expect(graph.totalReportsById['o-nehir']).toBe(5);
  });

  it('breaks circular manager references cleanly', () => {
    const members: OrgMember[] = [
      { id: 'a', isim: 'Ali', soyisim: 'Yılmaz', unvan: 'A', departman: 'X', yonetici: 'Veli' },
      { id: 'b', isim: 'Veli', soyisim: 'Demir', unvan: 'B', departman: 'X', yonetici: 'Ali' },
    ];
    const graph = computeOrgGraph(members);
    const layout = computeOrgLayout(members, graph, 'vertical');
    assertNoOverlaps(layout.nodes);
  });

  it('supports focus chain and branch collapse', () => {
    const graph = computeOrgGraph(SAMPLE_ORG.members);

    const focused = computeVisibleOrgMembers(SAMPLE_ORG.members, graph, 'o-irem', new Set());
    expect(focused.visibleMembers.map((m) => m.id).sort()).toEqual([
      'o-irem',
      'o-nehir',
      'o-selim',
      'o-zehra',
    ]);

    const collapsed = computeVisibleOrgMembers(
      SAMPLE_ORG.members,
      graph,
      null,
      new Set(['o-nehir']),
    );
    expect(collapsed.hiddenCountByManager['o-nehir']).toBe(4);
    expect(collapsed.visibleMembers).toHaveLength(7);
  });
});
