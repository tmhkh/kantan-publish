/** 五十音ボタンの並び。空文字は空き */
export const KANA_ROWS: readonly string[][] = [
  ['あ', 'か', 'さ', 'た', 'な', 'は', 'ま', 'や', 'ら', 'わ'],
  ['い', 'き', 'し', 'ち', 'に', 'ひ', 'み', '', 'り', 'を'],
  ['う', 'く', 'す', 'つ', 'ぬ', 'ふ', 'む', 'ゆ', 'る', 'ん'],
  ['え', 'け', 'せ', 'て', 'ね', 'へ', 'め', '', 'れ', 'ー'],
  ['お', 'こ', 'そ', 'と', 'の', 'ほ', 'も', 'よ', 'ろ', '、'],
];

const CYCLES = [
  'かが',
  'きぎ',
  'くぐ',
  'けげ',
  'こご',
  'さざ',
  'しじ',
  'すず',
  'せぜ',
  'そぞ',
  'ただ',
  'ちぢ',
  'つっづ',
  'てで',
  'とど',
  'はばぱ',
  'ひびぴ',
  'ふぶぷ',
  'へべぺ',
  'ほぼぽ',
  'あぁ',
  'いぃ',
  'うぅ',
  'えぇ',
  'おぉ',
  'やゃ',
  'ゆゅ',
  'よょ',
  'わゎ',
];

const NEXT = new Map<string, string>(
  CYCLES.flatMap((cycle) =>
    [...cycle].map((c, i): [string, string] => [c, cycle[(i + 1) % cycle.length] as string]),
  ),
);

export const toKatakana = (text: string): string =>
  text.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

const toHiragana = (text: string): string =>
  text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** 「゛゜小」ボタン。直前の文字を か→が→か、は→ば→ぱ→は のように変える。カタカナも同じ */
export function cycleKana(char: string): string {
  const next = NEXT.get(char);
  if (next) return next;
  const fromKatakana = NEXT.get(toHiragana(char));
  return fromKatakana ? toKatakana(fromKatakana) : char;
}

export interface TextState {
  value: string;
  cursor: number;
}

export function insertAt({ value, cursor }: TextState, text: string): TextState {
  return {
    value: value.slice(0, cursor) + text + value.slice(cursor),
    cursor: cursor + text.length,
  };
}

export function deleteBefore({ value, cursor }: TextState): TextState {
  // 絵文字などのサロゲートペアを半分だけ消さない
  const before = [...value.slice(0, cursor)];
  before.pop();
  const head = before.join('');
  return { value: head + value.slice(cursor), cursor: head.length };
}

export function cycleBefore({ value, cursor }: TextState): TextState {
  if (cursor === 0) return { value, cursor };
  const changed = cycleKana(value[cursor - 1] as string);
  return { value: value.slice(0, cursor - 1) + changed + value.slice(cursor), cursor };
}
