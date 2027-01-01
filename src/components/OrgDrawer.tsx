import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fullName, normTr, titleCaseTr } from '../engine/normalize';
import { PRESET_DEPARTMENTS } from '../org/departments';
import type { OrgGraph, OrgMember, PhotoCrop } from '../types';
import {
  DEFAULT_CROP,
  renderCroppedAvatar,
  resizeSourcePhoto,
} from '../utils/image';
import { Avatar } from './Avatar';
import { PhotoCropper } from './PhotoCropper';

export interface OrgDraft {
  isim: string;
  soyisim: string;
  unvan: string;
  departman: string;
  yonetici: string;
  yoneticiId: string | null;
  matrisYoneticiIds: string[];
  acikPozisyon: boolean;
  foto: string | null;
  fotoKaynak: string | null;
  fotoKirp: PhotoCrop | null;
  eposta: string;
  not: string;
}

interface OrgDrawerProps {
  mode: 'create' | 'edit';
  member: OrgMember | null;
  initialDraft?: Partial<OrgDraft>;
  members: OrgMember[];
  graph: OrgGraph;
  onSave: (draft: OrgDraft, existingId?: string) => void;
  onDelete: (id: string) => void;
  onQuickAdd: (prefill: Partial<OrgDraft>) => void;
  onSelectMember: (id: string) => void;
  onClose: () => void;
}

export const OrgDrawer: React.FC<OrgDrawerProps> = ({
  mode,
  member,
  initialDraft,
  members,
  graph,
  onSave,
  onDelete,
  onQuickAdd,
  onSelectMember,
  onClose,
}) => {
  const [isim, setIsim] = useState('');
  const [soyisim, setSoyisim] = useState('');
  const [unvan, setUnvan] = useState('');
  const [departman, setDepartman] = useState('');
  const [yonetici, setYonetici] = useState('');
  const [yoneticiId, setYoneticiId] = useState<string | null>(null);
  const [matrisYoneticiIds, setMatrisYoneticiIds] = useState<string[]>([]);
  const [acikPozisyon, setAcikPozisyon] = useState(false);
  const [foto, setFoto] = useState<string | null>(null);
  const [fotoKaynak, setFotoKaynak] = useState<string | null>(null);
  const [fotoKirp, setFotoKirp] = useState<PhotoCrop | null>(null);
  const [cropperOpen, setCropperOpen] = useState(false);
  const [eposta, setEposta] = useState('');
  const [not, setNot] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [mgrMenuOpen, setMgrMenuOpen] = useState(false);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const bakeSeqRef = useRef(0);

  useEffect(() => {
    setPhotoError(null);
    setCropperOpen(false);
    if (mode === 'edit' && member) {
      setIsim(titleCaseTr(member.isim));
      setSoyisim(titleCaseTr(member.soyisim));
      setUnvan(member.unvan);
      setDepartman(member.departman);
      setYonetici(member.yonetici);
      setYoneticiId(member.yoneticiId ?? null);
      setMatrisYoneticiIds(member.matrisYoneticiIds ?? []);
      setAcikPozisyon(Boolean(member.acikPozisyon));
      setFoto(member.foto ?? null);
      setFotoKaynak(member.fotoKaynak ?? null);
      setFotoKirp(member.fotoKirp ?? null);
      setEposta(member.eposta ?? '');
      setNot(member.not ?? '');
      setConfirmDelete(false);
    } else {
      setIsim(titleCaseTr(initialDraft?.isim ?? ''));
      setSoyisim(titleCaseTr(initialDraft?.soyisim ?? ''));
      setUnvan(initialDraft?.unvan ?? '');
      setDepartman(initialDraft?.departman ?? '');
      setYonetici(initialDraft?.yonetici ?? '');
      setYoneticiId(initialDraft?.yoneticiId ?? null);
      setMatrisYoneticiIds(initialDraft?.matrisYoneticiIds ?? []);
      setAcikPozisyon(Boolean(initialDraft?.acikPozisyon));
      setFoto(initialDraft?.foto ?? null);
      setFotoKaynak(initialDraft?.fotoKaynak ?? null);
      setFotoKirp(initialDraft?.fotoKirp ?? null);
      setEposta(initialDraft?.eposta ?? '');
      setNot(initialDraft?.not ?? '');
      setConfirmDelete(false);
    }
  }, [mode, member, initialDraft]);

  const deptSuggestions = useMemo(
    () =>
      Array.from(
        new Set([
          ...PRESET_DEPARTMENTS,
          ...members.map((m) => m.departman.trim()).filter(Boolean),
        ]),
      ),
    [members],
  );

  const mgrCandidates = useMemo(() => {
    const q = normTr(yonetici);
    const others = members.filter((m) => m.id !== member?.id);
    if (!q) return others.slice(0, 8);
    return others.filter(
      (m) =>
        normTr(fullName(m)).includes(q) || normTr(m.unvan).includes(q),
    );
  }, [member?.id, members, yonetici]);

  const bakeCrop = async (source: string, nextCrop: PhotoCrop) => {
    const seq = ++bakeSeqRef.current;
    try {
      const baked = await renderCroppedAvatar(source, nextCrop);
      if (seq === bakeSeqRef.current) {
        setFoto(baked);
      }
    } catch {
      // ignore bake errors
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setPhotoError(null);
      const source = await resizeSourcePhoto(file);
      setFotoKaynak(source);
      setFotoKirp(DEFAULT_CROP);
      setCropperOpen(true);
      await bakeCrop(source, DEFAULT_CROP);
    } catch {
      setPhotoError('Görsel okunamadı.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!acikPozisyon && !titleCaseTr(isim) && !unvan.trim()) return;
    onSave(
      {
        isim: titleCaseTr(isim),
        soyisim: titleCaseTr(soyisim),
        unvan: unvan.trim(),
        departman: titleCaseTr(departman),
        yonetici: yonetici.trim(),
        yoneticiId,
        matrisYoneticiIds,
        acikPozisyon,
        foto,
        fotoKaynak,
        fotoKirp,
        eposta: eposta.trim(),
        not: not.trim(),
      },
      mode === 'edit' && member ? member.id : undefined,
    );
  };

  const toggleMatrixManager = (targetId: string) => {
    setMatrisYoneticiIds((prev) =>
      prev.includes(targetId)
        ? prev.filter((id) => id !== targetId)
        : [...prev, targetId],
    );
  };

  const directManager =
    member && graph.managerById[member.id]
      ? graph.membersById[graph.managerById[member.id]!]
      : null;
  const directReports = member
    ? (graph.directReportsById[member.id] ?? [])
        .map((id) => graph.membersById[id])
        .filter(Boolean)
    : [];

  const memberAmbiguities = member
    ? graph.ambiguities.filter((a) => a.memberId === member.id)
    : [];

  const cropSource = fotoKaynak ?? foto;

  return (
    <aside className="person-drawer" aria-label="Çalışan bilgileri">
      <div className="drawer-header">
        <h2>
          {mode === 'create'
            ? 'Yeni kişi / pozisyon'
            : member?.acikPozisyon
              ? member.unvan || 'Açık Pozisyon'
              : fullName(member!) || member?.unvan || 'Çalışan'}
        </h2>
        <div className="drawer-header-actions">
          <button
            type="submit"
            form="org-drawer-form"
            className="btn-save-top"
          >
            {mode === 'create' ? 'Ekle' : 'Kaydet'}
          </button>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Kapat">
            ✕
          </button>
        </div>
      </div>

      <div className="drawer-body">
        <form id="org-drawer-form" onSubmit={handleSubmit} className="drawer-form">
          <div className="avatar-upload-row">
            <Avatar src={foto} alt={titleCaseTr(isim) || 'Pozisyon'} size={60} />
            <div className="avatar-upload-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => photoInputRef.current?.click()}
              >
                {foto ? 'Fotoğrafı değiştir' : 'Fotoğraf yükle'}
              </button>
              {cropSource && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    if (!fotoKaynak && foto) setFotoKaynak(foto);
                    setCropperOpen((v) => !v);
                  }}
                >
                  {cropperOpen ? 'Gizle' : 'Konumu ayarla'}
                </button>
              )}
              {foto && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    setFoto(null);
                    setFotoKaynak(null);
                    setFotoKirp(null);
                    setCropperOpen(false);
                  }}
                >
                  Kaldır
                </button>
              )}
              <input
                ref={photoInputRef}
                id="org-photo"
                name="orgFoto"
                type="file"
                accept="image/*"
                hidden
                onChange={handlePhotoSelect}
              />
              {photoError && <span className="field-error">{photoError}</span>}
            </div>
          </div>

          {cropperOpen && cropSource && (
            <PhotoCropper
              source={cropSource}
              crop={fotoKirp ?? DEFAULT_CROP}
              onChange={(nextCrop) => {
                setFotoKirp(nextCrop);
                bakeCrop(cropSource, nextCrop);
              }}
              onDone={() => setCropperOpen(false)}
            />
          )}

        <label className="checkbox-row" htmlFor="org-vacant">
          <input
            id="org-vacant"
            name="acikPozisyon"
            type="checkbox"
            checked={acikPozisyon}
            onChange={(e) => setAcikPozisyon(e.target.checked)}
          />
          <span>Açık pozisyon (henüz atama yok)</span>
        </label>

        {!acikPozisyon && (
          <>
            <label className="field" htmlFor="org-isim">
              <span>İsim</span>
              <input
                id="org-isim"
                name="orgIsim"
                type="text"
                value={isim}
                onChange={(e) => setIsim(e.target.value)}
                onBlur={() => setIsim((v) => titleCaseTr(v))}
                placeholder="ör. Deniz"
                autoFocus
                required={!acikPozisyon}
              />
            </label>

            <label className="field" htmlFor="org-soyisim">
              <span>Soyisim</span>
              <input
                id="org-soyisim"
                name="orgSoyisim"
                type="text"
                value={soyisim}
                onChange={(e) => setSoyisim(e.target.value)}
                onBlur={() => setSoyisim((v) => titleCaseTr(v))}
                placeholder="ör. Kaya"
              />
            </label>
          </>
        )}

        <label className="field" htmlFor="org-unvan">
          <span>Ünvan / Rol</span>
          <input
            id="org-unvan"
            name="orgUnvan"
            type="text"
            value={unvan}
            onChange={(e) => setUnvan(e.target.value)}
            placeholder="ör. Kıdemli Yazılım Mühendisi"
            required={acikPozisyon}
          />
        </label>

        <label className="field" htmlFor="org-departman">
          <span>Departman</span>
          <input
            id="org-departman"
            name="orgDepartman"
            type="text"
            list="org-dept-suggestions"
            value={departman}
            onChange={(e) => setDepartman(e.target.value)}
            onBlur={() => setDepartman((v) => titleCaseTr(v))}
            placeholder="ör. Mühendislik"
          />
        </label>
        <datalist id="org-dept-suggestions">
          {deptSuggestions.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>

        <div className="field suggest-wrap">
          <label htmlFor="org-yonetici">Doğrudan yönetici</label>
          <input
            id="org-yonetici"
            name="orgYonetici"
            type="text"
            value={yonetici}
            autoComplete="off"
            onFocus={() => setMgrMenuOpen(true)}
            onBlur={() => window.setTimeout(() => setMgrMenuOpen(false), 150)}
            onChange={(e) => {
              setYonetici(e.target.value);
              setYoneticiId(null);
              setMgrMenuOpen(true);
            }}
            placeholder="ör. Nehir Aksoy"
          />
          {mgrMenuOpen && mgrCandidates.length > 0 && (
            <div className="suggest-menu" role="listbox" aria-label="Yönetici önerileri">
              {mgrCandidates.slice(0, 8).map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  className="suggest-item"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setYonetici(fullName(cand) || cand.unvan);
                    setYoneticiId(cand.id);
                    setMgrMenuOpen(false);
                  }}
                >
                  <span>{fullName(cand) || cand.unvan}</span>
                  <span className="suggest-meta">{cand.unvan}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {memberAmbiguities.length > 0 && (
          <div className="ambiguity-box">
            {memberAmbiguities.map((amb) => (
              <label key={amb.memberId} className="field" htmlFor="org-amb-mgr">
                <span>"{amb.query}" için birden fazla yönetici var</span>
                <select
                  id="org-amb-mgr"
                  name="orgAmbMgr"
                  value={yoneticiId ?? ''}
                  onChange={(e) => setYoneticiId(e.target.value || null)}
                >
                  <option value="">Otomatik seç</option>
                  {amb.candidateIds.map((cid) => {
                    const cand = graph.membersById[cid];
                    return (
                      <option key={cid} value={cid}>
                        {fullName(cand)} ({cand.unvan})
                      </option>
                    );
                  })}
                </select>
              </label>
            ))}
          </div>
        )}

        <button
          type="button"
          className="text-toggle"
          onClick={() => setShowAdvanced((v) => !v)}
        >
          {showAdvanced ? 'Ek bilgileri gizle' : 'Ek bilgiler (matris, e-posta, not)'}
        </button>

        {showAdvanced && (
          <div className="advanced-box">
            {members.length > 0 && (
              <div className="field">
                <span>Matris yönetici (kesikli bağ)</span>
                <div className="chip-select">
                  {members
                    .filter((other) => other.id !== member?.id && other.id !== yoneticiId)
                    .map((other) => (
                      <button
                        key={other.id}
                        type="button"
                        className={`chip-btn ${matrisYoneticiIds.includes(other.id) ? 'active' : ''}`}
                        onClick={() => toggleMatrixManager(other.id)}
                      >
                        {fullName(other) || other.unvan}
                      </button>
                    ))}
                </div>
              </div>
            )}

            <label className="field" htmlFor="org-eposta">
              <span>E-posta</span>
              <input
                id="org-eposta"
                name="orgEposta"
                type="email"
                value={eposta}
                onChange={(e) => setEposta(e.target.value)}
                placeholder="ör. ad@sirket.com"
              />
            </label>

            <label className="field" htmlFor="org-not">
              <span>Not</span>
              <textarea
                id="org-not"
                name="orgNot"
                rows={2}
                value={not}
                onChange={(e) => setNot(e.target.value)}
                placeholder="Sorumluluk alanı veya kısa not"
              />
            </label>
          </div>
        )}

        </form>

      {mode === 'edit' && member && (
        <div className="drawer-relations">
          <h3>Bağlantılar</h3>

          <div className="quick-actions">
            <button
              type="button"
              onClick={() =>
                onQuickAdd({
                  departman: member.departman,
                  yonetici: fullName(member) || member.unvan,
                  yoneticiId: member.id,
                })
              }
            >
              + Ast ekle
            </button>
            <button
              type="button"
              onClick={() =>
                onQuickAdd({
                  departman: member.departman,
                  yonetici: member.yonetici,
                  yoneticiId: member.yoneticiId ?? graph.managerById[member.id] ?? null,
                })
              }
            >
              + Ekip arkadaşı
            </button>
          </div>

          <div className="relation-list">
            {directManager && (
              <div className="relation-row">
                <span>Yönetici</span>
                <button type="button" onClick={() => onSelectMember(directManager.id)}>
                  {fullName(directManager) || directManager.unvan}
                </button>
              </div>
            )}
            {directReports.length > 0 && (
              <div className="relation-row">
                <span>Doğrudan bağlı</span>
                <div className="relation-pills">
                  {directReports.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onSelectMember(r.id)}
                    >
                      {fullName(r) || r.unvan}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="danger-zone">
            {!confirmDelete ? (
              <button
                type="button"
                className="btn-danger-outline"
                onClick={() => setConfirmDelete(true)}
              >
                Kişiyi sil
              </button>
            ) : (
              <div className="confirm-delete">
                <span>Bu kart silinsin mi?</span>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => onDelete(member.id)}
                >
                  Evet, sil
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setConfirmDelete(false)}
                >
                  Vazgeç
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      </div>
    </aside>
  );
};
