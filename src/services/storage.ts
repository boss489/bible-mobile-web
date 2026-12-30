import { DEFAULT_FONT_SIZE, ENTRY_PASSWORD_SHA256 } from '../config/siteConfig';
import type {
  FontSizeLevel,
  PersonalRecord,
  PersonalRecordType,
  ReadingPosition,
  TranslationId,
  VerseItem,
} from '../types/bible';

const KEYS = {
  CHRONOLOGY: 'bible_web_v1:chronology',
  UNLOCKED_HASH: 'bible_web_v1:unlocked_hash',
  LAST_READ: 'bible_web_v1:last_read',
  FONT_SIZE: 'bible_web_v1:font_size',
  RECORDS: 'bible_web_v1:records',
} as const;

const memoryFallback = new Map<string, string>();

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    memoryFallback.set(key, value);
  }
}

function safeRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    memoryFallback.delete(key);
  }
}

export function isSessionUnlocked(expectedHash: string = ENTRY_PASSWORD_SHA256): boolean {
  return safeGet(KEYS.UNLOCKED_HASH) === expectedHash.toLowerCase();
}

export function saveUnlockedSession(expectedHash: string = ENTRY_PASSWORD_SHA256): void {
  safeSet(KEYS.UNLOCKED_HASH, expectedHash.toLowerCase());
}

export function clearUnlockedSession(): void {
  safeRemove(KEYS.UNLOCKED_HASH);
}

export function loadLastReadPosition(): ReadingPosition | null {
  const raw = safeGet(KEYS.LAST_READ);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ReadingPosition>;
    if (
      (parsed.translation === 'kr' || parsed.translation === 'en') &&
      typeof parsed.book === 'number' &&
      parsed.book >= 1 &&
      parsed.book <= 66 &&
      typeof parsed.chapter === 'number' &&
      parsed.chapter >= 1 &&
      typeof parsed.verse === 'number' &&
      parsed.verse >= 1
    ) {
      return parsed as ReadingPosition;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLastReadPosition(pos: ReadingPosition): void {
  safeSet(KEYS.LAST_READ, JSON.stringify(pos));
}

export function loadFontSize(): FontSizeLevel {
  const raw = safeGet(KEYS.FONT_SIZE);
  const num = Number(raw);
  if (num >= 1 && num <= 5) {
    return num as FontSizeLevel;
  }
  return DEFAULT_FONT_SIZE;
}

export function saveFontSize(level: FontSizeLevel): void {
  safeSet(KEYS.FONT_SIZE, String(level));
}

export function makeRecordId(
  type: PersonalRecordType,
  translation: TranslationId,
  book: number,
  chapter: number,
  verse: number,
): string {
  return `${type}:${translation}:${book}:${chapter}:${verse}`;
}

export function loadPersonalRecords(): PersonalRecord[] {
  const raw = safeGet(KEYS.RECORDS);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is PersonalRecord =>
        item &&
        typeof item.id === 'string' &&
        (item.type === 'bookmark' || item.type === 'underline') &&
        (item.translation === 'kr' || item.translation === 'en') &&
        typeof item.book === 'number' &&
        typeof item.chapter === 'number' &&
        typeof item.verse === 'number' &&
        typeof item.previewText === 'string',
    );
    const seen = new Set<string>();
    const migrated = valid.flatMap((item) => {
      const id = makeRecordId(item.type, item.translation, item.book, item.chapter, item.verse);
      if (seen.has(id)) return [];
      seen.add(id);
      return [{ ...item, id }];
    });
    if (migrated.length !== valid.length || migrated.some((item, index) => item.id !== valid[index].id)) {
      safeSet(KEYS.RECORDS, JSON.stringify(migrated));
    }
    return migrated;
  } catch {
    return [];
  }
}

export function togglePersonalRecord(
  current: PersonalRecord[],
  params: {
    type: PersonalRecordType;
    translation: TranslationId;
    book: number;
    chapter: number;
    verse: number;
    previewText: string;
  },
): PersonalRecord[] {
  const id = makeRecordId(params.type, params.translation, params.book, params.chapter, params.verse);
  const exists = current.some((r) => r.id === id);
  const next = exists
    ? current.filter((r) => r.id !== id)
    : [
        {
          id,
          type: params.type,
          translation: params.translation,
          book: params.book,
          chapter: params.chapter,
          verse: params.verse,
          previewText: params.previewText,
          createdAt: Date.now(),
        },
        ...current,
      ];
  safeSet(KEYS.RECORDS, JSON.stringify(next));
  return next;
}

export function addUnderlineRecords(
  current: PersonalRecord[],
  params: { translation: TranslationId; book: number; chapter: number; verses: readonly VerseItem[] },
): PersonalRecord[] {
  const existing = new Set(current.map((record) => record.id));
  const additions = params.verses.flatMap(({ verse, text }) => {
    const id = makeRecordId('underline', params.translation, params.book, params.chapter, verse);
    if (existing.has(id)) return [];
    existing.add(id);
    return [{
      id,
      type: 'underline' as const,
      translation: params.translation,
      book: params.book,
      chapter: params.chapter,
      verse,
      previewText: text,
      createdAt: Date.now(),
    }];
  });
  if (additions.length === 0) return current;
  const next = [...additions, ...current];
  safeSet(KEYS.RECORDS, JSON.stringify(next));
  return next;
}

export function removePersonalRecord(current: PersonalRecord[], id: string): PersonalRecord[] {
  const next = current.filter((r) => r.id !== id);
  safeSet(KEYS.RECORDS, JSON.stringify(next));
  return next;
}

export interface ChronologyPreference {
  era?: string;
  reading?: string;
  view?: 'story' | 'timeline';
  target?: string;
  mode?: 'focus' | 'era' | 'vertical' | 'notes';
}

export function loadChronology(): ChronologyPreference {
  try {
    const value = JSON.parse(safeGet(KEYS.CHRONOLOGY) ?? '{}');
    return {
      era: typeof value.era === 'string' ? value.era : undefined,
      reading: typeof value.reading === 'string' ? value.reading : undefined,
      view: value.view === 'timeline' ? 'timeline' : 'story',
      target: typeof value.target === 'string' ? value.target : undefined,
      mode: ['era', 'vertical', 'notes', 'focus'].includes(value.mode) ? value.mode : undefined,
    };
  } catch {
    return {};
  }
}

export function saveChronology(value: ChronologyPreference) {
  safeSet(KEYS.CHRONOLOGY, JSON.stringify(value));
}
