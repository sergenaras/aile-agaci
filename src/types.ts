export interface PhotoCrop {
  x: number;
  y: number;
  zoom: number;
}

export interface Person {
  id: string;
  isim: string;
  soyisim: string;
  kizlikSoyisim?: string;
  anne: string;
  baba: string;
  anneId?: string | null;
  babaId?: string | null;
  esIds?: string[];
  dogumTarihi?: string;
  vefatTarihi?: string;
  cinsiyet?: 'k' | 'e' | '';
  foto?: string | null;
  fotoKaynak?: string | null;
  fotoKirp?: PhotoCrop | null;
  not?: string;
  manualPos?: { x: number; y: number } | null;
}

export interface TreeData {
  version: 1;
  people: Person[];
}

export interface SpouseEdge {
  id: string;
  a: string;
  b: string;
  inferred: boolean;
}

export interface SiblingGroup {
  key: string;
  memberIds: string[];
  motherId: string | null;
  fatherId: string | null;
}

export interface ParentLink {
  childId: string;
  motherId: string | null;
  fatherId: string | null;
}

export interface Ambiguity {
  personId: string;
  field: 'anne' | 'baba';
  query: string;
  candidateIds: string[];
}

export interface FamilyGraph {
  peopleById: Record<string, Person>;
  parentLinks: Record<string, ParentLink>;
  spouseEdges: SpouseEdge[];
  siblingGroups: SiblingGroup[];
  ambiguities: Ambiguity[];
  components: string[][];
}

export interface LayoutNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  generation: number;
}

export type EdgeKind = 'spouse' | 'sibling' | 'parent';

export interface LayoutEdge {
  id: string;
  kind: EdgeKind;
  label: string;
  d: string;
  labelX: number;
  labelY: number;
  memberIds: string[];
}

export interface LayoutResult {
  nodes: Record<string, LayoutNode>;
  edges: LayoutEdge[];
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  };
}

export type AppMode = 'family' | 'org';
export type OrgDirection = 'vertical' | 'horizontal';

export interface OrgMember {
  id: string;
  isim: string;
  soyisim: string;
  unvan: string;
  departman: string;
  yonetici: string;
  yoneticiId?: string | null;
  matrisYoneticiIds?: string[];
  acikPozisyon?: boolean;
  foto?: string | null;
  fotoKaynak?: string | null;
  fotoKirp?: PhotoCrop | null;
  eposta?: string;
  not?: string;
  manualPos?: { x: number; y: number } | null;
}

export interface OrgData {
  version: 1;
  members: OrgMember[];
}

export interface OrgAmbiguity {
  memberId: string;
  query: string;
  candidateIds: string[];
}

export interface OrgMatrixEdge {
  id: string;
  fromId: string;
  toId: string;
}

export interface OrgGraph {
  membersById: Record<string, OrgMember>;
  managerById: Record<string, string | null>;
  directReportsById: Record<string, string[]>;
  totalReportsById: Record<string, number>;
  matrixEdges: OrgMatrixEdge[];
  ambiguities: OrgAmbiguity[];
  components: string[][];
}

export type OrgEdgeKind = 'direct' | 'matrix';

export interface OrgLayoutEdge {
  id: string;
  kind: OrgEdgeKind;
  label?: string;
  d: string;
  labelX?: number;
  labelY?: number;
  memberIds: string[];
}

export interface OrgLayoutResult {
  nodes: Record<string, LayoutNode>;
  edges: OrgLayoutEdge[];
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  };
}
