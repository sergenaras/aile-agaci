import { SAMPLE_TREE } from '../data/sampleTree';
import { SAMPLE_ORG } from '../org/sampleOrg';
import type { OrgData, TreeData } from '../types';

const STORAGE_KEY = 'aile-agaci:v1';
const ORG_STORAGE_KEY = 'aile-agaci:org:v1';

export type SaveSource = 'file' | 'local';

function readLocal<T>(key: string, validator: (v: unknown) => v is T): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (validator(parsed)) return parsed;
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeLocal(key: string, data: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function isTreeData(v: unknown): v is TreeData {
  return Boolean(v && typeof v === 'object' && Array.isArray((v as TreeData).people));
}

function isOrgData(v: unknown): v is OrgData {
  return Boolean(v && typeof v === 'object' && Array.isArray((v as OrgData).members));
}

function isHttpOrigin(): boolean {
  return (
    typeof window !== 'undefined' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:')
  );
}

async function saveToServer(endpoint: string, data: unknown): Promise<boolean> {
  if (!isHttpOrigin()) return false;
  try {
    const res = await fetch(endpoint, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function loadTree(): Promise<{
  data: TreeData;
  source: 'file' | 'local' | 'sample';
}> {
  if (isHttpOrigin()) {
    try {
      const res = await fetch('/api/tree');
      if (res.ok) {
        const payload = (await res.json()) as { exists: boolean; data: unknown };
        if (payload.exists && isTreeData(payload.data)) {
          writeLocal(STORAGE_KEY, payload.data);
          return { data: payload.data, source: 'file' };
        }
        const local = readLocal(STORAGE_KEY, isTreeData);
        const initial = local ?? SAMPLE_TREE;
        await saveToServer('/api/tree', initial);
        writeLocal(STORAGE_KEY, initial);
        return { data: initial, source: local ? 'local' : 'sample' };
      }
    } catch {
      // Server unavailable
    }
  }

  const local = readLocal(STORAGE_KEY, isTreeData);
  if (local) return { data: local, source: 'local' };
  return { data: SAMPLE_TREE, source: 'sample' };
}

export async function saveTree(data: TreeData): Promise<SaveSource> {
  writeLocal(STORAGE_KEY, data);
  const ok = await saveToServer('/api/tree', data);
  return ok ? 'file' : 'local';
}

export async function loadOrg(): Promise<{
  data: OrgData;
  source: 'file' | 'local' | 'sample';
}> {
  if (isHttpOrigin()) {
    try {
      const res = await fetch('/api/tree?mode=org');
      if (res.ok) {
        const payload = (await res.json()) as { exists: boolean; data: unknown };
        if (payload.exists && isOrgData(payload.data)) {
          writeLocal(ORG_STORAGE_KEY, payload.data);
          return { data: payload.data, source: 'file' };
        }
        const local = readLocal(ORG_STORAGE_KEY, isOrgData);
        const initial = local ?? SAMPLE_ORG;
        await saveToServer('/api/tree?mode=org', initial);
        writeLocal(ORG_STORAGE_KEY, initial);
        return { data: initial, source: local ? 'local' : 'sample' };
      }
    } catch {
      // Server unavailable
    }
  }

  const local = readLocal(ORG_STORAGE_KEY, isOrgData);
  if (local) return { data: local, source: 'local' };
  return { data: SAMPLE_ORG, source: 'sample' };
}

export async function saveOrg(data: OrgData): Promise<SaveSource> {
  writeLocal(ORG_STORAGE_KEY, data);
  const ok = await saveToServer('/api/tree?mode=org', data);
  return ok ? 'file' : 'local';
}
