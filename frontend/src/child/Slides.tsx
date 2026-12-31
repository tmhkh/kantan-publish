import { Box, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { BigButton, SubButton } from '../components/BigButton';
import {
  buildSlides,
  cutChoices,
  joinSlide,
  movePhoto,
  type Slide,
  splitSlide,
  type TextSlide,
} from '../lib/slides';
import { saveWork, useStore, useWork } from '../lib/store';
import type { SlideLayout, Work } from '../lib/types';
import { editWork, isEditable, isEmpty } from '../lib/workflow';
import { INK } from '../theme';
import { SlideView } from '../view/SlideView';
import { ChildShell } from './ChildShell';

/** 自動でできたスライドを見て、切れ目と写真の場所だけを直す */
export function Slides() {
  const { id } = useParams();
  const { loaded } = useStore();
  const work = useWork(id);
  const navigate = useNavigate();
  /** 「わける」を開いている 1 枚の、本文の中の位置 */
  const [cutting, setCutting] = useState<number | null>(null);
  if (!loaded) return null;
  if (!work || work.kind !== 'article' || !isEditable(work) || isEmpty(work))
    return <Navigate to="/" replace />;

  const change = (slides: SlideLayout): void => {
    setCutting(null);
    saveWork(editWork(work, 'child', { slides }));
  };

  return (
    <ChildShell
      title="スライドが できたよ"
      hint="へんな ところで きれていたら、なおしてね。"
      backTo={`/make/${work.id}/look`}
    >
      <Stack spacing={4}>
        <Stack direction="row" sx={{ justifyContent: 'center' }}>
          <BigButton onClick={() => void navigate(`/show/${work.id}`)}>📺 はっぴょうする</BigButton>
        </Stack>
        <Stack component="ol" spacing={3} sx={{ p: 0, m: 0, listStyle: 'none' }}>
          {buildSlides(work).map((slide, i) => (
            <Box
              component="li"
              key={i}
              sx={{ bgcolor: '#fff', border: `2px solid ${INK}`, borderRadius: 4, p: 2 }}
            >
              <Typography sx={{ fontWeight: 700, mb: 1 }}>{i + 1}まいめ</Typography>
              <Box
                sx={{
                  display: 'grid',
                  gap: 2,
                  alignItems: 'start',
                  gridTemplateColumns: {
                    xs: 'minmax(0, 1fr)',
                    sm: 'minmax(0, 3fr) minmax(0, 2fr)',
                  },
                }}
              >
                <SlideView content={work} slide={slide} />
                <Tools
                  work={work}
                  slide={slide}
                  number={i + 1}
                  onCut={(start) => setCutting(cutting === start ? null : start)}
                  onChange={change}
                />
              </Box>
              {slide.kind === 'text' && cutting === slide.start && (
                <CutPicker
                  slide={slide}
                  body={work.body}
                  onPick={(at) => change(splitSlide(work, at))}
                />
              )}
            </Box>
          ))}
        </Stack>
      </Stack>
    </ChildShell>
  );
}

interface ToolsProps {
  work: Work;
  slide: Slide;
  number: number;
  onCut: (start: number) => void;
  onChange: (slides: SlideLayout) => void;
}

function Tools({ work, slide, number, onCut, onChange }: ToolsProps) {
  if (slide.kind === 'title' || slide.kind === 'sources') return null;
  const joined = slide.kind === 'text' ? joinSlide(work, slide.start) : null;
  const back = slide.image && movePhoto(work, slide.image.id, -1);
  const next = slide.image && movePhoto(work, slide.image.id, 1);
  const label = (text: string): string => `${number}まいめ：${text}`;
  return (
    <Stack spacing={1.5}>
      {slide.kind === 'text' && cutChoices(slide, work.body).length > 1 && (
        <SubButton aria-label={label('わける')} onClick={() => onCut(slide.start)}>
          ✂️ わける
        </SubButton>
      )}
      {joined && (
        <SubButton aria-label={label('まえと くっつける')} onClick={() => onChange(joined)}>
          🧲 まえと くっつける
        </SubButton>
      )}
      {back && (
        <SubButton aria-label={label('しゃしんを まえへ')} onClick={() => onChange(back)}>
          ◀ しゃしんを まえへ
        </SubButton>
      )}
      {next && (
        <SubButton aria-label={label('しゃしんを つぎへ')} onClick={() => onChange(next)}>
          しゃしんを つぎへ ▶
        </SubButton>
      )}
    </Stack>
  );
}

function CutPicker({
  slide,
  body,
  onPick,
}: {
  slide: TextSlide;
  body: string;
  onPick: (at: number) => void;
}) {
  return (
    <Box role="group" aria-label="わける ところ" sx={{ mt: 2 }}>
      <Typography sx={{ fontWeight: 700 }}>どこで わける？ ✂️を おしてね。</Typography>
      <Stack
        direction="row"
        useFlexGap
        spacing={1}
        sx={{ flexWrap: 'wrap', alignItems: 'center', mt: 1 }}
      >
        {cutChoices(slide, body).map(({ text, at }, i) => (
          <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography component="span" sx={{ fontSize: '1.4rem' }}>
              {text}
            </Typography>
            {at !== null && (
              <SubButton
                aria-label={`「${text}」の うしろで わける`}
                onClick={() => onPick(at)}
                sx={{ minWidth: 60, px: 1 }}
              >
                ✂️
              </SubButton>
            )}
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}
