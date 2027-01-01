import type { FamilyGraph, Person } from '../types';
import { normTr, titleCaseTr } from './normalize';
import { inferGender } from './surname';

const GED_MONTHS = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
];

function toGedcomDate(raw?: string): string {
  if (!raw) return '';
  const s = raw.trim();
  const dmy = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = dmy[3];
    if (month >= 1 && month <= 12) {
      return `${day} ${GED_MONTHS[month - 1]} ${year}`;
    }
  }
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const month = Number(iso[2]);
    if (month >= 1 && month <= 12) {
      return `${Number(iso[3])} ${GED_MONTHS[month - 1]} ${iso[1]}`;
    }
  }
  return s;
}

function fromGedcomDate(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^(ABT|EST|CAL|BEF|AFT)\s+/i, '');
  const full = cleaned.match(/^(\d{1,2})\s+([A-Z]{3})\s+(\d{4})$/i);
  if (full) {
    const day = full[1].padStart(2, '0');
    const monthIdx = GED_MONTHS.indexOf(full[2].toUpperCase());
    if (monthIdx !== -1) {
      const month = String(monthIdx + 1).padStart(2, '0');
      return `${day}.${month}.${full[3]}`;
    }
  }
  const yr = cleaned.match(/(\d{4})/);
  return yr ? yr[1] : cleaned;
}

export function decodeGedcomBuffer(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  if (utf8.includes('\uFFFD') || /1 CHAR (ANSI|WIN1254)/i.test(utf8)) {
    try {
      return new TextDecoder('windows-1254').decode(buffer);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

export function exportGedcom(people: Person[], graph: FamilyGraph): string {
  const lines: string[] = [
    '0 HEAD',
    '1 SOUR AILE-AGACI',
    '1 GEDC',
    '2 VERS 5.5.1',
    '2 FORM LINEAGE-LINKED',
    '1 CHAR UTF-8',
  ];

  const indiIdByPerson: Record<string, string> = {};
  people.forEach((p, idx) => {
    indiIdByPerson[p.id] = `@I${idx + 1}@`;
  });

  // Build unique family records
  interface FamRecord {
    id: string;
    husbId: string | null;
    wifeId: string | null;
    childIds: string[];
  }
  const famMap = new Map<string, FamRecord>();
  let famCounter = 1;

  const ensureCoupleFam = (a: string, b: string): FamRecord => {
    const key = a < b ? `C:${a}|${b}` : `C:${b}|${a}`;
    const existing = famMap.get(key);
    if (existing) return existing;

    const pA = graph.peopleById[a];
    const pB = graph.peopleById[b];
    const gA = pA ? inferGender(pA, graph) : null;
    const gB = pB ? inferGender(pB, graph) : null;

    let husbId: string | null = a;
    let wifeId: string | null = b;
    if (gA === 'k' || gB === 'e') {
      husbId = b;
      wifeId = a;
    }

    const fam: FamRecord = {
      id: `@F${famCounter++}@`,
      husbId,
      wifeId,
      childIds: [],
    };
    famMap.set(key, fam);
    return fam;
  };

  for (const sp of graph.spouseEdges) {
    ensureCoupleFam(sp.a, sp.b);
  }

  for (const p of people) {
    const link = graph.parentLinks[p.id];
    const m = link?.motherId ?? null;
    const f = link?.fatherId ?? null;
    if (m && f) {
      const key = m < f ? `C:${m}|${f}` : `C:${f}|${m}`;
      let fam = famMap.get(key);
      if (!fam) {
        fam = {
          id: `@F${famCounter++}@`,
          husbId: f,
          wifeId: m,
          childIds: [],
        };
        famMap.set(key, fam);
      }
      fam.childIds.push(p.id);
    } else if (m || f) {
      const key = `S:${m ?? ''}|${f ?? ''}`;
      let fam = famMap.get(key);
      if (!fam) {
        fam = {
          id: `@F${famCounter++}@`,
          husbId: f,
          wifeId: m,
          childIds: [],
        };
        famMap.set(key, fam);
      }
      fam.childIds.push(p.id);
    }
  }

  const famsByPerson: Record<string, string[]> = {};
  const famcByPerson: Record<string, string> = {};
  for (const fam of famMap.values()) {
    if (fam.husbId) {
      (famsByPerson[fam.husbId] ??= []).push(fam.id);
    }
    if (fam.wifeId) {
      (famsByPerson[fam.wifeId] ??= []).push(fam.id);
    }
    for (const cid of fam.childIds) {
      famcByPerson[cid] = fam.id;
    }
  }

  for (const p of people) {
    const iid = indiIdByPerson[p.id];
    const first = titleCaseTr(p.isim);
    const last = titleCaseTr(p.soyisim);
    lines.push(`0 ${iid} INDI`);
    lines.push(`1 NAME ${first} /${last}/`);
    if (p.kizlikSoyisim && normTr(p.kizlikSoyisim) !== normTr(p.soyisim)) {
      lines.push(`1 NAME ${first} /${titleCaseTr(p.kizlikSoyisim)}/`);
      lines.push('2 TYPE birth');
    }
    const g = inferGender(p, graph);
    if (g === 'e') lines.push('1 SEX M');
    else if (g === 'k') lines.push('1 SEX F');

    if (p.dogumTarihi) {
      lines.push('1 BIRT');
      lines.push(`2 DATE ${toGedcomDate(p.dogumTarihi)}`);
    }
    if (p.vefatTarihi) {
      lines.push('1 DEAT');
      lines.push(`2 DATE ${toGedcomDate(p.vefatTarihi)}`);
    }
    if (p.not) {
      lines.push(`1 NOTE ${p.not.replace(/\r?\n/g, ' ')}`);
    }
    for (const fid of famsByPerson[p.id] ?? []) {
      lines.push(`1 FAMS ${fid}`);
    }
    if (famcByPerson[p.id]) {
      lines.push(`1 FAMC ${famcByPerson[p.id]}`);
    }
  }

  for (const fam of famMap.values()) {
    lines.push(`0 ${fam.id} FAM`);
    if (fam.husbId && indiIdByPerson[fam.husbId]) {
      lines.push(`1 HUSB ${indiIdByPerson[fam.husbId]}`);
    }
    if (fam.wifeId && indiIdByPerson[fam.wifeId]) {
      lines.push(`1 WIFE ${indiIdByPerson[fam.wifeId]}`);
    }
    for (const cid of fam.childIds) {
      if (indiIdByPerson[cid]) {
        lines.push(`1 CHIL ${indiIdByPerson[cid]}`);
      }
    }
  }

  lines.push('0 TRLR');
  return lines.join('\n');
}

export function importGedcom(text: string): Person[] {
  const rawLines = text.split(/\r?\n/);

  interface GedIndi {
    xref: string;
    names: Array<{ first: string; last: string; type?: string }>;
    sex?: string;
    birth?: string;
    death?: string;
    note?: string;
  }

  interface GedFam {
    husb?: string;
    wife?: string;
    children: string[];
  }

  const indis = new Map<string, GedIndi>();
  const fams: GedFam[] = [];

  let curType: 'INDI' | 'FAM' | null = null;
  let curIndi: GedIndi | null = null;
  let curFam: GedFam | null = null;
  let curTag1 = '';

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^(\d+)\s+(?:(@[^@]+@)\s+)?(\S+)(?:\s+(.*))?$/);
    if (!match) continue;

    const level = Number(match[1]);
    const xref = match[2];
    const tag = match[3].toUpperCase();
    const rest = (match[4] ?? '').trim();

    if (level === 0) {
      if (xref && tag === 'INDI') {
        curType = 'INDI';
        curIndi = { xref, names: [] };
        indis.set(xref, curIndi);
        curFam = null;
      } else if (xref && tag === 'FAM') {
        curType = 'FAM';
        curFam = { children: [] };
        fams.push(curFam);
        curIndi = null;
      } else {
        curType = null;
        curIndi = null;
        curFam = null;
      }
      curTag1 = '';
      continue;
    }

    if (curType === 'INDI' && curIndi) {
      if (level === 1) {
        curTag1 = tag;
        if (tag === 'NAME') {
          const slashMatch = rest.match(/^(.*?)\/(.*?)\/?$/);
          const first = titleCaseTr(slashMatch ? slashMatch[1] : rest);
          const last = titleCaseTr(slashMatch ? slashMatch[2] : '');
          curIndi.names.push({ first, last });
        } else if (tag === 'SEX') {
          curIndi.sex = rest.toUpperCase();
        } else if (tag === 'NOTE') {
          curIndi.note = rest;
        }
      } else if (level === 2) {
        if (curTag1 === 'NAME' && tag === 'TYPE' && curIndi.names.length > 0) {
          curIndi.names[curIndi.names.length - 1].type = rest.toLowerCase();
        } else if (curTag1 === 'BIRT' && tag === 'DATE') {
          curIndi.birth = fromGedcomDate(rest);
        } else if (curTag1 === 'DEAT' && tag === 'DATE') {
          curIndi.death = fromGedcomDate(rest);
        }
      }
    } else if (curType === 'FAM' && curFam && level === 1) {
      if (tag === 'HUSB') curFam.husb = rest;
      else if (tag === 'WIFE') curFam.wife = rest;
      else if (tag === 'CHIL') curFam.children.push(rest);
    }
  }

  const personByXref = new Map<string, Person>();
  let idx = 1;
  for (const indi of indis.values()) {
    const primary = indi.names[0] ?? { first: 'İsimsiz', last: '' };
    const birthName = indi.names.find(
      (n, i) => i > 0 && (n.type === 'birth' || n.type === 'maiden'),
    );
    const id = `ged-${idx++}`;
    const p: Person = {
      id,
      isim: primary.first || 'İsimsiz',
      soyisim: primary.last,
      kizlikSoyisim: birthName?.last || undefined,
      anne: '',
      baba: '',
      dogumTarihi: indi.birth || undefined,
      vefatTarihi: indi.death || undefined,
      cinsiyet: indi.sex === 'F' ? 'k' : indi.sex === 'M' ? 'e' : '',
      not: indi.note || undefined,
      esIds: [],
    };
    personByXref.set(indi.xref, p);
  }

  for (const fam of fams) {
    const husb = fam.husb ? personByXref.get(fam.husb) : undefined;
    const wife = fam.wife ? personByXref.get(fam.wife) : undefined;
    if (husb && wife) {
      if (!husb.esIds!.includes(wife.id)) husb.esIds!.push(wife.id);
      if (!wife.esIds!.includes(husb.id)) wife.esIds!.push(husb.id);
    }
    for (const cx of fam.children) {
      const child = personByXref.get(cx);
      if (!child) continue;
      if (wife) {
        child.anne = wife.isim;
        child.anneId = wife.id;
      }
      if (husb) {
        child.baba = husb.isim;
        child.babaId = husb.id;
      }
    }
  }

  return Array.from(personByXref.values());
}
