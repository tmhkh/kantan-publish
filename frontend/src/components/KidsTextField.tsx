import { Stack, TextField } from '@mui/material';
import { useLayoutEffect, useRef, useState } from 'react';
import { cycleBefore, deleteBefore, insertAt, type TextState } from '../lib/kana';
import { INK } from '../theme';
import { SubButton } from './BigButton';
import { KanaPad } from './KanaPad';

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  multiline?: boolean;
  placeholder?: string;
}

const PAD_KEY = 'kantan-publish-pad';

export function KidsTextField({
  label,
  value,
  onChange,
  maxLength,
  multiline = false,
  placeholder,
}: Props) {
  const input = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const nextCursor = useRef<number | null>(null);
  const [pad, setPad] = useState(() => localStorage.getItem(PAD_KEY) !== 'off');

  useLayoutEffect(() => {
    if (nextCursor.current === null) return;
    input.current?.setSelectionRange(nextCursor.current, nextCursor.current);
    nextCursor.current = null;
  }, [value]);

  const edit = (change: (state: TextState) => TextState): void => {
    const element = input.current;
    const cursor = element?.selectionStart ?? value.length;
    const next = change({ value, cursor });
    if (next.value.length > maxLength) return;
    nextCursor.current = next.cursor;
    element?.focus();
    onChange(next.value);
  };

  const togglePad = (): void => {
    localStorage.setItem(PAD_KEY, pad ? 'off' : 'on');
    setPad(!pad);
  };

  return (
    <Stack spacing={2}>
      <TextField
        fullWidth
        autoFocus
        multiline={multiline}
        minRows={multiline ? 5 : undefined}
        maxRows={multiline ? 12 : undefined}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        inputRef={input}
        slotProps={{
          htmlInput: { 'aria-label': label, maxLength, autoComplete: 'off', spellCheck: false },
          input: {
            sx: {
              bgcolor: '#fff',
              fontSize: '1.5rem',
              lineHeight: 1.8,
              '& fieldset': { border: `3px solid ${INK} !important` },
            },
          },
        }}
      />
      {pad && (
        <KanaPad
          multiline={multiline}
          onInsert={(text) => edit((s) => insertAt(s, text))}
          onDelete={() => edit(deleteBefore)}
          onCycle={() => edit(cycleBefore)}
        />
      )}
      <SubButton onClick={togglePad} sx={{ alignSelf: 'flex-start' }}>
        {pad ? '⌨️ キーボードで かく' : 'あ ボタンで かく'}
      </SubButton>
    </Stack>
  );
}
