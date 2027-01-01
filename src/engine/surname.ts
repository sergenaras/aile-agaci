import type { FamilyGraph, Person } from '../types';
import { fullName, normTr, titleCaseTr } from './normalize';

const MALE_NAMES = new Set([
  'abdullah', 'ahmet', 'ali', 'alp', 'alper', 'arda', 'arif', 'aydin', 'aydın',
  'baris', 'barış', 'bekir', 'berat', 'berk', 'bilal', 'burak', 'can', 'cem',
  'cemal', 'cengiz', 'cetin', 'çetin', 'cihan', 'deniz', 'doğan', 'dogan',
  'durmuş', 'durmus', 'ekrem', 'emin', 'emir', 'emre', 'enes', 'engin', 'enver',
  'erdal', 'erdem', 'erdoğan', 'erdogan', 'eren', 'erkan', 'erol', 'ertuğrul',
  'faruk', 'fatih', 'ferhat', 'fikret', 'furkan', 'gökhan', 'gokhan', 'hakan',
  'halil', 'halit', 'hamza', 'harun', 'hasan', 'haydar', 'hüseyin', 'huseyin',
  'ibrahim', 'ilhan', 'ilker', 'ismail', 'kaan', 'kadir', 'kamil', 'kemal',
  'kenan', 'kerem', 'koray', 'levent', 'mahmut', 'mehmet', 'melih', 'mert',
  'mesut', 'metin', 'mikail', 'muhammed', 'muhammet', 'murat', 'mustafa',
  'necati', 'nihat', 'nuri', 'oğuz', 'oguz', 'okan', 'ömer', 'omer', 'onur',
  'orhan', 'osman', 'ozan', 'ramazan', 'recep', 'rıza', 'riza', 'sabri',
  'sadi', 'salih', 'samed', 'samet', 'sedat', 'selçuk', 'selcuk', 'selim',
  'semih', 'serdar', 'sergen', 'serkan', 'sinan', 'süleyman', 'suleyman',
  'şahin', 'sahin', 'taha', 'talha', 'taner', 'tarık', 'tarik', 'tayfun',
  'tolga', 'tuncay', 'turgut', 'ufuk', 'uğur', 'ugur', 'ümit', 'umit', 'vedat',
  'veli', 'volkan', 'yakup', 'yalçın', 'yalcin', 'yasin', 'yavuz', 'yılmaz',
  'yilmaz', 'yunus', 'yusuf', 'zafer', 'zeki',
]);

const FEMALE_NAMES = new Set([
  'açelya', 'adale', 'afife', 'arzu', 'aslı', 'asli', 'asuman', 'ayla', 'aylin',
  'aynur', 'ayşe', 'ayse', 'aysel', 'aysun', 'azize', 'bahar', 'banu', 'başak',
  'begüm', 'belgin', 'berna', 'betül', 'betul', 'beyza', 'bilge', 'büşra',
  'busra', 'canan', 'cemile', 'cemre', 'ceren', 'ceyhun', 'ceyda', 'çiğdem',
  'cigdem', 'damla', 'defne', 'demet', 'derya', 'dilek', 'duygu', 'ebru',
  'ece', 'eda', 'elif', 'elmas', 'emel', 'emine', 'esma', 'esme', 'esra',
  'ezgi', 'fadime', 'fatma', 'feride', 'feyza', 'fidan', 'filiz', 'funda',
  'gamze', 'gizem', 'gökçe', 'gönül', 'gonul', 'gül', 'gul', 'gülay', 'gülbahar',
  'gülden', 'güler', 'gülhan', 'gulhan', 'gülizar', 'gülsüm', 'gülşen', 'gülten',
  'hacer', 'halime', 'hande', 'hanife', 'hatice', 'havva', 'hayriye', 'hülya',
  'hulya', 'ırmak', 'ipek', 'irem', 'kader', 'kadriye', 'kelebek', 'kevser',
  'kübra', 'kubra', 'lale', 'latife', 'leyla', 'makbule', 'melek', 'melike',
  'melisa', 'meltem', 'merve', 'meryem', 'mine', 'münevver', 'naz', 'nazan',
  'nazik', 'nazlı', 'nazli', 'necla', 'neriman', 'nermin', 'neslihan', 'nesrin',
  'nevin', 'nihal', 'nilgün', 'nilüfer', 'nisa', 'nur', 'nuran', 'nuray',
  'nurcan', 'nurgül', 'nurten', 'özge', 'ozge', 'özlem', 'ozlem', 'pakize',
  'pelin', 'perihan', 'pınar', 'pinar', 'rabia', 'rahime', 'razıye', 'raziye',
  'remziye', 'reyhan', 'rukiye', 'saadet', 'sabiha', 'saniye', 'seçil', 'seda',
  'sedef', 'seher', 'selda', 'selma', 'selvi', 'sema', 'semra', 'senem',
  'serap', 'serpil', 'sevda', 'sevgi', 'sevil', 'sevim', 'sıla', 'sibel',
  'simge', 'songül', 'songul', 'suzan', 'şehnaz', 'şerife', 'şükran', 'tuba',
  'tuğba', 'tugba', 'tülay', 'tulay', 'türkan', 'ülkü', 'ümmü', 'vildan',
  'yağmur', 'yasemin', 'yeliz', 'yeşim', 'yıldız', 'yildiz', 'zehra', 'zeliha',
  'zeynep', 'zübeyde', 'züleyha',
]);

export function inferGender(
  person: Person,
  graph: FamilyGraph,
): 'k' | 'e' | null {
  if (person.cinsiyet === 'k' || person.cinsiyet === 'e') {
    return person.cinsiyet;
  }

  for (const link of Object.values(graph.parentLinks)) {
    if (link.motherId === person.id) return 'k';
    if (link.fatherId === person.id) return 'e';
  }

  const tokens = normTr(person.isim).split(' ').filter(Boolean);
  for (const tok of tokens) {
    if (FEMALE_NAMES.has(tok) && !MALE_NAMES.has(tok)) return 'k';
    if (MALE_NAMES.has(tok) && !FEMALE_NAMES.has(tok)) return 'e';
  }
  return null;
}

function hasSpouseSurname(person: Person, graph: FamilyGraph): boolean {
  const myLast = normTr(person.soyisim);
  if (!myLast) return false;
  return graph.spouseEdges.some((sp) => {
    const partnerId =
      sp.a === person.id ? sp.b : sp.b === person.id ? sp.a : null;
    if (!partnerId) return false;
    const partner = graph.peopleById[partnerId];
    return partner ? normTr(partner.soyisim) === myLast : false;
  });
}

export interface ParentSurnameSuggestion {
  surname: string;
  reason: string | null;
  alternatives: string[];
}

export function inferParentSurname(
  person: Person,
  graph: FamilyGraph,
): ParentSurnameSuggestion {
  const sg = graph.siblingGroups.find((g) => g.memberIds.includes(person.id));
  const siblings = sg
    ? sg.memberIds.map((id) => graph.peopleById[id]).filter(Boolean)
    : [person];

  const allAlternatives = Array.from(
    new Set(
      [
        person.kizlikSoyisim ? titleCaseTr(person.kizlikSoyisim) : '',
        ...siblings.map((s) => titleCaseTr(s.soyisim)),
      ].filter(Boolean),
    ),
  );

  // Priority 0: Explicit maiden / birth surname on this person
  const explicitMaiden = titleCaseTr(person.kizlikSoyisim ?? '');
  if (explicitMaiden) {
    return {
      surname: explicitMaiden,
      reason: 'Doğum / kızlık soyadı üzerinden önerildi',
      alternatives: allAlternatives,
    };
  }

  // Priority 1: Check male siblings' surnames
  const maleSiblings = siblings.filter(
    (s) => inferGender(s, graph) === 'e' && normTr(s.soyisim) !== '',
  );
  if (maleSiblings.length > 0) {
    const counts = new Map<string, { display: string; count: number; sample: Person }>();
    for (const ms of maleSiblings) {
      const key = normTr(ms.soyisim);
      const prev = counts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        counts.set(key, {
          display: titleCaseTr(ms.soyisim),
          count: 1,
          sample: ms,
        });
      }
    }
    const best = Array.from(counts.values()).sort((a, b) => b.count - a.count)[0];
    const diffFromPerson = normTr(person.soyisim) !== normTr(best.display);
    return {
      surname: best.display,
      reason: diffFromPerson
        ? `Erkek kardeş ${fullName(best.sample)} üzerinden önerildi`
        : null,
      alternatives: allAlternatives,
    };
  }

  // Priority 2: Other siblings who do not carry a spouse's surname
  const maidenSiblings = siblings.filter(
    (s) => normTr(s.soyisim) !== '' && !hasSpouseSurname(s, graph),
  );
  if (maidenSiblings.length > 0) {
    const first = maidenSiblings[0];
    const display = titleCaseTr(first.soyisim);
    const diffFromPerson = normTr(person.soyisim) !== normTr(display);
    return {
      surname: display,
      reason: diffFromPerson
        ? `Kardeş ${fullName(first)} üzerinden önerildi`
        : null,
      alternatives: allAlternatives,
    };
  }

  // Priority 3: Married woman with no brothers -> avoid copying husband's surname
  if (inferGender(person, graph) === 'k' && hasSpouseSurname(person, graph)) {
    return {
      surname: '',
      reason: 'Evlilik soyadı farklı olabileceği için boş bırakıldı',
      alternatives: allAlternatives,
    };
  }

  return {
    surname: titleCaseTr(person.soyisim),
    reason: null,
    alternatives: allAlternatives,
  };
}
