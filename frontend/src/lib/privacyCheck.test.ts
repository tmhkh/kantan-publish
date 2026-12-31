import { describe, expect, it } from 'vitest';
import { checkContent, checkText, normalize } from './privacyCheck';
import { AUTO_LAYOUT } from './slides';
import type { Content, FamilyWord, FindingKind } from './types';

// 例文の人名・学校名・番号はすべて架空のもの
const kinds = (text: string, words: FamilyWord[] = []): FindingKind[] =>
  checkText(text, words).map((f) => f.kind);

const content = (patch: Partial<Content>): Content => ({
  title: '',
  body: '',
  sources: '',
  images: [],
  theme: 'notebook',
  slides: AUTO_LAYOUT,
  ...patch,
});

describe('見つけるべきもの', () => {
  it.each<[string, FindingKind]>([
    ['でんわは 090-0000-0000 だよ', 'phone'],
    ['でんわは ０９０ー００００ー００００ だよ', 'phone'],
    ['電話 03(0000)0000', 'phone'],
    ['09000000000', 'phone'],
    ['メールは taro@example.com です', 'email'],
    ['〒000-0000', 'address'],
    ['〒０００ー００００', 'address'],
    ['みどり町3丁目に行った', 'address'],
    ['青空市緑町12-3', 'address'],
    ['青空市緑町5番地', 'address'],
    ['三丁目', 'address'],
    ['さくら山小学校に通っています', 'school'],
    ['ぼくは青空小学校です', 'school'],
    ['あおぞらしょうがっこう', 'school'],
    ['ひかり保育園', 'school'],
    ['3年2組です', 'class'],
    ['３ねん ２くみ', 'class'],
    ['ぼくの名前は山田ためしです。', 'name'],
    ['なまえは やまだためし', 'name'],
    ['ともだちの なまえは たろうだよ', 'name'],
    ['パスワードは himitsu123', 'secret'],
    ['0000 0000 0000 0000', 'number'],
    ['フレンドコードは SW-0000-0000-0000', 'account'],
    ['@tameshi_kun を見てね', 'account'],
    ['https://example.com/abc を見て', 'url'],
    ['きのう たろうくんと あそんだ', 'friend'],
    ['田中さんが教えてくれた', 'friend'],
    ['ユウちゃんと行った', 'friend'],
    ['山田先生が言った', 'friend'],
    ['たんじょうびは 4月1日', 'birthday'],
    ['らいしゅう かぞくで りょこうに いく', 'away'],
    ['きょうは ひとりで るすばん', 'away'],
    ['いま みどり公園に います。いま こうえんにいるよ', 'placeNow'],
    ['まいしゅう 土よう日は スイミングに いきます', 'routine'],
    ['ぼくは 青空市に 住んでいます', 'live'],
    ['あいつは しね', 'unkind'],
  ])('%s → %s', (text, kind) => {
    expect(kinds(text)).toContain(kind);
  });
});

describe('調べ物で誤って指摘してはいけないもの', () => {
  it.each([
    '京都市の歴史をしらべました',
    '京都市は日本で8番目に人口が多い市です',
    '徳川家康は1543年1月31日に生まれました',
    '江戸時代は1603-1867年です',
    'カブトムシは森に住んでいる',
    'この虫の名前はオオクワガタです',
    '円周率は3.14159265358979です',
    'たくさんの人が来ました',
    'お父さんとお母さんといった',
    'おとうさんと おかあさんと いった',
    'おじいちゃんと おばあちゃん',
    'パン屋さんのしごと',
    'うんてんしゅの しごと。運転手さんはすごい',
    '日本の小学校のれきし',
    'わたしのしょうがっこう',
    '明治の尋常小学校',
    '人口は 100-2000人',
    '富士山の高さは3776メートル',
    'コアラばかり見ていた',
    'バカンスにいく人',
    '今までにないくらい大きい',
    '6年生になったら',
    '校長先生のおはなし',
    '赤ちゃんがうまれるまで',
    '東京都の面積は約2194km2',
  ])('%s', (text) => {
    expect(checkText(text)).toEqual([]);
  });
});

describe('位置と範囲', () => {
  it('全角の番号でも、元の文章の位置を返す', () => {
    const text = 'れんらくは０９０－００００－００００まで';
    const [hit] = checkText(text);
    expect(hit?.text).toBe('０９０－００００－００００');
    expect(text.slice(hit?.start, hit?.end)).toBe(hit?.text);
  });

  it('正規化しても文字数が変わらない', () => {
    const text = '㍿ＡＢＣ①ガﾊﾟ🍎０';
    expect(normalize(text)).toHaveLength(text.length);
  });

  it('名前は、名前の部分だけを指摘する', () => {
    const [hit] = checkText('ぼくの名前は山田ためしです。');
    expect(hit?.text).toBe('山田ためし');
  });

  it.each([
    ['たろうと、みどり町3丁目の こうえん', 'みどり町3丁目'],
    ['ぼくはみどり町3丁目に行った', 'みどり町3丁目'],
    ['青空市みどり町3丁目5番地にある', '青空市みどり町3丁目5番地'],
    ['みどり町5番地', 'みどり町5番地'],
    ['緑町一丁目2-3', '緑町一丁目2-3'],
  ])('住所は、地名の始まりから指摘する: %s', (text, expected) => {
    expect(checkText(text).map((f) => f.text)).toEqual([expected]);
  });

  it('重なる指摘は 1 件にまとめる', () => {
    const hits = checkText('フレンドコードは SW-0000-0000-0000');
    expect(hits).toHaveLength(1);
  });

  it('同じ種類が複数あれば、すべて指摘する', () => {
    expect(kinds('090-0000-0000 と 080-0000-0000')).toEqual(['phone', 'phone']);
  });
});

describe('家族の登録ワード', () => {
  const words: FamilyWord[] = [{ id: '1', label: '名字', value: 'ためし田' }];
  const kana: FamilyWord[] = [{ id: '2', label: '名前', value: 'ハナコ' }];

  it('書き方が違っても見つける', () => {
    expect(kinds('はなこ です', kana)).toContain('family');
    expect(kinds('ﾊﾅｺ です', kana)).toContain('family');
    expect(kinds('は な こ です', kana)).toContain('family');
    expect(kinds('ためし田の いえ', words)).toContain('family');
  });

  it('ほかの種類と重なったら、登録ワードを優先する', () => {
    expect(kinds('はなこちゃん', kana)).toEqual(['family']);
  });

  it('住所の一部が登録ワードでも、住所全体を指摘する', () => {
    const place: FamilyWord[] = [{ id: '4', label: '地名', value: 'ミドリ' }];
    const hits = checkText('きのう みどり町3丁目の こうえん', place);
    expect(hits.map((h) => [h.kind, h.text])).toEqual([['family', 'みどり町3丁目']]);
  });

  it('1 文字の登録は使わない', () => {
    expect(kinds('あいうえお', [{ id: '3', label: 'x', value: 'あ' }])).toEqual([]);
  });
});

describe('作品全体', () => {
  it('題名・本文・出典・スライド内の文字をすべて調べる', () => {
    const findings = checkContent(
      content({
        title: '青空小学校の新聞',
        body: '090-0000-0000',
        sources: 'taro@example.com',
        images: [{ id: 'a', dataUrl: '', pageText: '3年2組' }],
      }),
    );
    expect(findings.map((f) => [f.field, f.kind])).toEqual([
      ['title', 'school'],
      ['body', 'phone'],
      ['sources', 'email'],
      ['page', 'class'],
    ]);
    expect(new Set(findings.map((f) => f.id)).size).toBe(findings.length);
  });

  it('出典の URL は指摘しない', () => {
    expect(checkContent(content({ sources: 'https://example.com/mushi' }))).toEqual([]);
    expect(checkContent(content({ body: 'https://example.com/mushi' }))).toHaveLength(1);
  });
});
