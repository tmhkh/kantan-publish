import { Box, ButtonBase } from '@mui/material';
import { useState } from 'react';
import { KANA_ROWS, toKatakana } from '../lib/kana';
import { INK } from '../theme';

interface Props {
  onInsert: (text: string) => void;
  onDelete: () => void;
  onCycle: () => void;
  /** 改行できる欄かどうか */
  multiline: boolean;
}

const KEY = {
  minHeight: { xs: 44, sm: 56 },
  bgcolor: '#fff',
  border: `2px solid ${INK}`,
  borderRadius: '10px',
  fontSize: { xs: '1.1rem', sm: '1.45rem' },
  fontFamily: 'inherit',
  fontWeight: 700,
  color: INK,
  '&:hover': { bgcolor: '#FFF3C4' },
  '&:active': { bgcolor: '#FFD23F' },
} as const;

const MARKS = ['。', '！', '？', '「', '」'];
const NUMBERS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

/** ローマ字を知らなくても書けるボタン。並びは教室の五十音表と同じ右から左 */
export function KanaPad({ onInsert, onDelete, onCycle, multiline }: Props) {
  const [katakana, setKatakana] = useState(false);
  const show = (char: string): string => (katakana ? toKatakana(char) : char);

  const key = (label: string, onClick: () => void, wide = 1, name = label) => (
    <ButtonBase
      key={name}
      aria-label={name}
      onClick={onClick}
      sx={{
        ...KEY,
        gridColumn: `span ${wide}`,
        ...(wide > 1 && { fontSize: { xs: '.85rem', sm: '1.1rem' } }),
      }}
    >
      {label}
    </ButtonBase>
  );

  return (
    <Box
      role="group"
      aria-label="ひらがなの ボタン"
      // 押しても入力欄のカーソルを失わないようにする
      onMouseDown={(e) => e.preventDefault()}
      sx={{
        display: 'grid',
        gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
        gap: { xs: 0.5, sm: 1 },
      }}
    >
      {KANA_ROWS.flatMap((row, r) =>
        [...row]
          .reverse()
          .map((char, c) =>
            char === '' ? <span key={`${r}-${c}`} /> : key(show(char), () => onInsert(show(char))),
          ),
      )}
      {NUMBERS.map((n) => key(n, () => onInsert(n)))}
      {MARKS.map((m) => key(m, () => onInsert(m)))}
      {key('゛゜ 小', onCycle, 2, 'てんてん・まる・ちいさい字')}
      {key(katakana ? 'ひらがな' : 'カタカナ', () => setKatakana(!katakana), 3)}
      {key('すきま', () => onInsert(' '), 3)}
      {multiline ? (
        key('つぎの ぎょう', () => onInsert('\n'), 4)
      ) : (
        <Box sx={{ gridColumn: 'span 4' }} />
      )}
      {key('1もじ けす', onDelete, 3)}
    </Box>
  );
}
