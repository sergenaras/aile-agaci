import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SAMPLE_TREE } from './data/sampleTree';
import {
  alignColumn,
  alignRow,
  distributeHorizontally,
  distributeVertically,
  spaceHorizontally,
  spaceVertically,
  type PositionMap,
} from './engine/arrange';
import { computeVisiblePeople, type FocusMode, type FocusState } from './engine/focus';
import { decodeGedcomBuffer, exportGedcom, importGedcom } from './engine/gedcom';
import { computeFamilyGraph } from './engine/graph';
import { findKinship } from './engine/kinship';
import { computeFamilyLayout } from './engine/layout';
import {
  displayNameWithMaiden,
  fullName,
  normTr,
  titleCaseTr,
} from './engine/normalize';
import { validateFamilyTree } from './engine/validation';
import { getDepartmentColor } from './org/departments';
import { computeOrgGraph, computeVisibleOrgMembers } from './org/orgGraph';
import { computeOrgLayout } from './org/orgLayout';
import { SAMPLE_ORG } from './org/sampleOrg';
import { loadOrg, loadTree, saveOrg, saveTree } from './storage/persistence';
import type {
  AppMode,
  OrgData,
  OrgDirection,
  OrgMember,
  Person,
  TreeData,
} from './types';
import { OrgCanvas } from './components/OrgCanvas';
import { OrgDrawer, type OrgDraft } from './components/OrgDrawer';
import { PersonDrawer, type PersonDraft } from './components/PersonDrawer';
import { TreeCanvas, type TreeCanvasHandle } from './components/TreeCanvas';

const MAX_HISTORY = 50;

const FOCUS_LABELS: Record<FocusMode, string> = {
  all: 'Tümü',
  ancestors: 'Sadece atalar',
  descendants: 'Sadece alt soy',
  hourglass: 'Yakın soy',
  ancestors_siblings: 'Kişi, kardeşleri ve ataları',
};

function createId(prefix = 'p'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function App() {
  const [appMode, setAppMode] = useState<AppMode>('family');

  // Family state
  const [people, setPeople] = useState<Person[]>([]);
  const [past, setPast] = useState<Person[][]>([]);
  const [future, setFuture] = useState<Person[][]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [drawerMode, setDrawerMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [quickDraft, setQuickDraft] = useState<Partial<PersonDraft> | undefined>();
  const [focus, setFocus] = useState<FocusState | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [kinshipOpen, setKinshipOpen] = useState(false);
  const [kinshipFromId, setKinshipFromId] = useState<string>('');
  const [kinshipToId, setKinshipToId] = useState<string>('');
  const [validationOpen, setValidationOpen] = useState(false);

  // Org state
  const [orgMembers, setOrgMembers] = useState<OrgMember[]>([]);
  const [orgPast, setOrgPast] = useState<OrgMember[][]>([]);
  const [orgFuture, setOrgFuture] = useState<OrgMember[][]>([]);
  const [orgSelectedIds, setOrgSelectedIds] = useState<Set<string>>(() => new Set());
  const [orgDrawerMode, setOrgDrawerMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [orgQuickDraft, setOrgQuickDraft] = useState<Partial<OrgDraft> | undefined>();
  const [orgDirection, setOrgDirection] = useState<OrgDirection>('vertical');
  const [orgShowMatrix, setOrgShowMatrix] = useState(true);
  const [orgDepartmentFilter, setOrgDepartmentFilter] = useState<string | null>(null);
  const [orgFocusId, setOrgFocusId] = useState<string | null>(null);
  const [orgCollapsedIds, setOrgCollapsedIds] = useState<Set<string>>(() => new Set());

  // Shared UI state
  const [loaded, setLoaded] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [selectionMode, setSelectionMode] = useState(false);
  const [spacingPx, setSpacingPx] = useState(64);
  const [search, setSearch] = useState('');
  const [printSvg, setPrintSvg] = useState<string | null>(null);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);

  const familyCanvasRef = useRef<TreeCanvasHandle | null>(null);
  const orgCanvasRef = useRef<TreeCanvasHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gedcomInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const orgSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    Promise.all([loadTree(), loadOrg()]).then(([treeRes, orgRes]) => {
      setPeople(treeRes.data.people);
      setOrgMembers(orgRes.data.members);
      setLoaded(true);
    });
  }, []);

  const persistFamily = useCallback((nextPeople: Person[]) => {
    setSaveStatus('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      await saveTree({ version: 1, people: nextPeople });
      setSaveStatus('saved');
    }, 250);
  }, []);

  const persistOrg = useCallback((nextMembers: OrgMember[]) => {
    setSaveStatus('saving');
    if (orgSaveTimerRef.current) window.clearTimeout(orgSaveTimerRef.current);
    orgSaveTimerRef.current = window.setTimeout(async () => {
      await saveOrg({ version: 1, members: nextMembers });
      setSaveStatus('saved');
    }, 250);
  }, []);

  const updatePeople = useCallback(
    (updater: (prev: Person[]) => Person[]) => {
      setPeople((prev) => {
        const next = updater(prev);
        setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), prev]);
        setFuture([]);
        persistFamily(next);
        return next;
      });
    },
    [persistFamily],
  );

  const updateOrgMembers = useCallback(
    (updater: (prev: OrgMember[]) => OrgMember[]) => {
      setOrgMembers((prev) => {
        const next = updater(prev);
        setOrgPast((h) => [...h.slice(-(MAX_HISTORY - 1)), prev]);
        setOrgFuture([]);
        persistOrg(next);
        return next;
      });
    },
    [persistOrg],
  );

  const handleUndo = useCallback(() => {
    if (appMode === 'family') {
      setPast((prevPast) => {
        if (prevPast.length === 0) return prevPast;
        const previous = prevPast[prevPast.length - 1];
        setPeople((current) => {
          setFuture((f) => [current, ...f.slice(0, MAX_HISTORY - 1)]);
          persistFamily(previous);
          return previous;
        });
        return prevPast.slice(0, -1);
      });
    } else {
      setOrgPast((prevPast) => {
        if (prevPast.length === 0) return prevPast;
        const previous = prevPast[prevPast.length - 1];
        setOrgMembers((current) => {
          setOrgFuture((f) => [current, ...f.slice(0, MAX_HISTORY - 1)]);
          persistOrg(previous);
          return previous;
        });
        return prevPast.slice(0, -1);
      });
    }
  }, [appMode, persistFamily, persistOrg]);

  const handleRedo = useCallback(() => {
    if (appMode === 'family') {
      setFuture((prevFuture) => {
        if (prevFuture.length === 0) return prevFuture;
        const next = prevFuture[0];
        setPeople((current) => {
          setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), current]);
          persistFamily(next);
          return next;
        });
        return prevFuture.slice(1);
      });
    } else {
      setOrgFuture((prevFuture) => {
        if (prevFuture.length === 0) return prevFuture;
        const next = prevFuture[0];
        setOrgMembers((current) => {
          setOrgPast((p) => [...p.slice(-(MAX_HISTORY - 1)), current]);
          persistOrg(next);
          return next;
        });
        return prevFuture.slice(1);
      });
    }
  }, [appMode, persistFamily, persistOrg]);

  // Family computed
  const fullGraph = useMemo(() => computeFamilyGraph(people), [people]);
  const visibility = useMemo(
    () => computeVisiblePeople(people, fullGraph, focus, collapsedIds),
    [collapsedIds, focus, fullGraph, people],
  );
  const visibleGraph = useMemo(
    () => computeFamilyGraph(visibility.visiblePeople),
    [visibility.visiblePeople],
  );
  const layout = useMemo(
    () => computeFamilyLayout(visibility.visiblePeople, visibleGraph),
    [visibility.visiblePeople, visibleGraph],
  );
  const validationIssues = useMemo(
    () => validateFamilyTree(people, fullGraph),
    [fullGraph, people],
  );
  const kinshipResult = useMemo(() => {
    if (!kinshipOpen || !kinshipFromId || !kinshipToId) return null;
    return findKinship(kinshipFromId, kinshipToId, fullGraph);
  }, [fullGraph, kinshipFromId, kinshipOpen, kinshipToId]);
  const kinshipPathNodeIds = useMemo(
    () => (kinshipResult ? new Set(kinshipResult.nodeIds) : undefined),
    [kinshipResult],
  );

  // Org computed
  const fullOrgGraph = useMemo(() => computeOrgGraph(orgMembers), [orgMembers]);
  const orgVisibility = useMemo(
    () => computeVisibleOrgMembers(orgMembers, fullOrgGraph, orgFocusId, orgCollapsedIds),
    [fullOrgGraph, orgCollapsedIds, orgFocusId, orgMembers],
  );
  const visibleOrgGraph = useMemo(
    () => computeOrgGraph(orgVisibility.visibleMembers),
    [orgVisibility.visibleMembers],
  );
  const orgLayout = useMemo(
    () => computeOrgLayout(orgVisibility.visibleMembers, visibleOrgGraph, orgDirection),
    [orgDirection, orgVisibility.visibleMembers, visibleOrgGraph],
  );
  const orgDeptCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of orgMembers) {
      const d = m.departman.trim();
      if (!d) continue;
      map.set(d, (map.get(d) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, count]) => ({
      name,
      count,
      color: getDepartmentColor(name),
    }));
  }, [orgMembers]);

  // Active mode derived helpers
  const activeCanvasRef = appMode === 'family' ? familyCanvasRef : orgCanvasRef;
  const activeSelectedIds = appMode === 'family' ? selectedIds : orgSelectedIds;
  const activeNodes = appMode === 'family' ? layout.nodes : orgLayout.nodes;
  const activePast = appMode === 'family' ? past : orgPast;
  const activeFuture = appMode === 'family' ? future : orgFuture;
  const activeCount = appMode === 'family' ? people.length : orgMembers.length;
  const hasActiveFocus = appMode === 'family' ? focus !== null : orgFocusId !== null;
  const hasManualPositions = useMemo(
    () =>
      appMode === 'family'
        ? people.some((p) => Boolean(p.manualPos))
        : orgMembers.some((m) => Boolean(m.manualPos)),
    [appMode, orgMembers, people],
  );

  const primarySelectedId =
    activeSelectedIds.size === 1 ? Array.from(activeSelectedIds)[0] : null;
  const selectedPerson =
    appMode === 'family' && primarySelectedId
      ? fullGraph.peopleById[primarySelectedId] ?? null
      : null;
  const selectedOrgMember =
    appMode === 'org' && primarySelectedId
      ? fullOrgGraph.membersById[primarySelectedId] ?? null
      : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if (!typing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if (!typing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.key === 'Escape') {
        setDrawerMode('closed');
        setOrgDrawerMode('closed');
        setSelectedIds(new Set());
        setOrgSelectedIds(new Set());
        setSelectionMode(false);
        setFileMenuOpen(false);
        setValidationOpen(false);
      } else if (!typing && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        setSelectionMode(false);
        if (appMode === 'family') {
          setSelectedIds(new Set());
          setQuickDraft(undefined);
          setDrawerMode('create');
        } else {
          setOrgSelectedIds(new Set());
          setOrgQuickDraft(undefined);
          setOrgDrawerMode('create');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appMode, handleRedo, handleUndo]);

  useEffect(() => {
    const onDocClick = () => setFileMenuOpen(false);
    if (fileMenuOpen) {
      window.addEventListener('click', onDocClick);
      return () => window.removeEventListener('click', onDocClick);
    }
  }, [fileMenuOpen]);

  useEffect(() => {
    const onAfterPrint = () => setPrintSvg(null);
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  const handleSelectEntity = useCallback(
    (id: string | null, additive = false) => {
      const setSel = appMode === 'family' ? setSelectedIds : setOrgSelectedIds;
      const setDMode = appMode === 'family' ? setDrawerMode : setOrgDrawerMode;
      const dMode = appMode === 'family' ? drawerMode : orgDrawerMode;

      if (id === null) {
        if (!selectionMode) {
          setSel(new Set());
          if (dMode === 'edit') setDMode('closed');
        }
        return;
      }

      if (selectionMode || additive) {
        setSel((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        });
        setDMode('closed');
        return;
      }

      setSel(new Set([id]));
      setDMode('edit');
    },
    [appMode, drawerMode, orgDrawerMode, selectionMode],
  );

  const handleMarqueeSelect = useCallback(
    (ids: string[], additive: boolean) => {
      const setSel = appMode === 'family' ? setSelectedIds : setOrgSelectedIds;
      const setDMode = appMode === 'family' ? setDrawerMode : setOrgDrawerMode;
      setSel((prev) => {
        const next = additive ? new Set(prev) : new Set<string>();
        for (const id of ids) next.add(id);
        return next;
      });
      if (ids.length > 0) setDMode('closed');
    },
    [appMode],
  );

  const applyPositions = useCallback(
    (posMap: PositionMap) => {
      if (Object.keys(posMap).length === 0) return;
      if (appMode === 'family') {
        updatePeople((prev) =>
          prev.map((p) => (posMap[p.id] ? { ...p, manualPos: posMap[p.id] } : p)),
        );
      } else {
        updateOrgMembers((prev) =>
          prev.map((m) => (posMap[m.id] ? { ...m, manualPos: posMap[m.id] } : m)),
        );
      }
    },
    [appMode, updateOrgMembers, updatePeople],
  );

  const handleMoveEntities = useCallback(
    (ids: string[], dx: number, dy: number) => {
      const posMap: PositionMap = {};
      for (const id of ids) {
        const node = activeNodes[id];
        if (node) posMap[id] = { x: node.x + dx, y: node.y + dy };
      }
      applyPositions(posMap);
    },
    [activeNodes, applyPositions],
  );

  // Family save/delete
  const handleSavePerson = (draft: PersonDraft, existingId?: string) => {
    const { surnameHint: _ignored, ...rest } = draft;
    const normalizedDraft = {
      ...rest,
      isim: titleCaseTr(draft.isim),
      soyisim: titleCaseTr(draft.soyisim),
      kizlikSoyisim: titleCaseTr(draft.kizlikSoyisim),
      anne: titleCaseTr(draft.anne),
      baba: titleCaseTr(draft.baba),
    };
    if (existingId) {
      updatePeople((prev) =>
        prev.map((p) => {
          if (p.id === existingId) return { ...p, ...normalizedDraft };
          const wantsLink = normalizedDraft.esIds.includes(p.id);
          const hasLink = (p.esIds ?? []).includes(existingId);
          if (wantsLink && !hasLink) return { ...p, esIds: [...(p.esIds ?? []), existingId] };
          if (!wantsLink && hasLink) {
            return { ...p, esIds: (p.esIds ?? []).filter((id) => id !== existingId) };
          }
          return p;
        }),
      );
      setSelectedIds(new Set([existingId]));
      setDrawerMode('edit');
    } else {
      const newId = createId('p');
      const created: Person = { id: newId, ...normalizedDraft };
      updatePeople((prev) => {
        const next = prev.map((p) =>
          normalizedDraft.esIds.includes(p.id)
            ? { ...p, esIds: [...(p.esIds ?? []), newId] }
            : p,
        );
        return [...next, created];
      });
      setSelectedIds(new Set([newId]));
      setDrawerMode('edit');
      window.setTimeout(() => familyCanvasRef.current?.focusNode(newId), 40);
    }
  };

  const handleDeletePerson = (id: string) => {
    updatePeople((prev) =>
      prev
        .filter((p) => p.id !== id)
        .map((p) => ({
          ...p,
          anneId: p.anneId === id ? null : p.anneId,
          babaId: p.babaId === id ? null : p.babaId,
          esIds: p.esIds?.filter((sid) => sid !== id),
        })),
    );
    setSelectedIds(new Set());
    setDrawerMode('closed');
  };

  // Org save/delete
  const handleSaveOrgMember = (draft: OrgDraft, existingId?: string) => {
    if (existingId) {
      updateOrgMembers((prev) =>
        prev.map((m) => (m.id === existingId ? { ...m, ...draft } : m)),
      );
      setOrgSelectedIds(new Set([existingId]));
      setOrgDrawerMode('edit');
    } else {
      const newId = createId('o');
      const created: OrgMember = { id: newId, ...draft };
      updateOrgMembers((prev) => [...prev, created]);
      setOrgSelectedIds(new Set([newId]));
      setOrgDrawerMode('edit');
      window.setTimeout(() => orgCanvasRef.current?.focusNode(newId), 40);
    }
  };

  const handleDeleteOrgMember = (id: string) => {
    updateOrgMembers((prev) =>
      prev
        .filter((m) => m.id !== id)
        .map((m) => ({
          ...m,
          yoneticiId: m.yoneticiId === id ? null : m.yoneticiId,
          matrisYoneticiIds: m.matrisYoneticiIds?.filter((mid) => mid !== id),
        })),
    );
    setOrgSelectedIds(new Set());
    setOrgDrawerMode('closed');
  };

  const handleResetPositions = () => {
    if (appMode === 'family') {
      updatePeople((prev) => prev.map((p) => ({ ...p, manualPos: null })));
    } else {
      updateOrgMembers((prev) => prev.map((m) => ({ ...m, manualPos: null })));
    }
    window.setTimeout(() => activeCanvasRef.current?.fitToView(), 40);
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    const q = normTr(value);
    if (!q) return;
    if (appMode === 'family') {
      const match = people.find((p) =>
        normTr(displayNameWithMaiden(p)).includes(q),
      );
      if (match) {
        setSelectedIds(new Set([match.id]));
        familyCanvasRef.current?.focusNode(match.id);
      }
    } else {
      const match = orgMembers.find(
        (m) =>
          normTr(fullName(m)).includes(q) ||
          normTr(m.unvan).includes(q) ||
          normTr(m.departman).includes(q),
      );
      if (match) {
        setOrgSelectedIds(new Set([match.id]));
        orgCanvasRef.current?.focusNode(match.id);
      }
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<TreeData & OrgData>;
      if (appMode === 'family' && Array.isArray(parsed.people)) {
        updatePeople(() => parsed.people!);
        setSelectedIds(new Set());
        setDrawerMode('closed');
        setFocus(null);
        setCollapsedIds(new Set());
        window.setTimeout(() => familyCanvasRef.current?.fitToView(), 40);
      } else if (appMode === 'org' && Array.isArray(parsed.members)) {
        updateOrgMembers(() => parsed.members!);
        setOrgSelectedIds(new Set());
        setOrgDrawerMode('closed');
        setOrgFocusId(null);
        setOrgCollapsedIds(new Set());
        window.setTimeout(() => orgCanvasRef.current?.fitToView(), 40);
      }
    } catch {
      // ignore invalid JSON file
    }
  };

  const handleImportGedcom = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const text = decodeGedcomBuffer(buffer);
      const imported = importGedcom(text);
      if (imported.length > 0) {
        updatePeople(() => imported);
        setSelectedIds(new Set());
        setDrawerMode('closed');
        setFocus(null);
        setCollapsedIds(new Set());
        window.setTimeout(() => familyCanvasRef.current?.fitToView(), 40);
      }
    } catch {
      // ignore invalid GEDCOM file
    }
  };

  const handlePrint = () => {
    const svg = activeCanvasRef.current?.buildExportSvg();
    if (!svg) return;
    setPrintSvg(svg);
    window.requestAnimationFrame(() => window.print());
  };

  const openKinshipWith = (fromId?: string) => {
    setKinshipOpen(true);
    setValidationOpen(false);
    const defaultFrom = fromId ?? primarySelectedId ?? people[0]?.id ?? '';
    setKinshipFromId(defaultFrom);
    if (!kinshipToId || kinshipToId === defaultFrom) {
      const other = people.find((p) => p.id !== defaultFrom);
      setKinshipToId(other?.id ?? defaultFrom);
    }
  };

  const handleToggleTopFocus = () => {
    if (appMode === 'family') {
      if (focus) {
        setFocus(null);
        window.setTimeout(() => familyCanvasRef.current?.fitToView(), 40);
        return;
      }
      if (!primarySelectedId) return;
      setFocus({ personId: primarySelectedId, mode: 'ancestors_siblings' });
      window.setTimeout(() => familyCanvasRef.current?.fitToView(), 40);
    } else {
      if (orgFocusId) {
        setOrgFocusId(null);
        window.setTimeout(() => orgCanvasRef.current?.fitToView(), 40);
        return;
      }
      if (!primarySelectedId) return;
      setOrgFocusId(primarySelectedId);
      window.setTimeout(() => orgCanvasRef.current?.fitToView(), 40);
    }
  };

  const handleDistribute = () => {
    const ids = Array.from(activeSelectedIds);
    const active = ids.map((id) => activeNodes[id]).filter(Boolean);
    if (active.length < 3) return;
    const minX = Math.min(...active.map((n) => n.x));
    const maxX = Math.max(...active.map((n) => n.x));
    const minY = Math.min(...active.map((n) => n.y));
    const maxY = Math.max(...active.map((n) => n.y));
    if (maxX - minX >= maxY - minY) {
      applyPositions(distributeHorizontally(ids, activeNodes));
    } else {
      applyPositions(distributeVertically(ids, activeNodes));
    }
  };

  const switchMode = (nextMode: AppMode) => {
    if (nextMode === appMode) return;
    setAppMode(nextMode);
    setSelectionMode(false);
    setFileMenuOpen(false);
    setValidationOpen(false);
    setSearch('');
    window.setTimeout(() => {
      if (nextMode === 'family') familyCanvasRef.current?.fitToView();
      else orgCanvasRef.current?.fitToView();
    }, 40);
  };

  const focusPerson = focus ? fullGraph.peopleById[focus.personId] : null;
  const focusOrgMember = orgFocusId ? fullOrgGraph.membersById[orgFocusId] : null;
  const selectedIdArray = useMemo(
    () => Array.from(activeSelectedIds),
    [activeSelectedIds],
  );

  return (
    <>
      <div className="app-shell">
        <header className="topbar">
          <div className="topbar-left">
            <div className="mode-switch" role="tablist" aria-label="Çalışma modu">
              <button
                type="button"
                role="tab"
                aria-selected={appMode === 'family'}
                className={appMode === 'family' ? 'active' : ''}
                onClick={() => switchMode('family')}
              >
                Aile
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={appMode === 'org'}
                className={appMode === 'org' ? 'active' : ''}
                onClick={() => switchMode('org')}
              >
                Organizasyon
              </button>
            </div>

            <span className="status-badge">
              {saveStatus === 'saving'
                ? 'Kaydediliyor...'
                : saveStatus === 'saved'
                  ? 'Kaydedildi'
                  : `${activeCount} ${appMode === 'family' ? 'kişi' : 'pozisyon'}`}
            </span>
          </div>

          <div className="topbar-actions">
            <input
              id="search-people"
              name="search"
              type="search"
              className="search-input"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={appMode === 'family' ? 'Kişi ara...' : 'Kişi, ünvan, birim...'}
              aria-label="Ara"
            />

            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setSelectionMode(false);
                if (appMode === 'family') {
                  setSelectedIds(new Set());
                  setQuickDraft(undefined);
                  setDrawerMode('create');
                } else {
                  setOrgSelectedIds(new Set());
                  setOrgQuickDraft(undefined);
                  setOrgDrawerMode('create');
                }
              }}
            >
              {appMode === 'family' ? '+ Kişi ekle' : '+ Pozisyon ekle'}
            </button>

            <button
              type="button"
              className={`btn-ghost ${hasActiveFocus ? 'btn-focus-active' : ''}`}
              disabled={!hasActiveFocus && !primarySelectedId}
              onClick={handleToggleTopFocus}
              title={
                appMode === 'family'
                  ? 'Seçili kişi, kardeşleri ve üst atalarını göster'
                  : 'Seçili kişi, ekip arkadaşları ve üst yöneticilerini göster'
              }
            >
              {hasActiveFocus ? 'Odak boz' : 'Odakla'}
            </button>

            <button
              type="button"
              className={`btn-ghost ${selectionMode ? 'is-active' : ''}`}
              onClick={() => {
                setSelectionMode((v) => !v);
                setDrawerMode('closed');
                setOrgDrawerMode('closed');
              }}
              title="Birden fazla kart seçip hizalamak veya birlikte taşımak için (veya Shift + sürükle)"
            >
              Toplu seç
            </button>

            {appMode === 'family' && (
              <>
                <button
                  type="button"
                  className={`btn-ghost ${kinshipOpen ? 'is-active' : ''}`}
                  disabled={people.length < 2}
                  onClick={() => {
                    if (kinshipOpen) setKinshipOpen(false);
                    else openKinshipWith();
                  }}
                >
                  Akrabalık
                </button>

                <div className="popover-anchor">
                  <button
                    type="button"
                    className={`btn-ghost ${validationOpen ? 'is-active' : ''}`}
                    onClick={() => {
                      setValidationOpen((v) => !v);
                      setFileMenuOpen(false);
                    }}
                  >
                    Kontrol
                    {validationIssues.length > 0 && (
                      <span className="count-pill">{validationIssues.length}</span>
                    )}
                  </button>

                  {validationOpen && (
                    <div className="validation-popover" role="dialog" aria-label="Veri kontrolü">
                      <div className="popover-header">
                        <strong>Veri kontrolü</strong>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => setValidationOpen(false)}
                          aria-label="Kapat"
                        >
                          ✕
                        </button>
                      </div>
                      {validationIssues.length === 0 ? (
                        <p className="popover-empty">
                          Veri tutarlılığı kontrolünde sorun bulunamadı.
                        </p>
                      ) : (
                        <ul className="issue-list">
                          {validationIssues.map((issue) => (
                            <li key={issue.id}>
                              <button
                                type="button"
                                className={`issue-btn is-${issue.severity}`}
                                onClick={() => {
                                  handleSelectEntity(issue.personId);
                                  familyCanvasRef.current?.focusNode(issue.personId);
                                  setValidationOpen(false);
                                }}
                              >
                                {issue.message}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}

            <button
              type="button"
              className="btn-ghost"
              disabled={activePast.length === 0}
              onClick={handleUndo}
              title="Geri al (Cmd/Ctrl+Z)"
            >
              Geri al
            </button>

            {activeFuture.length > 0 && (
              <button
                type="button"
                className="btn-ghost"
                onClick={handleRedo}
                title="Yinele"
              >
                Yinele
              </button>
            )}

            <div className="popover-anchor" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className={`btn-ghost ${fileMenuOpen ? 'is-active' : ''}`}
                onClick={() => {
                  setFileMenuOpen((v) => !v);
                  setValidationOpen(false);
                }}
              >
                Dosya ▾
              </button>

              {fileMenuOpen && (
                <div className="dropdown-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={activeCount === 0}
                    onClick={() => {
                      setFileMenuOpen(false);
                      handlePrint();
                    }}
                  >
                    Yazdır / PDF
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={activeCount === 0}
                    onClick={() => {
                      setFileMenuOpen(false);
                      const svg = activeCanvasRef.current?.buildExportSvg();
                      if (svg) {
                        downloadText(
                          appMode === 'family' ? 'aile-agaci.svg' : 'organizasyon.svg',
                          svg,
                          'image/svg+xml',
                        );
                      }
                    }}
                  >
                    SVG indir
                  </button>
                  <div className="menu-divider" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setFileMenuOpen(false);
                      if (appMode === 'family') {
                        downloadText(
                          'aile-agaci.json',
                          JSON.stringify({ version: 1, people }, null, 2),
                          'application/json',
                        );
                      } else {
                        downloadText(
                          'organizasyon.json',
                          JSON.stringify({ version: 1, members: orgMembers }, null, 2),
                          'application/json',
                        );
                      }
                    }}
                  >
                    JSON indir
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setFileMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                  >
                    JSON yükle
                  </button>
                  {appMode === 'family' && (
                    <>
                      <div className="menu-divider" />
                      <button
                        type="button"
                        role="menuitem"
                        disabled={people.length === 0}
                        onClick={() => {
                          setFileMenuOpen(false);
                          const ged = exportGedcom(people, fullGraph);
                          downloadText('aile-agaci.ged', ged, 'text/plain;charset=utf-8');
                        }}
                      >
                        GEDCOM (.ged) indir
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setFileMenuOpen(false);
                          gedcomInputRef.current?.click();
                        }}
                      >
                        GEDCOM (.ged) yükle
                      </button>
                    </>
                  )}
                  <div className="menu-divider" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setFileMenuOpen(false);
                      if (appMode === 'family') {
                        updatePeople(() => SAMPLE_TREE.people);
                        setSelectedIds(new Set());
                        setDrawerMode('closed');
                        setFocus(null);
                        setCollapsedIds(new Set());
                        window.setTimeout(() => familyCanvasRef.current?.fitToView(), 40);
                      } else {
                        updateOrgMembers(() => SAMPLE_ORG.members);
                        setOrgSelectedIds(new Set());
                        setOrgDrawerMode('closed');
                        setOrgFocusId(null);
                        setOrgCollapsedIds(new Set());
                        setOrgDepartmentFilter(null);
                        window.setTimeout(() => orgCanvasRef.current?.fitToView(), 40);
                      }
                      setSelectionMode(false);
                    }}
                  >
                    {appMode === 'family' ? 'Örnek ağaç' : 'Örnek şirket'}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setFileMenuOpen(false);
                      if (appMode === 'family') {
                        updatePeople(() => []);
                        setSelectedIds(new Set());
                        setDrawerMode('closed');
                        setFocus(null);
                        setCollapsedIds(new Set());
                      } else {
                        updateOrgMembers(() => []);
                        setOrgSelectedIds(new Set());
                        setOrgDrawerMode('closed');
                        setOrgFocusId(null);
                        setOrgCollapsedIds(new Set());
                        setOrgDepartmentFilter(null);
                      }
                      setSelectionMode(false);
                    }}
                  >
                    Temizle
                  </button>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              id="import-json-input"
              name="importJson"
              type="file"
              accept="application/json,.json"
              hidden
              onChange={handleImportJson}
            />
            <input
              ref={gedcomInputRef}
              id="import-gedcom-input"
              name="importGedcom"
              type="file"
              accept=".ged,text/plain"
              hidden
              onChange={handleImportGedcom}
            />
          </div>
        </header>

        <main className="workspace">
          {appMode === 'family' && kinshipOpen && people.length >= 2 && (
            <div className="kinship-bar" role="region" aria-label="Akrabalık hesaplayıcı">
              <div className="kinship-controls">
                <select
                  id="kinship-from"
                  name="kinshipFrom"
                  aria-label="Kişi 1"
                  value={kinshipFromId}
                  onChange={(e) => setKinshipFromId(e.target.value)}
                >
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {fullName(p)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-ghost swap-btn"
                  title="Kişileri değiştir"
                  onClick={() => {
                    setKinshipFromId(kinshipToId);
                    setKinshipToId(kinshipFromId);
                  }}
                >
                  ⇄
                </button>
                <select
                  id="kinship-to"
                  name="kinshipTo"
                  aria-label="Kişi 2"
                  value={kinshipToId}
                  onChange={(e) => setKinshipToId(e.target.value)}
                >
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {fullName(p)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setKinshipOpen(false)}
                  aria-label="Akrabalık panelini kapat"
                >
                  ✕
                </button>
              </div>
              <div className="kinship-result">
                {kinshipResult ? (
                  <>
                    <strong>{kinshipResult.term}</strong>
                    <span>{kinshipResult.summary}</span>
                  </>
                ) : (
                  <span>Ağaçta doğrudan bağlantı bulunamadı.</span>
                )}
              </div>
            </div>
          )}

          {appMode === 'family' && focus && focusPerson && (
            <div className="focus-banner">
              <span>
                Odak: <strong>{fullName(focusPerson)}</strong> ({FOCUS_LABELS[focus.mode]})
              </span>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setFocus(null);
                  window.setTimeout(() => familyCanvasRef.current?.fitToView(), 40);
                }}
              >
                Tümünü göster
              </button>
            </div>
          )}

          {appMode === 'org' && orgFocusId && focusOrgMember && (
            <div className="focus-banner">
              <span>
                Odak: <strong>{fullName(focusOrgMember) || focusOrgMember.unvan}</strong> (Raporlama zinciri)
              </span>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setOrgFocusId(null);
                  window.setTimeout(() => orgCanvasRef.current?.fitToView(), 40);
                }}
              >
                Tümünü göster
              </button>
            </div>
          )}

          {(activeSelectedIds.size >= 2 || selectionMode) && (
            <div className="selection-bar" role="region" aria-label="Toplu düzenleme">
              {activeSelectedIds.size < 2 ? (
                <span className="selection-hint">
                  Kartlara tıklayın veya alanda sürükleyerek en az 2 kart seçin ({activeSelectedIds.size} seçili)
                </span>
              ) : (
                <>
                  <strong>{activeSelectedIds.size} kart seçili</strong>
                  <button
                    type="button"
                    onClick={() => applyPositions(alignRow(selectedIdArray, activeNodes))}
                  >
                    Aynı satır
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPositions(alignColumn(selectedIdArray, activeNodes))}
                  >
                    Aynı sütun
                  </button>
                  <label className="spacing-control" htmlFor="selection-spacing">
                    <span>Aralık</span>
                    <input
                      id="selection-spacing"
                      name="selectionSpacing"
                      type="number"
                      min={0}
                      max={400}
                      step={8}
                      value={spacingPx}
                      onChange={(e) => setSpacingPx(Number(e.target.value) || 0)}
                    />
                    <span>px</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      applyPositions(
                        spaceHorizontally(selectedIdArray, activeNodes, spacingPx),
                      )
                    }
                  >
                    Yatay arala
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      applyPositions(
                        spaceVertically(selectedIdArray, activeNodes, spacingPx),
                      )
                    }
                  >
                    Dikey arala
                  </button>
                  {activeSelectedIds.size >= 3 && (
                    <button type="button" onClick={handleDistribute}>
                      Eşit dağıt
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  if (appMode === 'family') setSelectedIds(new Set());
                  else setOrgSelectedIds(new Set());
                  setSelectionMode(false);
                }}
                aria-label="Seçimi temizle"
              >
                ✕
              </button>
            </div>
          )}

          {appMode === 'family' ? (
            loaded && people.length === 0 ? (
              <div className="empty-state">
                <p>Henüz kimse eklenmedi. Kişi ekledikçe ortak anne, baba ve eşler üzerinden kartlar birleşir.</p>
                <div className="empty-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      setQuickDraft(undefined);
                      setDrawerMode('create');
                    }}
                  >
                    İlk kişiyi ekle
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      updatePeople(() => SAMPLE_TREE.people);
                      window.setTimeout(() => familyCanvasRef.current?.fitToView(), 40);
                    }}
                  >
                    Örnek ağacı yükle
                  </button>
                </div>
              </div>
            ) : (
              <TreeCanvas
                ref={familyCanvasRef}
                layout={layout}
                graph={visibleGraph}
                selectedIds={selectedIds}
                selectionMode={selectionMode}
                kinshipPathNodeIds={kinshipPathNodeIds}
                hasChildrenById={visibility.hasChildrenById}
                collapsedIds={collapsedIds}
                hiddenCountByParent={visibility.hiddenCountByParent}
                hasManualPositions={hasManualPositions}
                onSelectPerson={handleSelectEntity}
                onMarqueeSelect={handleMarqueeSelect}
                onMovePeople={handleMoveEntities}
                onResetPositions={handleResetPositions}
                onToggleCollapse={(id) =>
                  setCollapsedIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  })
                }
                onExpandAll={() => setCollapsedIds(new Set())}
              />
            )
          ) : loaded && orgMembers.length === 0 ? (
            <div className="empty-state">
              <p>Henüz pozisyon eklenmedi. Yönetici adını yazdıkça ekip şeması otomatik birleşir.</p>
              <div className="empty-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setOrgQuickDraft(undefined);
                    setOrgDrawerMode('create');
                  }}
                >
                  İlk pozisyonu ekle
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    updateOrgMembers(() => SAMPLE_ORG.members);
                    window.setTimeout(() => orgCanvasRef.current?.fitToView(), 40);
                  }}
                >
                  Örnek şirketi yükle
                </button>
              </div>
            </div>
          ) : (
            <OrgCanvas
              ref={orgCanvasRef}
              layout={orgLayout}
              graph={visibleOrgGraph}
              allMembersCountByDept={orgDeptCounts}
              departmentFilter={orgDepartmentFilter}
              direction={orgDirection}
              showMatrix={orgShowMatrix}
              selectedIds={orgSelectedIds}
              selectionMode={selectionMode}
              hasReportsById={orgVisibility.hasReportsById}
              collapsedIds={orgCollapsedIds}
              hiddenCountByManager={orgVisibility.hiddenCountByManager}
              hasManualPositions={hasManualPositions}
              onSelectMember={handleSelectEntity}
              onMarqueeSelect={handleMarqueeSelect}
              onMoveMembers={handleMoveEntities}
              onResetPositions={handleResetPositions}
              onToggleCollapse={(id) =>
                setOrgCollapsedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
              onExpandAll={() => setOrgCollapsedIds(new Set())}
              onToggleDirection={() =>
                setOrgDirection((d) => (d === 'vertical' ? 'horizontal' : 'vertical'))
              }
              onToggleMatrix={() => setOrgShowMatrix((v) => !v)}
              onSetDepartmentFilter={setOrgDepartmentFilter}
            />
          )}

          {appMode === 'family' && drawerMode !== 'closed' && (
            <PersonDrawer
              mode={drawerMode === 'edit' && selectedPerson ? 'edit' : 'create'}
              person={selectedPerson}
              initialDraft={quickDraft}
              people={people}
              graph={fullGraph}
              onSave={handleSavePerson}
              onDelete={handleDeletePerson}
              onQuickAdd={(prefill) => {
                setSelectedIds(new Set());
                setQuickDraft(prefill);
                setDrawerMode('create');
              }}
              onSelectPerson={(id) => {
                handleSelectEntity(id);
                familyCanvasRef.current?.focusNode(id);
              }}
              onOpenKinship={(pid) => openKinshipWith(pid)}
              onSetFocus={(pid, mode) => {
                setFocus({ personId: pid, mode });
                window.setTimeout(() => familyCanvasRef.current?.fitToView(), 40);
              }}
              onClose={() => {
                setDrawerMode('closed');
                setSelectedIds(new Set());
              }}
            />
          )}

          {appMode === 'org' && orgDrawerMode !== 'closed' && (
            <OrgDrawer
              mode={orgDrawerMode === 'edit' && selectedOrgMember ? 'edit' : 'create'}
              member={selectedOrgMember}
              initialDraft={orgQuickDraft}
              members={orgMembers}
              graph={fullOrgGraph}
              onSave={handleSaveOrgMember}
              onDelete={handleDeleteOrgMember}
              onQuickAdd={(prefill) => {
                setOrgSelectedIds(new Set());
                setOrgQuickDraft(prefill);
                setOrgDrawerMode('create');
              }}
              onSelectMember={(id) => {
                handleSelectEntity(id);
                orgCanvasRef.current?.focusNode(id);
              }}
              onClose={() => {
                setOrgDrawerMode('closed');
                setOrgSelectedIds(new Set());
              }}
            />
          )}
        </main>
      </div>

      {printSvg && (
        <div
          className="print-sheet"
          dangerouslySetInnerHTML={{ __html: printSvg }}
        />
      )}
    </>
  );
}
export default App;
