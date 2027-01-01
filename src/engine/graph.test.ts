import { describe, expect, it } from 'vitest';
import { SAMPLE_TREE } from '../data/sampleTree';
import type { LayoutNode, Person } from '../types';
import {
  alignColumn,
  alignRow,
  distributeHorizontally,
  spaceHorizontally,
  spaceVertically,
} from './arrange';
import { formatLifeSummary } from './dates';
import { computeVisiblePeople } from './focus';
import { exportGedcom, importGedcom } from './gedcom';
import { computeFamilyGraph } from './graph';
import { findKinship } from './kinship';
import { computeFamilyLayout } from './layout';
import { displayNameWithMaiden, normTr, titleCaseTr } from './normalize';
import { inferParentSurname } from './surname';
import { validateFamilyTree } from './validation';
import { computeCoverDrawRect } from '../utils/image';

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

describe('normTr & titleCaseTr', () => {
  it('handles Turkish İ/I and extra whitespace', () => {
    expect(normTr('  İsmail   YILMAZ ')).toBe('ismail yılmaz');
    expect(normTr('IŞIK')).toBe('ışık');
  });

  it('title-cases single and multi-word Turkish names properly', () => {
    expect(titleCaseTr('ahmet can')).toBe('Ahmet Can');
    expect(titleCaseTr('AHMET CAN')).toBe('Ahmet Can');
    expect(titleCaseTr('ismail')).toBe('İsmail');
    expect(titleCaseTr('ışık')).toBe('Işık');
    expect(titleCaseTr('  ömer   kaya ')).toBe('Ömer Kaya');
  });
});

describe('computeFamilyGraph & computeFamilyLayout', () => {
  it('renders the 4-generation 16-person sample tree with 1 component and no overlaps', () => {
    const graph = computeFamilyGraph(SAMPLE_TREE.people);
    expect(graph.components).toHaveLength(1);
    expect(graph.spouseEdges).toHaveLength(4);

    const layout = computeFamilyLayout(SAMPLE_TREE.people, graph);
    assertNoOverlaps(layout.nodes);

    expect(layout.nodes['p-hasan'].generation).toBe(0);
    expect(layout.nodes['p-fatma'].generation).toBe(0);
    expect(layout.nodes['p-kemal'].generation).toBe(1);
    expect(layout.nodes['p-ayse'].generation).toBe(1);
    expect(layout.nodes['p-murat'].generation).toBe(2);
    expect(layout.nodes['p-ece'].generation).toBe(3);
    expect(layout.nodes['p-mert'].generation).toBe(3);

    expect(layout.edges.some((e) => e.kind === 'spouse' && e.label === 'eş')).toBe(true);
    expect(layout.edges.some((e) => e.kind === 'parent' && e.label === 'ebeveyn')).toBe(true);
    expect(layout.edges.some((e) => e.kind === 'sibling' && e.label === 'kardeş')).toBe(true);
  });

  it('automatically merges Zeynep and Osman above Ayşe, Ahmet Can, and Emine', () => {
    const people: Person[] = [
      ...SAMPLE_TREE.people,
      { id: 'p-zeynep', isim: 'Zeynep', soyisim: 'Kaya', anne: '', baba: '', cinsiyet: 'k' },
      { id: 'p-osman', isim: 'Osman', soyisim: 'Kaya', anne: '', baba: '', cinsiyet: 'e' },
    ];

    const graph = computeFamilyGraph(people);
    expect(graph.components).toHaveLength(1);
    expect(graph.spouseEdges).toHaveLength(5);

    const layout = computeFamilyLayout(people, graph);
    assertNoOverlaps(layout.nodes);

    expect(layout.nodes['p-zeynep'].generation).toBe(0);
    expect(layout.nodes['p-osman'].generation).toBe(0);
    expect(layout.nodes['p-ayse'].generation).toBe(1);
    expect(layout.nodes['p-murat'].generation).toBe(2);
    expect(layout.nodes['p-ece'].generation).toBe(3);
  });

  it('merges separate components when a linking child is added', () => {
    const people: Person[] = [
      { id: 'a', isim: 'Ali', soyisim: 'Yılmaz', anne: '', baba: '' },
      { id: 'b', isim: 'Ayşe', soyisim: 'Demir', anne: '', baba: '' },
    ];
    let graph = computeFamilyGraph(people);
    expect(graph.components).toHaveLength(2);

    people.push({ id: 'c', isim: 'Can', soyisim: 'Yılmaz', anne: 'Ayşe', baba: 'Ali' });
    graph = computeFamilyGraph(people);
    expect(graph.components).toHaveLength(1);
    expect(graph.spouseEdges).toHaveLength(1);
  });

  it('supports explicit spouse links without children', () => {
    const people: Person[] = [
      { id: 'a', isim: 'Deniz', soyisim: 'Kaya', anne: '', baba: '', esIds: ['b'] },
      { id: 'b', isim: 'Emre', soyisim: 'Kaya', anne: '', baba: '' },
    ];
    const graph = computeFamilyGraph(people);
    expect(graph.components).toHaveLength(1);
    expect(graph.spouseEdges).toHaveLength(1);
    expect(graph.spouseEdges[0].inferred).toBe(false);
  });

  it('detects ambiguity when two cards share a first name and honors explicit override', () => {
    const people: Person[] = [
      { id: 'm1', isim: 'Fatma', soyisim: 'Yılmaz', anne: '', baba: '' },
      { id: 'm2', isim: 'Fatma', soyisim: 'Kaya', anne: '', baba: '' },
      { id: 'c1', isim: 'Veli', soyisim: 'Demir', anne: 'Fatma', baba: '' },
    ];
    const graph = computeFamilyGraph(people);
    expect(graph.ambiguities).toHaveLength(1);
    expect(graph.ambiguities[0].candidateIds).toEqual(['m1', 'm2']);

    people[2].anneId = 'm2';
    const resolved = computeFamilyGraph(people);
    expect(resolved.ambiguities).toHaveLength(0);
    expect(resolved.parentLinks['c1'].motherId).toBe('m2');
  });

  it('breaks circular parent links cleanly without infinite loops', () => {
    const people: Person[] = [
      { id: 'a', isim: 'Ahmet', soyisim: 'X', anne: '', baba: 'Mehmet' },
      { id: 'b', isim: 'Mehmet', soyisim: 'X', anne: '', baba: 'Ahmet' },
    ];
    const graph = computeFamilyGraph(people);
    const layout = computeFamilyLayout(people, graph);
    assertNoOverlaps(layout.nodes);
  });
});

describe('formatLifeSummary', () => {
  const fixedNow = new Date(2027, 0, 1);

  it('formats living full date with age and year-only without guessing age', () => {
    expect(formatLifeSummary('14.05.1992', '', fixedNow)).toBe('14.05.1992 (34)');
    expect(formatLifeSummary('1965', '', fixedNow)).toBe('1965');
  });

  it('formats deceased date range with age', () => {
    expect(formatLifeSummary('1942', '2018', fixedNow)).toBe('1942 – 2018 (76)');
    expect(formatLifeSummary('', '2018', fixedNow)).toBe('v. 2018');
  });
});

describe('inferParentSurname', () => {
  it('infers brothers surname for married women and respects explicit kizlikSoyisim', () => {
    const graph = computeFamilyGraph(SAMPLE_TREE.people);

    // Ayşe Yılmaz -> brother Ahmet Can Kaya -> Kaya
    const ayse = graph.peopleById['p-ayse'];
    const ayseSuggestion = inferParentSurname(ayse, graph);
    expect(ayseSuggestion.surname).toBe('Kaya');
    expect(ayseSuggestion.reason).toContain('Ahmet Can Kaya');

    // Sevim Çelik has explicit kizlikSoyisim: Yılmaz
    const sevim = graph.peopleById['p-sevim'];
    expect(inferParentSurname(sevim, graph).surname).toBe('Yılmaz');

    // Kemal Yılmaz -> Yılmaz with no override reason
    const kemal = graph.peopleById['p-kemal'];
    expect(inferParentSurname(kemal, graph).surname).toBe('Yılmaz');
    expect(inferParentSurname(kemal, graph).reason).toBeNull();
  });

  it('leaves parent surname empty for a married woman without brothers', () => {
    const people: Person[] = [
      { id: 'w', isim: 'Ayşe', soyisim: 'Yılmaz', anne: 'Fatma', baba: 'Ali', cinsiyet: 'k', esIds: ['h'] },
      { id: 'h', isim: 'Ahmet', soyisim: 'Yılmaz', anne: '', baba: '', cinsiyet: 'e' },
    ];
    const graph = computeFamilyGraph(people);
    const suggestion = inferParentSurname(people[0], graph);
    expect(suggestion.surname).toBe('');
    expect(suggestion.reason).toBeTruthy();
  });

  it('uses explicit kizlikSoyisim as Priority 0 and formats display name', () => {
    const people: Person[] = [
      { id: 'w', isim: 'Deniz', soyisim: 'Yılmaz', kizlikSoyisim: 'Aydın', anne: 'Selma', baba: 'Orhan', cinsiyet: 'k' },
    ];
    const graph = computeFamilyGraph(people);
    const suggestion = inferParentSurname(people[0], graph);
    expect(suggestion.surname).toBe('Aydın');
    expect(displayNameWithMaiden(people[0])).toBe('Deniz (Aydın) Yılmaz');
  });
});

describe('findKinship', () => {
  it('computes 4-generation Turkish kinship terms accurately on the sample tree', () => {
    const graph = computeFamilyGraph(SAMPLE_TREE.people);

    expect(findKinship('p-ece', 'p-hasan', graph)?.term).toBe('Büyük dede');
    expect(findKinship('p-ece', 'p-kemal', graph)?.term).toBe('Dede');
    expect(findKinship('p-ece', 'p-ayse', graph)?.term).toBe('Babaanne');
    expect(findKinship('p-ece', 'p-elif', graph)?.term).toBe('Hala');
    expect(findKinship('p-ece', 'p-burak', graph)?.term).toBe('Amca');
    expect(findKinship('p-ece', 'p-kerem', graph)?.term).toBe('Dayı');
    expect(findKinship('p-ece', 'p-mert', graph)?.term).toBe('Kuzen (hala çocuğu)');
    expect(findKinship('p-burak', 'p-deniz', graph)?.term).toBe('Yenge');
    expect(findKinship('p-deniz', 'p-elif', graph)?.term).toBe('Görümce');
    expect(findKinship('p-kerem', 'p-murat', graph)?.term).toBe('Enişte');
    expect(findKinship('p-murat', 'p-kerem', graph)?.term).toBe('Kayınbirader');
    expect(findKinship('p-kemal', 'p-emine', graph)?.term).toBe('Baldız');
  });
});

describe('computeVisiblePeople', () => {
  it('filters descendants cleanly', () => {
    const graph = computeFamilyGraph(SAMPLE_TREE.people);

    const desc = computeVisiblePeople(
      SAMPLE_TREE.people,
      graph,
      { personId: 'p-murat', mode: 'descendants' },
    );
    expect(desc.map((p) => p.id).sort()).toEqual([
      'p-deniz',
      'p-ece',
      'p-kaan',
      'p-murat',
    ]);
  });

  it('includes only the person, their siblings, and upward ancestors in ancestors_siblings mode', () => {
    const graph = computeFamilyGraph(SAMPLE_TREE.people);
    const result = computeVisiblePeople(
      SAMPLE_TREE.people,
      graph,
      { personId: 'p-ece', mode: 'ancestors_siblings' },
    );

    const visibleIds = result.map((p) => p.id).sort();
    expect(visibleIds).toEqual([
      'p-ayse',
      'p-deniz',
      'p-ece',
      'p-fatma',
      'p-hasan',
      'p-kaan',
      'p-kemal',
      'p-murat',
    ]);
  });
});

describe('GEDCOM export/import', () => {
  it('round-trips Turkish names, maiden surnames, dates, and links', () => {
    const people: Person[] = [
      { id: '1', isim: 'Murat', soyisim: 'Yılmaz', anne: '', baba: '', dogumTarihi: '14.05.1978', cinsiyet: 'e' },
      { id: '2', isim: 'Deniz', soyisim: 'Yılmaz', kizlikSoyisim: 'Aydın', anne: '', baba: '', dogumTarihi: '1980', cinsiyet: 'k' },
      { id: '3', isim: 'Ece', soyisim: 'Yılmaz', anne: 'Deniz', baba: 'Murat', dogumTarihi: '10.03.2007', cinsiyet: 'k' },
    ];
    const graph = computeFamilyGraph(people);
    const ged = exportGedcom(people, graph);
    const imported = importGedcom(ged);

    expect(imported).toHaveLength(3);
    const deniz = imported.find((p) => p.isim === 'Deniz')!;
    expect(deniz.kizlikSoyisim).toBe('Aydın');
    expect(deniz.dogumTarihi).toBe('1980');

    const ece = imported.find((p) => p.isim === 'Ece')!;
    expect(ece.anne).toBe('Deniz');
    expect(ece.baba).toBe('Murat');
    expect(ece.dogumTarihi).toBe('10.03.2007');
  });
});

describe('validateFamilyTree', () => {
  it('flags death before birth, young parent, and duplicate people', () => {
    const people: Person[] = [
      { id: 'p1', isim: 'Ahmet', soyisim: 'Kaya', anne: '', baba: '', dogumTarihi: '1990', vefatTarihi: '1985', cinsiyet: 'e' },
      { id: 'c1', isim: 'Can', soyisim: 'Kaya', anne: '', baba: 'Ahmet', dogumTarihi: '1998', cinsiyet: 'e' },
      { id: 'c2', isim: 'Can', soyisim: 'Kaya', anne: '', baba: 'Ahmet', dogumTarihi: '1998', cinsiyet: 'e' },
    ];
    const graph = computeFamilyGraph(people);
    const issues = validateFamilyTree(people, graph);
    expect(issues.some((i) => i.id.startsWith('death-before-birth'))).toBe(true);
    expect(issues.some((i) => i.id.startsWith('young-parent'))).toBe(true);
    expect(issues.some((i) => i.id.startsWith('dup:'))).toBe(true);
  });
});

describe('arrange helpers', () => {
  const nodes = {
    a: { id: 'a', x: 0, y: 10, width: 244, height: 92, generation: 0 },
    b: { id: 'b', x: 300, y: 30, width: 244, height: 92, generation: 0 },
    c: { id: 'c', x: 700, y: 20, width: 244, height: 92, generation: 0 },
  };

  it('aligns rows and columns', () => {
    expect(alignRow(['a', 'b', 'c'], nodes)).toEqual({
      a: { x: 0, y: 20 },
      b: { x: 300, y: 20 },
      c: { x: 700, y: 20 },
    });
    expect(alignColumn(['a', 'b'], nodes)).toEqual({
      a: { x: 150, y: 10 },
      b: { x: 150, y: 30 },
    });
  });

  it('spaces cards horizontally and vertically by exact gap', () => {
    expect(spaceHorizontally(['a', 'b'], nodes, 56)).toEqual({
      a: { x: 0, y: 10 },
      b: { x: 300, y: 30 },
    });
    expect(spaceHorizontally(['a', 'b'], nodes, 100)).toEqual({
      a: { x: 0, y: 10 },
      b: { x: 344, y: 30 },
    });
    expect(spaceVertically(['a', 'b'], nodes, 40)).toEqual({
      a: { x: 0, y: 10 },
      b: { x: 300, y: 142 },
    });
  });

  it('distributes 3 cards evenly between outermost bounds', () => {
    expect(distributeHorizontally(['a', 'b', 'c'], nodes)).toEqual({
      a: { x: 0, y: 10 },
      b: { x: 350, y: 30 },
      c: { x: 700, y: 20 },
    });
  });
});

describe('computeCoverDrawRect', () => {
  it('centers wide landscape images and pans cleanly within overflow bounds', () => {
    const center = computeCoverDrawRect(800, 400, 256, { x: 50, y: 50, zoom: 1 });
    expect(center.drawH).toBe(256);
    expect(center.drawW).toBe(512);
    expect(center.overflowX).toBe(256);
    expect(center.drawX).toBe(-128);
    expect(center.drawY).toBeCloseTo(0);

    const rightEdge = computeCoverDrawRect(800, 400, 256, { x: 100, y: 50, zoom: 1 });
    expect(rightEdge.drawX).toBe(-256);
  });

  it('scales square images by zoom factor for vertical and horizontal pan', () => {
    const zoomed = computeCoverDrawRect(500, 500, 256, { x: 0, y: 100, zoom: 2 });
    expect(zoomed.drawW).toBe(512);
    expect(zoomed.drawH).toBe(512);
    expect(zoomed.drawX).toBeCloseTo(0);
    expect(zoomed.drawY).toBe(-256);
  });
});
