import type { FamilyGraph, Person } from '../types';
import { parseTrDate } from './dates';
import { fullName, normTr } from './normalize';

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  personId: string;
  message: string;
}

export function validateFamilyTree(
  people: Person[],
  graph: FamilyGraph,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  for (const p of people) {
    const name = fullName(p) || 'İsimsiz';
    const b = parseTrDate(p.dogumTarihi);
    const d = parseTrDate(p.vefatTarihi);

    if (b && d && d.year < b.year) {
      issues.push({
        id: `death-before-birth:${p.id}`,
        severity: 'error',
        personId: p.id,
        message: `${name}: vefat yılı (${d.year}) doğum yılından (${b.year}) önce.`,
      });
    }

    const link = graph.parentLinks[p.id];
    const checkParent = (parentId: string | null, roleLabel: 'anne' | 'baba') => {
      if (!parentId) return;
      const parent = graph.peopleById[parentId];
      if (!parent) return;
      const pb = parseTrDate(parent.dogumTarihi);
      const pd = parseTrDate(parent.vefatTarihi);

      if (b && pb) {
        const diff = b.year - pb.year;
        if (diff <= 0) {
          issues.push({
            id: `child-before-parent:${p.id}:${parentId}`,
            severity: 'error',
            personId: p.id,
            message: `${name} (${b.year}), ${roleLabel} ${fullName(parent)} (${pb.year}) ile aynı yıl veya daha önce doğmuş.`,
          });
        } else if (diff < 13) {
          issues.push({
            id: `young-parent:${p.id}:${parentId}`,
            severity: 'warning',
            personId: p.id,
            message: `${fullName(parent)}, ${name} doğduğunda ${diff} yaşındaydı.`,
          });
        } else if (
          (roleLabel === 'anne' && diff > 60) ||
          (roleLabel === 'baba' && diff > 85)
        ) {
          issues.push({
            id: `old-parent:${p.id}:${parentId}`,
            severity: 'warning',
            personId: p.id,
            message: `${fullName(parent)}, ${name} doğduğunda ${diff} yaşındaydı.`,
          });
        }
      }

      if (b && pd) {
        const maxDeathYear = roleLabel === 'baba' ? pd.year + 1 : pd.year;
        if (b.year > maxDeathYear) {
          issues.push({
            id: `born-after-parent-death:${p.id}:${parentId}`,
            severity: 'error',
            personId: p.id,
            message: `${name} (${b.year}), ${roleLabel} ${fullName(parent)} vefatından (${pd.year}) sonra doğmuş.`,
          });
        }
      }
    };

    if (link) {
      checkParent(link.motherId, 'anne');
      checkParent(link.fatherId, 'baba');
    }
  }

  // Ambiguous parent names
  for (const amb of graph.ambiguities) {
    const p = graph.peopleById[amb.personId];
    if (!p) continue;
    issues.push({
      id: `amb:${amb.personId}:${amb.field}`,
      severity: 'warning',
      personId: amb.personId,
      message: `${fullName(p)}: "${amb.query}" (${amb.field}) için birden fazla kart eşleşiyor.`,
    });
  }

  // Potential duplicates
  const seen = new Map<string, Person>();
  for (const p of people) {
    const full = normTr(fullName(p));
    if (!full) continue;
    const b = parseTrDate(p.dogumTarihi);
    const parentSig = `${normTr(p.anne)}|${normTr(p.baba)}`;
    const key = b
      ? `${full}|y:${b.year}`
      : parentSig !== '|'
        ? `${full}|p:${parentSig}`
        : '';
    if (!key) continue;

    const prev = seen.get(key);
    if (prev) {
      issues.push({
        id: `dup:${prev.id}:${p.id}`,
        severity: 'warning',
        personId: p.id,
        message: `${fullName(p)} için olası tekrar kart var.`,
      });
    } else {
      seen.set(key, p);
    }
  }

  return issues;
}
