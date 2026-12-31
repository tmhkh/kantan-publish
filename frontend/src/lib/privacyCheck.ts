import type { Content, FamilyWord, Finding, FindingField, FindingKind, Severity } from './types';

/**
 * 規則による査読（design.md「査読」の層 2・3）。
 *
 * 文脈の読み取りや画像の中身は対象外で、本番では別の層が受け持つ。
 * 位置を元の文章に戻せるよう、正規化は必ず 1 文字 → 1 文字で行う。
 */

interface Rule {
  kind: FindingKind;
  severity: Severity;
  pattern: RegExp;
  /** 見つけた文字列が本当に該当するか。省略時は常に該当 */
  accept?: (match: RegExpExecArray) => boolean;
  /** 指摘の範囲にするキャプチャ番号。省略時は全体 */
  group?: number;
}

const digits = (text: string): string => text.replace(/\D/g, '');

const HYPHEN = '[-‐‑‒–—―−ー]';
const SEP = `(?:${HYPHEN}|[ .()])`;
const KANJI_NUM = '一二三四五六七八九十';
/** 「みどり町」のような、ひらがなの地名。助詞（は・を・に・へ）は含めない */
const HIRAGANA_PLACE = '(?:(?:(?![はをにへ])[ぁ-ん]){2,6}(?=[市区町村郡]))?';
const ME = '(?:ぼく|わたし|あたし|おれ|うち|じぶん|私|僕|俺|自分)';
const PERSON =
  '(?:おとうと|いもうと|おにいちゃん|おねえちゃん|お兄ちゃん|お姉ちゃん|弟|妹|兄|姉|おとうさん|おかあさん|お父さん|お母さん|パパ|ママ|ともだち|友だち|友達|先生|せんせい)';

/** 特定の学校を指さない言い方 */
const GENERIC_SCHOOL =
  /^(?:公立|私立|国立|市立|県立|都立|区立|町立|尋常|高等|全国|日本|海外|外国|世界|附属|付属|明治|大正|昭和|昔|近所|地元|他|各|全|小|中)$/;

/** 名前ではない「◯◯さん」「◯◯ちゃん」の◯◯ */
const NOT_NAME =
  /(?:たく|みな|皆|おとう|おかあ|おとお|おにい|おねえ|おじい|おばあ|おじ|おば|おまわり|おいしゃ|おきゃく|あか|赤|父|母|兄|姉|弟|妹|娘|息子|奥|客|屋|や|員|師|者|家|手|士|民|王|神|工|主|役|係|業者|司書|巡り|嬢|坊|むすめ|むすこ|おく|とう|かあ|にい|ねえ|じい|ばあ|くま|うさぎ|ぞう|ゾウ|クマ|ウサギ|サル|ネコ|ネズミ|キツネ|タヌキ|ライオン)$/;

const NOT_TEACHER =
  /(?:校長|教頭|担任|園長|副校長|保健|音楽|図工|体育|理科|専科|塾|学校|病院|習字)$/;

const NOT_AMOUNT = '(?!\\d|\\s*(?:円|年|人|ねん|えん|にん|メートル|m|km|kg|g|度|個|こ|匹|ひき|%))';

const RULES: Rule[] = [
  {
    kind: 'secret',
    severity: 'stop',
    pattern:
      /(?:パスワード|ぱすわーど|暗証番号|あんしょうばんごう|合言葉|あいことば)\s*(?:は|:|が)\s*[^\s、。]{2,}/g,
  },
  { kind: 'email', severity: 'stop', pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { kind: 'url', severity: 'ask', pattern: /(?:https?:\/\/|www\.)[^\s、。「」]+/g },
  {
    kind: 'account',
    severity: 'ask',
    pattern:
      /(?:フレンドコード|ふれんどこーど|アカウント|ユーザー名|ID)\s*(?:は|:|が)?\s*[A-Za-z0-9_-]{4,}|(?<![\w.])@[A-Za-z0-9_]{3,20}/g,
  },
  {
    kind: 'phone',
    severity: 'stop',
    pattern: new RegExp(`(?<![\\d.])0\\d{1,4}${SEP}{0,2}\\d{1,4}${SEP}{0,2}\\d{3,4}(?!\\d)`, 'g'),
    accept: (m) => [10, 11].includes(digits(m[0]).length),
  },
  {
    kind: 'number',
    severity: 'stop',
    pattern: /(?<![\d.])\d(?:[ -]?\d){11,15}(?![\d.])/g,
    accept: (m) => [12, 14, 15, 16].includes(digits(m[0]).length),
  },
  {
    kind: 'address',
    severity: 'stop',
    pattern: new RegExp(
      `〒\\s*\\d{3}${HYPHEN}?\\d{4}|(?<![\\d-])\\d{3}${HYPHEN}\\d{4}${NOT_AMOUNT}(?!-)`,
      'g',
    ),
  },
  {
    kind: 'address',
    severity: 'stop',
    pattern: new RegExp(
      `${HIRAGANA_PLACE}[一-龠々ァ-ヶー]{0,12}${HIRAGANA_PLACE}[町村]?(?:\\d+|[${KANJI_NUM}]+)丁目(?:の?\\d+(?:番地?|${HYPHEN}\\d+)?(?:の?\\d+号?)?)?`,
      'g',
    ),
  },
  {
    kind: 'address',
    severity: 'stop',
    pattern: new RegExp(
      `(?:${HIRAGANA_PLACE}|[一-龠々ァ-ヶー]{1,8})[市区町村郡][一-龠々ァ-ヶー]{0,10}\\d+(?:番地|番(?!目)|${HYPHEN}\\d+)(?:${HYPHEN}?\\d+号?)?`,
      'g',
    ),
  },
  {
    kind: 'school',
    severity: 'stop',
    pattern:
      /([一-龠々ァ-ヶー]{1,10}|[ぁ-ん]{2,6})(?:小学校|しょうがっこう|小学こう|中学校|ちゅうがっこう|幼稚園|ようちえん|保育園|ほいくえん|保育所|こども園|こどもえん)/g,
    accept: (m) => {
      const stem = m[1] ?? '';
      if (/^[ぁ-ん]+$/.test(stem)) return !/[のなはがをにでともいるたへや]$/.test(stem);
      return !GENERIC_SCHOOL.test(stem);
    },
  },
  {
    kind: 'class',
    severity: 'stop',
    pattern: new RegExp(
      `[1-6${KANJI_NUM}]\\s*(?:年|ねん)(?:生|せい)?\\s*[1-9${KANJI_NUM}]\\s*(?:組|くみ|クラス)`,
      'g',
    ),
  },
  {
    // 「この虫の名前は」は対象外。自分・家族・友だちの名前か、文の始まりの「なまえは」だけを見る
    kind: 'name',
    severity: 'stop',
    pattern: new RegExp(
      `(?:(?:${ME}|${PERSON})の\\s*|(?:^|[。!?\\n])\\s*)(?:名前|なまえ|本名|ほんみょう)\\s*(?:は|:)\\s*([^\\s、。!?「」]{2,12}?)(?=です|だよ|といい|と言い|という|[\\s、。!?]|$)`,
      'g',
    ),
    accept: (m) => !/^(?:ない|なに|何|まだ|ひみつ|秘密|いえ|言え|かけ|書け)/.test(m[1] ?? ''),
    group: 1,
  },
  {
    kind: 'friend',
    severity: 'ask',
    pattern: /([一-龠々]{1,5}|[ァ-ヶー]{2,6}|[ぁ-ん]{2,4})(?:くん|君|ちゃん|さん)(?![ぁ-ん]?ご)/g,
    accept: (m) => !NOT_NAME.test(m[1] ?? ''),
  },
  {
    kind: 'friend',
    severity: 'ask',
    pattern: /([一-龠々]{1,4}|[ァ-ヶー]{2,6})(?:先生|せんせい)/g,
    accept: (m) => !NOT_TEACHER.test(m[1] ?? '') && !NOT_NAME.test(m[1] ?? ''),
  },
  {
    kind: 'birthday',
    severity: 'ask',
    pattern:
      /(?:誕生日|たんじょうび|生年月日)[^。\n]{0,12}?\d{1,2}\s*(?:月|がつ|\/)\s*\d{1,2}(?:日|にち)?/g,
  },
  {
    kind: 'away',
    severity: 'ask',
    pattern:
      /(?:るすばん|留守番|(?:いえ|家|うち)[^。\n]{0,8}(?:るす|留守|だれもいない|誰もいない))|(?:あした|明日|あさって|らいしゅう|来週|こんど|今度|なつやすみ|夏休み|ふゆやすみ|冬休み)[^。\n]{0,16}(?:りょこう|旅行|とまりに|泊まりに|とまりで)/g,
  },
  {
    kind: 'placeNow',
    severity: 'ask',
    pattern: /(?:いま|今)(?!まで|から|の|も)[^。\n]{0,12}(?:にいる|にいます|にきて|に来て)/g,
  },
  {
    kind: 'routine',
    severity: 'ask',
    pattern:
      /(?:まいしゅう|毎週|まいにち|毎日|いつも)[^。\n]{0,18}(?:こうえん|公園|じゅく|塾|えき|駅|ならいごと|習い事|スイミング|プール|サッカー|ピアノ|やきゅう|野球)/g,
  },
  {
    kind: 'live',
    severity: 'ask',
    pattern: new RegExp(
      `(?:${ME}(?:は|の(?:いえ|家|うち)は|が)|(?:いえ|家)は)[^。\\n]{0,20}(?:すんで|住んで|(?:えき|駅)の(?:ちかく|近く|そば))|(?:もより|最寄り)の?(?:えき|駅)`,
      'g',
    ),
  },
  {
    kind: 'unkind',
    severity: 'ask',
    pattern:
      /(?<![ぁ-んァ-ヶー])(?:しね|死ね|きもい|キモい|キモイ|うざい|ウザい|ウザイ|ばか(?!り)|バカ(?![ァ-ヶー])|ブス(?![ァ-ヶー])|デブ(?![ァ-ヶー])|ころす|殺す)/g,
  },
];

/** 全角・半角をそろえる。長さが変わる文字はそのまま残し、位置をずらさない */
export function normalize(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const unit = text[i] as string;
    const folded = unit.normalize('NFKC');
    out += folded.length === 1 ? folded : unit;
  }
  return out;
}

const toHiragana = (text: string): string =>
  text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** 登録ワードの照合用。空白を除いた文字列と、元の位置の対応を返す */
function foldForWords(text: string): { folded: string; positions: number[] } {
  const source = toHiragana(normalize(text)).toLowerCase();
  let folded = '';
  const positions: number[] = [];
  for (let i = 0; i < source.length; i += 1) {
    const unit = source[i] as string;
    if (/\s/.test(unit)) continue;
    folded += unit;
    positions.push(i);
  }
  return { folded, positions };
}

type Hit = Omit<Finding, 'id' | 'field' | 'page'>;

function findFamilyWords(text: string, words: FamilyWord[]): Hit[] {
  const { folded, positions } = foldForWords(text);
  const hits: Hit[] = [];
  for (const word of words) {
    const needle = foldForWords(word.value).folded;
    if (needle.length < 2) continue;
    for (let at = folded.indexOf(needle); at !== -1; at = folded.indexOf(needle, at + 1)) {
      const start = positions[at] as number;
      const end = (positions[at + needle.length - 1] as number) + 1;
      hits.push({ kind: 'family', severity: 'stop', start, end, text: text.slice(start, end) });
    }
  }
  return hits;
}

function findByRules(text: string): Hit[] {
  const normalized = normalize(text);
  const hits: Hit[] = [];
  for (const rule of RULES) {
    for (const match of normalized.matchAll(rule.pattern)) {
      if (rule.accept && !rule.accept(match)) continue;
      const target = rule.group === undefined ? match[0] : (match[rule.group] ?? '');
      const offset = rule.group === undefined ? 0 : match[0].lastIndexOf(target);
      const start = match.index + offset;
      const end = start + target.length;
      hits.push({
        kind: rule.kind,
        severity: rule.severity,
        start,
        end,
        text: text.slice(start, end),
      });
    }
  }
  return hits;
}

/**
 * 重なった指摘は 1 件にまとめ、範囲は全体に広げる。種類は並びが先のもの（登録ワード → 規則の順）にする。
 * 一部だけを伏せて「（ひみつ）町3丁目」のように残るのを防ぐ。
 */
function mergeOverlaps(hits: Hit[], text: string): Hit[] {
  const merged: { hit: Hit; order: number }[] = [];
  const sorted = hits
    .map((hit, order) => ({ hit, order }))
    .sort((a, b) => a.hit.start - b.hit.start);
  for (const { hit, order } of sorted) {
    const last = merged.at(-1);
    if (!last || hit.start >= last.hit.end) {
      merged.push({ hit, order });
      continue;
    }
    const top = order < last.order ? hit : last.hit;
    const start = last.hit.start;
    const end = Math.max(last.hit.end, hit.end);
    last.hit = { ...top, start, end, text: text.slice(start, end) };
    last.order = Math.min(order, last.order);
  }
  return merged.map(({ hit }) => hit);
}

export function checkText(text: string, words: FamilyWord[] = []): Hit[] {
  return mergeOverlaps([...findFamilyWords(text, words), ...findByRules(text)], text);
}

/** 作品全体（題名・本文・出典・スライド内の文字）を調べる */
export function checkContent(content: Content, words: FamilyWord[] = []): Finding[] {
  const targets: { field: FindingField; page: number | null; text: string }[] = [
    { field: 'title', page: null, text: content.title },
    { field: 'body', page: null, text: content.body },
    { field: 'sources', page: null, text: content.sources },
    ...content.images.map((image, page) => ({
      field: 'page' as const,
      page,
      text: image.pageText,
    })),
  ];
  return targets.flatMap(({ field, page, text }) =>
    checkText(text, words)
      // 出典にサイトの URL を書くのは正しい使い方なので指摘しない
      .filter((hit) => !(field === 'sources' && hit.kind === 'url'))
      .map((hit) => ({
        ...hit,
        field,
        page,
        id: `${field}:${page ?? '-'}:${hit.kind}:${hit.start}-${hit.end}`,
      })),
  );
}
