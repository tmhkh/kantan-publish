import { describe, expect, it } from 'vitest';
import { cycleBefore, cycleKana, deleteBefore, insertAt } from './kana';

describe('五十音ボタン', () => {
  it('濁点・半濁点・小さい文字を順に切り替える', () => {
    expect(cycleKana('か')).toBe('が');
    expect(cycleKana('が')).toBe('か');
    expect(['は', 'ば', 'ぱ'].map(cycleKana)).toEqual(['ば', 'ぱ', 'は']);
    expect(['つ', 'っ', 'づ'].map(cycleKana)).toEqual(['っ', 'づ', 'つ']);
    expect(cycleKana('や')).toBe('ゃ');
    expect(cycleKana('ん')).toBe('ん');
    expect(['ハ', 'バ', 'パ'].map(cycleKana)).toEqual(['バ', 'パ', 'ハ']);
    expect(cycleKana('A')).toBe('A');
  });

  it('カーソルの位置に入れる・消す・変える', () => {
    expect(insertAt({ value: 'あう', cursor: 1 }, 'い')).toEqual({ value: 'あいう', cursor: 2 });
    expect(deleteBefore({ value: 'あいう', cursor: 2 })).toEqual({ value: 'あう', cursor: 1 });
    expect(cycleBefore({ value: 'かき', cursor: 1 })).toEqual({ value: 'がき', cursor: 1 });
  });

  it('先頭では何も起きない', () => {
    expect(deleteBefore({ value: 'あ', cursor: 0 })).toEqual({ value: 'あ', cursor: 0 });
    expect(cycleBefore({ value: 'か', cursor: 0 })).toEqual({ value: 'か', cursor: 0 });
  });

  it('絵文字を半分だけ消さない', () => {
    expect(deleteBefore({ value: 'あ🍎', cursor: 3 })).toEqual({ value: 'あ', cursor: 1 });
  });
});
