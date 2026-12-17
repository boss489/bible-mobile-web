import { getBookMeta } from './books';

export interface PassageMapSource {
  title: string;
  imageUrl: string;
  sourceUrl?: string;
}

const atlas = 'https://www.godweb.org/maps/';
const asset = './assets/maps/bible-assets/';

export const PASSAGE_MAPS = {
  patriarchs: { title: '족장 시대', imageUrl: `${asset}patriarchs-empires.jpg`, sourceUrl: `${atlas}114.htm` },
  exodus: { title: '출애굽과 광야', imageUrl: `${asset}exodus-wilderness.jpg`, sourceUrl: `${atlas}109.htm` },
  canaan: { title: '가나안 지파 분배', imageUrl: `${asset}canaan-tribes.jpg`, sourceUrl: `${atlas}110.htm` },
  kingdom: { title: '다윗과 솔로몬 왕국', imageUrl: `${asset}david-solomon.jpg`, sourceUrl: `${atlas}111.htm` },
  dividedKingdom: { title: '이스라엘과 유다', imageUrl: `${asset}israel-judah.jpg`, sourceUrl: `${atlas}bmap00.htm` },
  empires: { title: '앗수르·바벨론·페르시아', imageUrl: `${asset}patriarchs-empires.jpg`, sourceUrl: `${atlas}114.htm` },
  gospels: { title: '예수 시대 팔레스타인', imageUrl: `${asset}palestine-jesus.jpg`, sourceUrl: `${atlas}115.htm` },
  paul: { title: '바울 선교 여행', imageUrl: `${asset}paul-journeys.jpg`, sourceUrl: `${atlas}117.htm` },
  paulFirst: { title: '바울의 1차 전도여행', imageUrl: `${asset}journey-1-illustrated.png` },
  paulSecond: { title: '바울의 2차 전도여행', imageUrl: `${asset}journey-2-illustrated.png` },
  paulThird: { title: '바울의 3차 전도여행', imageUrl: `${asset}journey-3-illustrated.png` },
} satisfies Record<string, PassageMapSource>;

export function getPassageMap(book: number, chapter: number): PassageMapSource | null {
  if (book === 1 && chapter >= 12 && chapter <= 50) return PASSAGE_MAPS.patriarchs;
  if ((book === 2 && chapter >= 12 && chapter <= 19)
    || (book === 4 && chapter >= 10 && chapter <= 36) || book === 5) return PASSAGE_MAPS.exodus;
  if (book === 6) return PASSAGE_MAPS.canaan;
  if ([9, 10, 13].includes(book)) return PASSAGE_MAPS.kingdom;
  if (book === 11) return chapter <= 11 ? PASSAGE_MAPS.kingdom : PASSAGE_MAPS.dividedKingdom;
  if (book === 14) return chapter <= 9 ? PASSAGE_MAPS.kingdom : PASSAGE_MAPS.dividedKingdom;
  if (book === 12) return PASSAGE_MAPS.dividedKingdom;
  if ([15, 23, 24, 26].includes(book)) return PASSAGE_MAPS.empires;
  if (book >= 40 && book <= 43) return PASSAGE_MAPS.gospels;
  if (book === 44 && chapter >= 13 && chapter <= 28) return PASSAGE_MAPS.paul;
  return null;
}

export function getBookMaps(book: number) {
  if (book === 44) return [
    { map: PASSAGE_MAPS.paulFirst, chapterStart: 13, chapterEnd: 14 },
    { map: PASSAGE_MAPS.paulSecond, chapterStart: 15, chapterEnd: 18 },
    { map: PASSAGE_MAPS.paulThird, chapterStart: 18, chapterEnd: 21 },
    { map: PASSAGE_MAPS.paul, chapterStart: 13, chapterEnd: 28 },
  ];
  const maps: { map: PassageMapSource; chapterStart: number; chapterEnd: number }[] = [];
  for (let chapter = 1; chapter <= getBookMeta(book).chapters; chapter++) {
    const map = getPassageMap(book, chapter);
    if (!map) continue;
    const previous = maps.at(-1);
    if (previous?.map === map && previous.chapterEnd === chapter - 1) {
      previous.chapterEnd = chapter;
    } else {
      maps.push({ map, chapterStart: chapter, chapterEnd: chapter });
    }
  }
  return maps;
}
