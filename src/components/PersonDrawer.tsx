import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { FocusMode } from '../engine/focus';
import { fullName, matchesName, normTr, titleCaseTr } from '../engine/normalize';
import { inferParentSurname } from '../engine/surname';
import {
  DEFAULT_CROP,
  renderCroppedAvatar,
  resizeSourcePhoto,
} from '../utils/image';
import type { FamilyGraph, Person, PhotoCrop } from '../types';
import { Avatar } from './Avatar';
import { PhotoCropper } from './PhotoCropper';

export interface PersonDraft {
  isim: string;
  soyisim: string;
  kizlikSoyisim: string;
  anne: string;
  baba: string;
  dogumTarihi: string;
  vefatTarihi: string;
  cinsiyet: 'k' | 'e' | '';
  foto: string | null;
  fotoKaynak: string | null;
  fotoKirp: PhotoCrop | null;
  anneId: string | null;
  babaId: string | null;
  esIds: string[];
  not: string;
  surnameHint?: { reason: string | null; alternatives: string[] };
}

interface PersonDrawerProps {
  mode: 'create' | 'edit';
  person: Person | null;
  initialDraft?: Partial<PersonDraft>;
  people: Person[];
  graph: FamilyGraph;
  onSave: (draft: PersonDraft, existingId?: string) => void;
  onDelete: (id: string) => void;
  onQuickAdd: (prefill: Partial<PersonDraft>) => void;
  onSelectPerson: (id: string) => void;
  onOpenKinship?: (personId: string) => void;
  onSetFocus?: (personId: string, mode: FocusMode) => void;
  onClose: () => void;
}

function formatIsoDateTr(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

interface ParentSuggestFieldProps {
  id: string;
  name: string;
  label: string;
  placeholder: string;
  value: string;
  selectedCardId: string | null;
  currentPersonId?: string;
  people: Person[];
  onValueChange: (nextVal: string) => void;
  onSelectCard: (person: Person) => void;
}

const ParentSuggestField: React.FC<ParentSuggestFieldProps> = ({
  id,
  name,
  label,
  placeholder,
  value,
  selectedCardId,
  currentPersonId,
  people,
  onValueChange,
  onSelectCard,
}) => {
  const [open, setOpen] = useState(false);

  const candidates = useMemo(() => {
    const q = normTr(value);
    const others = people.filter((p) => p.id !== currentPersonId);
    if (!q) return others.slice(0, 8);
    return others.filter(
      (p) => normTr(fullName(p)).includes(q) || normTr(p.isim).includes(q),
    );
  }, [currentPersonId, people, value]);

  const exactMatches = useMemo(() => {
    if (!normTr(value)) return [];
    return people.filter(
      (p) => p.id !== currentPersonId && matchesName(p, value),
    );
  }, [currentPersonId, people, value]);

  return (
    <div className="field suggest-wrap">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        type="text"
        value={value}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onBlur={() => {
          onValueChange(titleCaseTr(value));
          window.setTimeout(() => setOpen(false), 150);
        }}
        onChange={(e) => {
          onValueChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
      />

      {open && candidates.length > 0 && (
        <div className="suggest-menu" role="listbox" aria-label={`${label} önerileri`}>
          {candidates.slice(0, 8).map((cand) => {
            const meta = [cand.dogumTarihi, cand.anne && cand.baba ? `${titleCaseTr(cand.anne)}/${titleCaseTr(cand.baba)}` : '']
              .filter(Boolean)
              .join(' · ');
            return (
              <button
                key={cand.id}
                type="button"
                className="suggest-item"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelectCard(cand);
                  setOpen(false);
                }}
              >
                <span>{fullName(cand)}</span>
                <span className="suggest-meta">{meta || 'kart'}</span>
              </button>
            );
          })}
        </div>
      )}

      {exactMatches.length > 1 && !selectedCardId && (
        <div className="duplicate-hint">
          <span>
            "{titleCaseTr(value)}" adında {exactMatches.length} kart var. Doğru kişiyi seçin:
          </span>
          <div className="duplicate-choices">
            {exactMatches.map((cand) => (
              <button
                key={cand.id}
                type="button"
                onClick={() => onSelectCard(cand)}
              >
                {fullName(cand)}
                {cand.dogumTarihi ? ` (${cand.dogumTarihi})` : ''}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const PersonDrawer: React.FC<PersonDrawerProps> = ({
  mode,
  person,
  initialDraft,
  people,
  graph,
  onSave,
  onDelete,
  onQuickAdd,
  onSelectPerson,
  onOpenKinship,
  onSetFocus,
  onClose,
}) => {
  const [isim, setIsim] = useState('');
  const [soyisim, setSoyisim] = useState('');
  const [kizlikSoyisim, setKizlikSoyisim] = useState('');
  const [anne, setAnne] = useState('');
  const [baba, setBaba] = useState('');
  const [dogumTarihi, setDogumTarihi] = useState('');
  const [vefatTarihi, setVefatTarihi] = useState('');
  const [cinsiyet, setCinsiyet] = useState<'k' | 'e' | ''>('');
  const [foto, setFoto] = useState<string | null>(null);
  const [fotoKaynak, setFotoKaynak] = useState<string | null>(null);
  const [fotoKirp, setFotoKirp] = useState<PhotoCrop | null>(null);
  const [cropperOpen, setCropperOpen] = useState(false);
  const [anneId, setAnneId] = useState<string | null>(null);
  const [babaId, setBabaId] = useState<string | null>(null);
  const [esIds, setEsIds] = useState<string[]>([]);
  const [not, setNot] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const birthPickerRef = useRef<HTMLInputElement | null>(null);
  const deathPickerRef = useRef<HTMLInputElement | null>(null);
  const bakeSeqRef = useRef(0);

  useEffect(() => {
    setPhotoError(null);
    setCropperOpen(false);
    if (mode === 'edit' && person) {
      setIsim(titleCaseTr(person.isim));
      setSoyisim(titleCaseTr(person.soyisim));
      setKizlikSoyisim(titleCaseTr(person.kizlikSoyisim ?? ''));
      setAnne(titleCaseTr(person.anne));
      setBaba(titleCaseTr(person.baba));
      setDogumTarihi(person.dogumTarihi ?? '');
      setVefatTarihi(person.vefatTarihi ?? '');
      setCinsiyet(person.cinsiyet ?? '');
      setFoto(person.foto ?? null);
      setFotoKaynak(person.fotoKaynak ?? null);
      setFotoKirp(person.fotoKirp ?? null);
      setAnneId(person.anneId ?? null);
      setBabaId(person.babaId ?? null);
      setEsIds(person.esIds ?? []);
      setNot(person.not ?? '');
      setConfirmDelete(false);
    } else {
      setIsim(titleCaseTr(initialDraft?.isim ?? ''));
      setSoyisim(titleCaseTr(initialDraft?.soyisim ?? ''));
      setKizlikSoyisim(titleCaseTr(initialDraft?.kizlikSoyisim ?? ''));
      setAnne(titleCaseTr(initialDraft?.anne ?? ''));
      setBaba(titleCaseTr(initialDraft?.baba ?? ''));
      setDogumTarihi(initialDraft?.dogumTarihi ?? '');
      setVefatTarihi(initialDraft?.vefatTarihi ?? '');
      setCinsiyet(initialDraft?.cinsiyet ?? '');
      setFoto(initialDraft?.foto ?? null);
      setFotoKaynak(initialDraft?.fotoKaynak ?? null);
      setFotoKirp(initialDraft?.fotoKirp ?? null);
      setAnneId(initialDraft?.anneId ?? null);
      setBabaId(initialDraft?.babaId ?? null);
      setEsIds(initialDraft?.esIds ?? []);
      setNot(initialDraft?.not ?? '');
      setConfirmDelete(false);
    }
  }, [mode, person, initialDraft]);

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
    const formattedIsim = titleCaseTr(isim);
    if (!formattedIsim) return;
    onSave(
      {
        isim: formattedIsim,
        soyisim: titleCaseTr(soyisim),
        kizlikSoyisim: titleCaseTr(kizlikSoyisim),
        anne: titleCaseTr(anne),
        baba: titleCaseTr(baba),
        dogumTarihi: dogumTarihi.trim(),
        vefatTarihi: vefatTarihi.trim(),
        cinsiyet,
        foto,
        fotoKaynak,
        fotoKirp,
        anneId,
        babaId,
        esIds,
        not: not.trim(),
      },
      mode === 'edit' && person ? person.id : undefined,
    );
  };

  const parentLink = person ? graph.parentLinks[person.id] : undefined;
  const mother = parentLink?.motherId ? graph.peopleById[parentLink.motherId] : null;
  const father = parentLink?.fatherId ? graph.peopleById[parentLink.fatherId] : null;

  const spouses = person
    ? graph.spouseEdges
        .filter((sp) => sp.a === person.id || sp.b === person.id)
        .map((sp) => graph.peopleById[sp.a === person.id ? sp.b : sp.a])
        .filter(Boolean)
    : [];

  const siblings = person
    ? graph.siblingGroups
        .filter((sg) => sg.memberIds.includes(person.id))
        .flatMap((sg) => sg.memberIds)
        .filter((id) => id !== person.id)
        .map((id) => graph.peopleById[id])
        .filter(Boolean)
    : [];

  const children = person
    ? people.filter((other) => {
        const l = graph.parentLinks[other.id];
        return l && (l.motherId === person.id || l.fatherId === person.id);
      })
    : [];

  const personAmbiguities = person
    ? graph.ambiguities.filter((a) => a.personId === person.id)
    : [];

  const toggleExplicitSpouse = (targetId: string) => {
    setEsIds((prev) =>
      prev.includes(targetId)
        ? prev.filter((id) => id !== targetId)
        : [...prev, targetId],
    );
  };

  const surnameHint = mode === 'create' ? initialDraft?.surnameHint : undefined;

  const cropSource = fotoKaynak ?? foto;

  return (
    <aside className="person-drawer" aria-label="Kişi bilgileri">
      <div className="drawer-header">
        <h2>{mode === 'create' ? 'Yeni kişi ekle' : fullName(person!) || 'Kişi'}</h2>
        <div className="drawer-header-actions">
          <button
            type="submit"
            form="person-drawer-form"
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
        <form id="person-drawer-form" onSubmit={handleSubmit} className="drawer-form">
          <div className="avatar-upload-row">
            <Avatar src={foto} alt={titleCaseTr(isim) || 'Kişi'} size={64} />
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
                id="person-photo"
                name="foto"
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

        <label className="field" htmlFor="person-isim">
          <span>İsim</span>
          <input
            id="person-isim"
            name="isim"
            type="text"
            value={isim}
            onChange={(e) => setIsim(e.target.value)}
            onBlur={() => setIsim((v) => titleCaseTr(v))}
            placeholder="ör. Ahmet Can"
            autoFocus
            required
          />
        </label>

        <div className="field">
          <label htmlFor="person-soyisim">Soyisim</label>
          <input
            id="person-soyisim"
            name="soyisim"
            type="text"
            value={soyisim}
            onChange={(e) => setSoyisim(e.target.value)}
            onBlur={() => setSoyisim((v) => titleCaseTr(v))}
            placeholder="ör. Yılmaz"
          />
          {surnameHint?.reason && (
            <span className="field-hint">{surnameHint.reason}</span>
          )}
          {surnameHint && surnameHint.alternatives.length > 1 && (
            <div className="alt-surnames">
              {surnameHint.alternatives.map((alt) => (
                <button
                  key={alt}
                  type="button"
                  className={`chip-btn ${normTr(soyisim) === normTr(alt) ? 'active' : ''}`}
                  onClick={() => setSoyisim(alt)}
                >
                  {alt}
                </button>
              ))}
            </div>
          )}
        </div>

        {(cinsiyet !== 'e' || kizlikSoyisim !== '') && (
          <label className="field" htmlFor="person-kizlik">
            <span>Doğum / kızlık soyadı (isteğe bağlı)</span>
            <input
              id="person-kizlik"
              name="kizlikSoyisim"
              type="text"
              value={kizlikSoyisim}
              onChange={(e) => setKizlikSoyisim(e.target.value)}
              onBlur={() => setKizlikSoyisim((v) => titleCaseTr(v))}
              placeholder="ör. Kaya"
            />
          </label>
        )}

        <div className="field">
          <span>Cinsiyet</span>
          <div className="segmented">
            <button
              type="button"
              className={cinsiyet === '' ? 'active' : ''}
              onClick={() => setCinsiyet('')}
            >
              Belirtilmedi
            </button>
            <button
              type="button"
              className={cinsiyet === 'k' ? 'active' : ''}
              onClick={() => setCinsiyet('k')}
            >
              Kadın
            </button>
            <button
              type="button"
              className={cinsiyet === 'e' ? 'active' : ''}
              onClick={() => setCinsiyet('e')}
            >
              Erkek
            </button>
          </div>
        </div>

        <div className="field">
          <label htmlFor="person-dogum">Doğum tarihi</label>
          <div className="date-input-row">
            <input
              id="person-dogum"
              name="dogumTarihi"
              type="text"
              value={dogumTarihi}
              onChange={(e) => setDogumTarihi(e.target.value)}
              placeholder="ör. 14.05.1992 veya 1965"
            />
            <button
              type="button"
              className="btn-secondary date-pick-btn"
              onClick={() => birthPickerRef.current?.showPicker?.() ?? birthPickerRef.current?.click()}
              title="Takvimden seç"
            >
              Takvim
            </button>
            <input
              ref={birthPickerRef}
              id="person-dogum-picker"
              name="dogumTarihiPicker"
              type="date"
              aria-label="Takvimden doğum tarihi seç"
              className="hidden-date-picker"
              onChange={(e) => {
                if (e.target.value) setDogumTarihi(formatIsoDateTr(e.target.value));
              }}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="person-vefat">Vefat tarihi</label>
          <div className="date-input-row">
            <input
              id="person-vefat"
              name="vefatTarihi"
              type="text"
              value={vefatTarihi}
              onChange={(e) => setVefatTarihi(e.target.value)}
              placeholder="ör. 10.02.2018 veya 2018"
            />
            <button
              type="button"
              className="btn-secondary date-pick-btn"
              onClick={() => deathPickerRef.current?.showPicker?.() ?? deathPickerRef.current?.click()}
              title="Takvimden seç"
            >
              Takvim
            </button>
            <input
              ref={deathPickerRef}
              id="person-vefat-picker"
              name="vefatTarihiPicker"
              type="date"
              aria-label="Takvimden vefat tarihi seç"
              className="hidden-date-picker"
              onChange={(e) => {
                if (e.target.value) setVefatTarihi(formatIsoDateTr(e.target.value));
              }}
            />
          </div>
        </div>

        <ParentSuggestField
          id="person-anne"
          name="anne"
          label="Anne"
          placeholder="ör. Ayşe"
          value={anne}
          selectedCardId={anneId}
          currentPersonId={person?.id}
          people={people}
          onValueChange={(nextVal) => {
            setAnne(nextVal);
            setAnneId(null);
          }}
          onSelectCard={(cand) => {
            setAnne(titleCaseTr(cand.isim));
            setAnneId(cand.id);
          }}
        />

        <ParentSuggestField
          id="person-baba"
          name="baba"
          label="Baba"
          placeholder="ör. Kemal"
          value={baba}
          selectedCardId={babaId}
          currentPersonId={person?.id}
          people={people}
          onValueChange={(nextVal) => {
            setBaba(nextVal);
            setBabaId(null);
          }}
          onSelectCard={(cand) => {
            setBaba(titleCaseTr(cand.isim));
            setBabaId(cand.id);
          }}
        />

        {personAmbiguities.length > 0 && (
          <div className="ambiguity-box">
            {personAmbiguities.map((amb) => (
              <label key={amb.field} className="field" htmlFor={`amb-${amb.field}`}>
                <span>
                  "{amb.query}" için birden fazla kart var ({amb.field})
                </span>
                <select
                  id={`amb-${amb.field}`}
                  name={`amb-${amb.field}`}
                  value={(amb.field === 'anne' ? anneId : babaId) ?? ''}
                  onChange={(e) => {
                    const val = e.target.value || null;
                    if (amb.field === 'anne') setAnneId(val);
                    else setBabaId(val);
                  }}
                >
                  <option value="">Otomatik seç</option>
                  {amb.candidateIds.map((cid) => {
                    const cand = graph.peopleById[cid];
                    return (
                      <option key={cid} value={cid}>
                        {fullName(cand)} ({titleCaseTr(cand.anne) || '?'} / {titleCaseTr(cand.baba) || '?'})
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
          {showAdvanced ? 'Ek bilgileri gizle' : 'Ek bilgiler (eş, not)'}
        </button>

        {showAdvanced && (
          <div className="advanced-box">
            <label className="field" htmlFor="person-not">
              <span>Not</span>
              <textarea
                id="person-not"
                name="not"
                rows={2}
                value={not}
                onChange={(e) => setNot(e.target.value)}
                placeholder="İsteğe bağlı kısa not"
              />
            </label>

            {people.length > 0 && (
              <div className="field">
                <span>Eş olarak bağla (çocuğu yoksa)</span>
                <div className="chip-select">
                  {people
                    .filter((other) => other.id !== person?.id)
                    .map((other) => (
                      <button
                        key={other.id}
                        type="button"
                        className={`chip-btn ${esIds.includes(other.id) ? 'active' : ''}`}
                        onClick={() => toggleExplicitSpouse(other.id)}
                      >
                        {fullName(other)}
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        </form>

      {mode === 'edit' && person && (
        <div className="drawer-relations">
          <h3>Bağlantılar</h3>

          <div className="quick-actions">
            <button
              type="button"
              onClick={() =>
                onQuickAdd({
                  soyisim: person.soyisim,
                  anne: person.anne,
                  baba: person.baba,
                  anneId: person.anneId ?? null,
                  babaId: person.babaId ?? null,
                })
              }
            >
              + Kardeş
            </button>
            <button
              type="button"
              onClick={() => {
                const firstSpouse = spouses[0];
                const isLikelyMother =
                  person.cinsiyet === 'k' ||
                  Boolean(
                    children.some(
                      (c) => graph.parentLinks[c.id]?.motherId === person.id,
                    ),
                  );
                onQuickAdd({
                  soyisim: person.soyisim,
                  anne: isLikelyMother ? person.isim : firstSpouse?.isim ?? '',
                  baba: isLikelyMother ? firstSpouse?.isim ?? '' : person.isim,
                });
              }}
            >
              + Çocuk
            </button>
            <button
              type="button"
              onClick={() =>
                onQuickAdd({
                  soyisim: person.soyisim,
                  esIds: [person.id],
                })
              }
            >
              + Eş
            </button>
            {person.anne && !mother && (
              <button
                type="button"
                onClick={() => {
                  const hint = inferParentSurname(person, graph);
                  onQuickAdd({
                    isim: person.anne,
                    soyisim: hint.surname,
                    cinsiyet: 'k',
                    surnameHint: {
                      reason: hint.reason,
                      alternatives: hint.alternatives,
                    },
                  });
                }}
              >
                + Anne kartı ({titleCaseTr(person.anne)})
              </button>
            )}
            {person.baba && !father && (
              <button
                type="button"
                onClick={() => {
                  const hint = inferParentSurname(person, graph);
                  onQuickAdd({
                    isim: person.baba,
                    soyisim: hint.surname,
                    cinsiyet: 'e',
                    surnameHint: {
                      reason: hint.reason,
                      alternatives: hint.alternatives,
                    },
                  });
                }}
              >
                + Baba kartı ({titleCaseTr(person.baba)})
              </button>
            )}
          </div>

          {(onOpenKinship || onSetFocus) && (
            <div className="quick-actions">
              {onOpenKinship && (
                <button type="button" onClick={() => onOpenKinship(person.id)}>
                  Akrabalık bul
                </button>
              )}
              {onSetFocus && (
                <>
                  <button type="button" onClick={() => onSetFocus(person.id, 'ancestors')}>
                    Atalar
                  </button>
                  <button type="button" onClick={() => onSetFocus(person.id, 'descendants')}>
                    Alt soy
                  </button>
                  <button type="button" onClick={() => onSetFocus(person.id, 'hourglass')}>
                    Yakın soy
                  </button>
                </>
              )}
            </div>
          )}

          <div className="relation-list">
            {mother && (
              <div className="relation-row">
                <span>Anne</span>
                <button type="button" onClick={() => onSelectPerson(mother.id)}>
                  {fullName(mother)}
                </button>
              </div>
            )}
            {father && (
              <div className="relation-row">
                <span>Baba</span>
                <button type="button" onClick={() => onSelectPerson(father.id)}>
                  {fullName(father)}
                </button>
              </div>
            )}
            {spouses.length > 0 && (
              <div className="relation-row">
                <span>Eş</span>
                <div className="relation-pills">
                  {spouses.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => onSelectPerson(sp.id)}
                    >
                      {fullName(sp)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {siblings.length > 0 && (
              <div className="relation-row">
                <span>Kardeş</span>
                <div className="relation-pills">
                  {siblings.map((sb) => (
                    <button
                      key={sb.id}
                      type="button"
                      onClick={() => onSelectPerson(sb.id)}
                    >
                      {fullName(sb)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {children.length > 0 && (
              <div className="relation-row">
                <span>Çocuk</span>
                <div className="relation-pills">
                  {children.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onSelectPerson(ch.id)}
                    >
                      {fullName(ch)}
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
                  onClick={() => onDelete(person.id)}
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
