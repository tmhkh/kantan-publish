import type { Content, SlideLayout, WorkImage } from './types';

/**
 * 記事をスライドにする（design.md「スライド」）。
 * 決まった規則だけで分け、AI は使わない。文字は足さない・消さない・書き換えない。
 */

export type Slide =
  | { kind: 'title' }
  | { kind: 'text'; start: number; end: number; text: string; image: WorkImage | null }
  | { kind: 'image'; image: WorkImage }
  | { kind: 'sources' };

export type TextSlide = Extract<Slide, { kind: 'text' }>;

/** 子どもが何も直していない状態 */
export const AUTO_LAYOUT: SlideLayout = { splits: [], joins: [], photos: {} };

/** 1 枚に入れる文字数のめやす。遠くからでも読める大きさになる */
const PAGE_CHARS = 45;
/** くっつけられる上限。これより多いと字が小さくなりすぎる */
const JOIN_CHARS = PAGE_CHARS * 2;
/** 区切りのない長い言葉を、この長さを目安に分ける */
const CHUNK_CHARS = 12;
/** 話が次に進む合図。ここから新しい 1 枚にする */
const NEXT_TOPIC =
  /^(まず|はじめに|さいしょ|最初|つぎ|次に|次は|それから|さいご|最後|いちばん|一番|これから)/;

const charCount = (text: string): number => [...text.replace(/\s/g, '')].length;
const without = (list: number[], value: number): number[] => list.filter((x) => x !== value);
const added = (list: number[], value: number): number[] => [...without(list, value), value];

/** 「、」も空白もない長い言葉を、単語の途中を避けて分ける位置 */
function wordPoints(text: string): number[] {
  const points: number[] = [];
  let from = 0;
  for (const word of new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)) {
    if (charCount(text.slice(from, word.index)) < CHUNK_CHARS) continue;
    points.push(word.index);
    from = word.index;
  }
  return points;
}

/** 分けてもよい位置（「、」「。」や空白の後ろ） */
function cutPoints(text: string): number[] {
  const points: number[] = [];
  for (const { 0: part, index } of text.matchAll(
    /[^、。，．！？!?\s]+[、。，．！？!?\s」』）)]*/g,
  )) {
    if (charCount(part) > PAGE_CHARS) points.push(...wordPoints(part).map((p) => index + p));
    points.push(index + part.length);
  }
  return points.filter((p) => text.slice(0, p).trim() !== '' && text.slice(p).trim() !== '');
}

/** 1 枚に入らない長い文を、だいたい同じ長さに分ける。「、」の後ろを優先する */
function evenCuts(text: string): number[] {
  const total = charCount(text);
  const count = Math.ceil(total / PAGE_CHARS);
  const points = cutPoints(text).map((at) => {
    const before = text.slice(0, at);
    return { at, chars: charCount(before), penalty: /[、，]\s*$/.test(before) ? 0 : 6 };
  });
  const cuts = new Set<number>();
  for (let i = 1; i < count; i++) {
    const goal = (total * i) / count;
    const cost = (p: (typeof points)[number]): number => Math.abs(p.chars - goal) + p.penalty;
    const [best] = [...points].sort((a, b) => cost(a) - cost(b));
    if (best) cuts.add(best.at);
  }
  return [...cuts].sort((a, b) => a - b);
}

/** 自動で決めた切れ目。段落が変わる所・話が進む所・1 枚に入りきらない所で分ける */
function autoBreaks(body: string): number[] {
  const breaks: number[] = [];
  let chars = 0;
  let previousEnd = 0;
  for (const { 0: sentence, index } of body.matchAll(/[^。！？!?\n]+[。！？!?]*[」』）)]*/g)) {
    const length = charCount(sentence);
    if (length === 0) continue;
    const newParagraph = body.slice(previousEnd, index).includes('\n');
    const full = chars + length > PAGE_CHARS;
    if (chars > 0 && (newParagraph || full || NEXT_TOPIC.test(sentence.trim()))) {
      breaks.push(index);
      chars = 0;
    }
    const cuts = length > PAGE_CHARS ? evenCuts(sentence) : [];
    breaks.push(...cuts.map((cut) => index + cut));
    chars = cuts.length > 0 ? charCount(sentence.slice(cuts.at(-1))) : chars + length;
    previousEnd = index + sentence.length;
  }
  return breaks;
}

interface Range {
  start: number;
  end: number;
}

/** 本文を切れ目で区切る。区切るだけなので、文字が抜けることはない */
function textRanges({ body, slides }: Content): Range[] {
  const auto = autoBreaks(body).filter((at) => !slides.joins.includes(at));
  const inside = [...auto, ...slides.splits].filter((at) => at > 0 && at < body.length);
  const breaks = [...new Set(inside)].sort((a, b) => a - b);
  const ends = [...breaks, body.length];
  return ends
    .map((end, i) => ({ start: i === 0 ? 0 : (ends[i - 1] ?? 0), end }))
    .filter(({ start, end }) => body.slice(start, end).trim() !== '');
}

/** 何番目の文章に写真を付けるか。子どもが動かしていなければ、全体に散らばるように置く */
function photoPage(content: Content, index: number, ranges: Range[]): number {
  const image = content.images[index];
  const at = image && content.slides.photos[image.id];
  if (at !== undefined)
    return Math.max(
      0,
      ranges.findLastIndex((r) => r.start <= at),
    );
  return Math.floor(((index + 0.5) * ranges.length) / content.images.length);
}

export function buildSlides(content: Content): Slide[] {
  const { body, images, sources } = content;
  const ranges = textRanges(content);
  const pageOf = images.map((_, i) => photoPage(content, i, ranges));
  const pages =
    ranges.length === 0
      ? images.map((image): Slide => ({ kind: 'image', image }))
      : ranges.flatMap(({ start, end }, page): Slide[] => {
          // 文章の横に置くのは 1 枚だけ。同じ所の 2 枚目からは、写真だけの 1 枚にする
          const [beside = null, ...rest] = images.filter((_, i) => pageOf[i] === page);
          const text = body.slice(start, end).trim();
          return [
            { kind: 'text', start, end, text, image: beside },
            ...rest.map((image): Slide => ({ kind: 'image', image })),
          ];
        });
  return [{ kind: 'title' }, ...pages, ...(sources.trim() ? [{ kind: 'sources' } as const] : [])];
}

/** 承認した並びと同じかを確かめるための値。文字は含めない */
export const slideOrder = (content: Content): (string | number)[][] =>
  buildSlides(content).map((slide) => {
    const imageAt = (image: WorkImage | null): number =>
      image ? content.images.indexOf(image) : -1;
    if (slide.kind === 'text') return ['text', slide.start, slide.end, imageAt(slide.image)];
    return slide.kind === 'image' ? ['image', imageAt(slide.image)] : [slide.kind];
  });

/** わける場所を選ぶための部品。at は、その部品の後ろで分けるときの位置（最後は null） */
export function cutChoices(slide: TextSlide, body: string): { text: string; at: number | null }[] {
  const text = body.slice(slide.start, slide.end);
  const points = cutPoints(text);
  return [...points, text.length].map((end, i) => ({
    text: text.slice(i === 0 ? 0 : points[i - 1], end).trim(),
    at: i < points.length ? slide.start + end : null,
  }));
}

export function splitSlide({ body, slides }: Content, at: number): SlideLayout {
  const auto = autoBreaks(body).includes(at);
  return {
    ...slides,
    joins: without(slides.joins, at),
    splits: auto ? without(slides.splits, at) : added(slides.splits, at),
  };
}

/** start から始まる 1 枚を、前の 1 枚とくっつける。できなければ null */
export function joinSlide(content: Content, start: number): SlideLayout | null {
  const { body, slides } = content;
  const ranges = textRanges(content);
  const index = ranges.findIndex((r) => r.start === start);
  const [previous, current] = [ranges[index - 1], ranges[index]];
  if (!previous || !current) return null;
  if (charCount(body.slice(previous.start, current.end)) > JOIN_CHARS) return null;
  return {
    ...slides,
    splits: without(slides.splits, start),
    joins: autoBreaks(body).includes(start) ? added(slides.joins, start) : slides.joins,
  };
}

/** 写真を前（-1）か次（1）の文章に動かす。動かせなければ null */
export function movePhoto(content: Content, imageId: string, by: -1 | 1): SlideLayout | null {
  const ranges = textRanges(content);
  const index = content.images.findIndex((i) => i.id === imageId);
  if (index < 0) return null;
  const target = ranges[photoPage(content, index, ranges) + by];
  if (!target) return null;
  return { ...content.slides, photos: { ...content.slides.photos, [imageId]: target.start } };
}

/** 本文を直したとき、直していない部分の切れ目と写真の場所を保つ */
export function keepLayout(layout: SlideLayout, before: string, after: string): SlideLayout {
  const max = Math.min(before.length, after.length);
  let head = 0;
  while (head < max && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < max - head && before.at(-1 - tail) === after.at(-1 - tail)) tail++;
  const move = (at: number): number | null => {
    if (at <= head) return at;
    return at >= before.length - tail ? at + after.length - before.length : null;
  };
  const moveAll = (list: number[]): number[] => list.map(move).filter((at) => at !== null);
  return {
    splits: moveAll(layout.splits),
    joins: moveAll(layout.joins),
    photos: Object.fromEntries(
      Object.entries(layout.photos).map(([id, at]) => [id, move(at) ?? head]),
    ),
  };
}

/** 顔を隠すなどで写真が差し替わったとき（同じ順番・別の id）、置いた場所を引き継ぐ */
export function keepPhotos(
  layout: SlideLayout,
  before: WorkImage[],
  after: WorkImage[],
): SlideLayout {
  if (before.length !== after.length) return layout;
  const photos = { ...layout.photos };
  after.forEach((image, i) => {
    const old = before[i];
    const at = old && layout.photos[old.id];
    if (at === undefined || before.some((b) => b.id === image.id)) return;
    photos[image.id] = at;
  });
  return { ...layout, photos };
}

/** 決まった広さに文字が収まる、いちばん大きい字の大きさ。広さと同じ単位で返す */
export function fitFont(
  text: string,
  area: { width: number; height: number },
  max: number,
  lineHeight: number,
): number {
  // 半角は全角より細い。言葉の途中で行を変えないので、行の終わりに空きが出る分を見込む
  const lines = text
    .split('\n')
    .map((line) => [...line].reduce((sum, c) => sum + (c <= '~' ? 0.7 : 1), 0) / 0.82);
  for (let size = max; size > 1; size -= 0.1) {
    const rows = lines.reduce(
      (sum, width) => sum + Math.max(1, Math.ceil((width * size) / area.width)),
      0,
    );
    if (rows * size * lineHeight <= area.height) return Number(size.toFixed(1));
  }
  return 1;
}
