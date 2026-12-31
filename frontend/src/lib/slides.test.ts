import { describe, expect, it } from 'vitest';
import {
  AUTO_LAYOUT,
  buildSlides,
  cutChoices,
  fitFont,
  joinSlide,
  movePhoto,
  type Slide,
  splitSlide,
  type TextSlide,
} from './slides';
import type { Content, SlideLayout, WorkImage } from './types';

const photo = (id: string): WorkImage => ({ id, dataUrl: `data:${id}`, pageText: '' });

const article = (body: string, patch: Partial<Content> = {}): Content => ({
  title: 'カブトムシ',
  body,
  sources: '',
  images: [],
  theme: 'notebook',
  slides: AUTO_LAYOUT,
  ...patch,
});

const isText = (slide: Slide): slide is TextSlide => slide.kind === 'text';
const texts = (content: Content): string[] =>
  buildSlides(content)
    .filter(isText)
    .map((s) => s.text);
const textAt = (content: Content, index: number): TextSlide => {
  const slide = buildSlides(content).filter(isText)[index];
  if (!slide) throw new Error(`${index} 枚目がない`);
  return slide;
};
/** 何枚目に、どの写真があるか */
const photosOf = (content: Content): string[] =>
  buildSlides(content).map((s) =>
    s.kind === 'text' ? (s.image?.id ?? '-') : s.kind === 'image' ? `[${s.image.id}]` : s.kind,
  );
const apply = (content: Content, slides: SlideLayout | null): Content => {
  if (!slides) throw new Error('直せない');
  return { ...content, slides };
};

const EXPERIMENT =
  '夏休みに、水のよごれを調べました。きっかけは、川の水がにごっていたからです。まず、コーヒーのフィルターで水をこしました。すると、すなはとれましたが、色はとれませんでした。つぎに、すみを入れてこしました。すると、色がうすくなりました。いちばんびっくりしたのは、水がほとんどとうめいになったことです。';
const NO_PUNCTUATION =
  'きのう こうえんで どんぐりを ひろって いえで こまを つくったら すごく よく まわって おとうとも やりたいと いったので もう1こ つくって ふたりで きょうそうしたら ぼくが かった';
const NO_SEPARATOR =
  'きのうこうえんでどんぐりをひろっていえでこまをつくったらすごくよくまわって'.repeat(3);

describe('自動で分ける', () => {
  it('段落ごとに分け、1 枚に入りきらない段落は文の切れ目で分ける', () => {
    const body = [
      'カブトムシを しらべました。',
      'カブトムシは よるに なると、木の じゅえきを のみに きます。オスの つのは、てきを なげとばす ために あります。',
    ].join('\n');
    expect(texts(article(body))).toEqual([
      'カブトムシを しらべました。',
      'カブトムシは よるに なると、木の じゅえきを のみに きます。',
      'オスの つのは、てきを なげとばす ために あります。',
    ]);
  });

  it('「まず」「つぎに」「いちばん」で新しい 1 枚にする', () => {
    expect(texts(article(EXPERIMENT))).toEqual([
      '夏休みに、水のよごれを調べました。きっかけは、川の水がにごっていたからです。',
      'まず、コーヒーのフィルターで水をこしました。',
      'すると、すなはとれましたが、色はとれませんでした。',
      'つぎに、すみを入れてこしました。すると、色がうすくなりました。',
      'いちばんびっくりしたのは、水がほとんどとうめいになったことです。',
    ]);
  });

  it('かぎかっこを、閉じる前で切らない', () => {
    const [first] = texts(article('ぼくは「やった！」と いいました。'));
    expect(first).toBe('ぼくは「やった！」と いいました。');
  });

  it.each([
    ['句点がある', EXPERIMENT],
    ['句点も改行もない', NO_PUNCTUATION],
    ['区切りがまったくない', NO_SEPARATOR],
    ['空行や空白だけの行がある', '\n\n　\nあさ おきた。\n\n \nねむい。\n\n'],
    ['記号や絵文字で始まる', '！？🐛🐛🐛 むしが いた！！！\n。。。\n👨‍👩‍👧と みた'],
    ['1 文字', 'あ'],
  ])('文字が増えも減りもせず、長すぎる 1 枚もできない: %s', (_, body) => {
    const pages = texts(article(body));
    const bare = (s: string): string => s.replace(/\s/g, '');
    expect(bare(pages.join(''))).toBe(bare(body));
    expect(pages.every((p) => p !== '' && [...bare(p)].length <= 60)).toBe(true);
  });

  it('表紙で始まり、調べたもので終わる。書いていなければ出さない', () => {
    const kinds = (c: Content): string[] => buildSlides(c).map((s) => s.kind);
    expect(kinds(article('あさ。', { sources: 'ずかん' }))).toEqual(['title', 'text', 'sources']);
    expect(kinds(article('あさ。', { sources: ' ' }))).toEqual(['title', 'text']);
    expect(kinds(article(''))).toEqual(['title']);
  });
});

describe('写真を置く', () => {
  const FOUR = 'いち。\nに。\nさん。\nよん。';

  it('文章の全体に散らばるように、順番どおりに置く', () => {
    expect(photosOf(article(FOUR, { images: [photo('a'), photo('b')] }))).toEqual([
      'title',
      '-',
      'a',
      '-',
      'b',
    ]);
  });

  it('文章より写真が多いときは、写真だけの 1 枚にする', () => {
    const images = ['a', 'b', 'c'].map(photo);
    expect(photosOf(article('いち。', { images }))).toEqual(['title', 'a', '[b]', '[c]']);
  });

  it('スライドや紙の作品（文章なし）は、1 枚ずつ順番に出す', () => {
    const images = ['a', 'b'].map(photo);
    expect(photosOf(article('', { images }))).toEqual(['title', '[a]', '[b]']);
  });

  it('前後に動かせる。端より先には動かせない', () => {
    let work = article(FOUR, { images: [photo('a')] });
    expect(photosOf(work)).toEqual(['title', '-', '-', 'a', '-']);
    work = apply(work, movePhoto(work, 'a', 1));
    expect(photosOf(work)).toEqual(['title', '-', '-', '-', 'a']);
    expect(movePhoto(work, 'a', 1)).toBeNull();
    for (let i = 0; i < 3; i++) work = apply(work, movePhoto(work, 'a', -1));
    expect(photosOf(work)).toEqual(['title', 'a', '-', '-', '-']);
    expect(movePhoto(work, 'a', -1)).toBeNull();
    expect(movePhoto(work, 'ない', 1)).toBeNull();
  });
});

describe('わける・くっつける', () => {
  it('選んだ所で分かれ、くっつけると元に戻る', () => {
    const work = article('あかい はな、しろい はな。');
    const choices = cutChoices(textAt(work, 0), work.body);
    expect(choices.map((c) => c.text)).toEqual(['あかい', 'はな、', 'しろい', 'はな。']);
    expect(choices.at(-1)?.at).toBeNull();
    const split = apply(work, splitSlide(work, choices[1]?.at ?? 0));
    expect(texts(split)).toEqual(['あかい はな、', 'しろい はな。']);
    const joined = apply(split, joinSlide(split, textAt(split, 1).start));
    expect(texts(joined)).toEqual(texts(work));
    expect(joined.slides).toEqual(AUTO_LAYOUT);
  });

  it('自動の切れ目もくっつけられ、同じ所で分けると元に戻る', () => {
    const work = article('いち。\nに。');
    const at = textAt(work, 1).start;
    const joined = apply(work, joinSlide(work, at));
    expect(texts(joined)).toEqual(['いち。\nに。']);
    expect(apply(joined, splitSlide(joined, at)).slides).toEqual(AUTO_LAYOUT);
  });

  it('不自然な切れ目を、くっつけてから別の所で分けて直せる', () => {
    const work = article(NO_PUNCTUATION);
    const joined = apply(work, joinSlide(work, textAt(work, 1).start));
    const at = cutChoices(textAt(joined, 0), work.body).find((c) => c.text === 'つくったら')?.at;
    const fixed = apply(joined, splitSlide(joined, at ?? 0));
    expect(texts(fixed)[0]).toBe('きのう こうえんで どんぐりを ひろって いえで こまを つくったら');
  });

  it('最初の 1 枚と、字が小さくなりすぎる組み合わせはくっつけられない', () => {
    const work = article(`${'あ'.repeat(44)}。\n${'い'.repeat(44)}。\n${'う'.repeat(44)}。`);
    expect(joinSlide(work, 0)).toBeNull();
    const joined = apply(work, joinSlide(work, textAt(work, 1).start));
    expect(joinSlide(joined, textAt(joined, 1).start)).toBeNull();
  });
});

describe('字の大きさ', () => {
  const area = { width: 84, height: 44 };

  it('短ければ上限の大きさ、長いほど、行が多いほど小さくなる', () => {
    expect(fitFont('あさ おきた。', area, 6, 1.6)).toBe(6);
    const long = fitFont('あ'.repeat(90), area, 6, 1.6);
    expect(long).toBeLessThan(6);
    expect(fitFont('あ'.repeat(200), area, 6, 1.6)).toBeLessThan(long);
    expect(fitFont(Array(20).fill('あ').join('\n'), area, 6, 1.6)).toBeLessThan(2);
  });

  it('くっつけられる上限の長さを写真の横に置いても、読める大きさが残る', () => {
    // 横幅の 2.5% は、幅 1920 の画面で 48px
    expect(fitFont('あ'.repeat(90), { width: 40, height: 44 }, 6.4, 1.6)).toBeGreaterThan(2.5);
  });
});
