export interface CurrentChurchSeason {
  label: string;
  eventId: string | null;
}

const DAY_MS = 86_400_000;
const dayNumber = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day) / DAY_MS;

// Gregorian computus: 서방교회 부활절 산정법.
function easterDay(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return dayNumber(year, month, day);
}

export function getCurrentChurchSeason(today: Date): CurrentChurchSeason {
  const year = today.getFullYear();
  const current = dayNumber(year, today.getMonth() + 1, today.getDate());
  const decemberThird = new Date(Date.UTC(year, 11, 3));
  const advent = dayNumber(year, 12, 3 - decemberThird.getUTCDay());
  const christmas = dayNumber(year, 12, 25);
  const epiphany = dayNumber(year, 1, 6);
  const easter = easterDay(year);
  const ashWednesday = easter - 46;
  const palmSunday = easter - 7;
  const pentecost = easter + 49;

  if (current >= advent && current < christmas) return { label: '대림절', eventId: 'church-advent' };
  if (current >= christmas || current < epiphany) return { label: '성탄절 기간', eventId: 'church-christmas' };
  if (current === epiphany) return { label: '주현절', eventId: 'church-epiphany' };
  if (current < ashWednesday) return { label: '주현절 이후 기간', eventId: null };
  if (current < palmSunday) return { label: '사순절', eventId: 'church-lent' };
  if (current < easter) {
    if (current === easter - 3) return { label: '성목요일 · 고난주간', eventId: 'church-maundy-thursday' };
    if (current === easter - 2) return { label: '성금요일 · 고난주간', eventId: 'church-good-friday' };
    return { label: '고난주간', eventId: 'church-holy-week' };
  }
  if (current === easter) return { label: '부활절', eventId: 'church-easter' };
  if (current < pentecost) {
    if (current === easter + 39) return { label: '승천일 · 부활절 기간', eventId: 'church-ascension' };
    return { label: '부활절 기간', eventId: 'church-easter' };
  }
  if (current === pentecost) return { label: '성령강림절', eventId: 'church-pentecost' };
  return { label: '성령강림절 이후 기간', eventId: null };
}
