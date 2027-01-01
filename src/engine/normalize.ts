import type { Person } from '../types';

export function normTr(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
}

export function titleCaseTr(value: string): string {
  const cleaned = value.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word) => {
      const [first, ...rest] = Array.from(word);
      if (!first) return '';
      return (
        first.toLocaleUpperCase('tr-TR') +
        rest.join('').toLocaleLowerCase('tr-TR')
      );
    })
    .join(' ');
}

export function fullName(person: Pick<Person, 'isim' | 'soyisim'>): string {
  const first = titleCaseTr(person.isim);
  const last = titleCaseTr(person.soyisim);
  return `${first} ${last}`.trim();
}

export function displayNameWithMaiden(
  person: Pick<Person, 'isim' | 'soyisim' | 'kizlikSoyisim'>,
  showMaiden = true,
): string {
  const first = titleCaseTr(person.isim);
  const last = titleCaseTr(person.soyisim);
  const maiden = titleCaseTr(person.kizlikSoyisim ?? '');
  if (showMaiden && maiden && normTr(maiden) !== normTr(last)) {
    return `${first} (${maiden}) ${last}`.trim();
  }
  return `${first} ${last}`.trim();
}

export function matchesName(person: Person, query: string): boolean {
  const q = normTr(query);
  if (!q) return false;
  const first = normTr(person.isim);
  const full = normTr(fullName(person));
  const maiden = person.kizlikSoyisim
    ? normTr(`${person.isim} ${person.kizlikSoyisim}`)
    : '';
  return first === q || full === q || (maiden !== '' && maiden === q);
}
