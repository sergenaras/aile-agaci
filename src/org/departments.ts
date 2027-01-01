import { normTr } from '../engine/normalize';

export const PRESET_DEPARTMENTS = [
  'Yönetim',
  'Mühendislik',
  'Ürün',
  'Tasarım',
  'Pazarlama',
  'Satış',
  'Operasyon',
  'İnsan Kaynakları',
];

const DEPARTMENT_COLORS: Record<string, string> = {
  yönetim: '#1f2937',
  mühendislik: '#1d4ed8',
  ürün: '#0f766e',
  tasarım: '#7c3aed',
  pazarlama: '#be185d',
  satış: '#b45309',
  operasyon: '#0369a1',
  'insan kaynakları': '#15803d',
};

const FALLBACK_PALETTE = [
  '#2563eb',
  '#0d9488',
  '#9333ea',
  '#db2777',
  '#d97706',
  '#0284c7',
  '#16a34a',
  '#4f46e5',
];

export function getDepartmentColor(departman?: string): string {
  const key = normTr(departman ?? '');
  if (!key) return '#6b7280';
  if (DEPARTMENT_COLORS[key]) return DEPARTMENT_COLORS[key];

  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
}
