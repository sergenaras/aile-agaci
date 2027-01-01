export interface ParsedDate {
  year: number;
  month?: number;
  day?: number;
}

export function parseTrDate(raw?: string): ParsedDate | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;

  // GG.AA.YYYY or GG/AA/YYYY
  const dmy = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // YYYY-MM-DD
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // Standalone 4-digit year
  const yr = s.match(/^(\d{4})$/);
  if (yr) {
    return { year: Number(yr[1]) };
  }

  return null;
}

export function computeAge(
  birthRaw?: string,
  deathRaw?: string,
  now: Date = new Date(),
): number | null {
  const birth = parseTrDate(birthRaw);
  if (!birth) return null;

  if (deathRaw && deathRaw.trim()) {
    const death = parseTrDate(deathRaw);
    if (!death) return null;
    let age = death.year - birth.year;
    if (birth.month && birth.day && death.month && death.day) {
      if (
        death.month < birth.month ||
        (death.month === birth.month && death.day < birth.day)
      ) {
        age -= 1;
      }
    }
    return age >= 0 && age <= 130 ? age : null;
  }

  // Living person: compute exact age only when full day/month/year is known
  if (birth.month && birth.day) {
    let age = now.getFullYear() - birth.year;
    const curMonth = now.getMonth() + 1;
    const curDay = now.getDate();
    if (curMonth < birth.month || (curMonth === birth.month && curDay < birth.day)) {
      age -= 1;
    }
    return age >= 0 && age <= 130 ? age : null;
  }

  return null;
}

export function formatLifeSummary(
  dogumTarihi?: string,
  vefatTarihi?: string,
  now: Date = new Date(),
): string {
  const b = (dogumTarihi ?? '').trim();
  const d = (vefatTarihi ?? '').trim();
  const age = computeAge(b, d, now);

  if (b && d) {
    return age !== null ? `${b} – ${d} (${age})` : `${b} – ${d}`;
  }
  if (d) {
    return `v. ${d}`;
  }
  if (b) {
    return age !== null ? `${b} (${age})` : b;
  }
  return '';
}
