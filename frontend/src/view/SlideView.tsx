import { Box, type SxProps, Typography } from '@mui/material';
import { fitFont, type Slide } from '../lib/slides';
import type { Content, Theme } from '../lib/types';
import { NICKNAME, SERIF } from './WorkPage';

const LOOK: Record<Theme, { page: SxProps; accent: string }> = {
  newspaper: {
    page: { bgcolor: '#FBFBF8', color: '#1C1C1C', fontFamily: SERIF, border: '1px solid #1C1C1C' },
    accent: '#1C1C1C',
  },
  notebook: {
    page: { bgcolor: '#fff', color: '#20324A', borderLeft: '1.4cqw solid #E9899A' },
    accent: '#7DB7D3',
  },
  blackboard: {
    page: { bgcolor: '#1F4D3E', color: '#F7F7EE', border: '1.4cqw solid #9B6B3D' },
    accent: '#F4DE8B',
  },
};

const words: SxProps = {
  fontFamily: 'inherit',
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-wrap',
  // 対応しているブラウザでは、言葉の途中で行が変わらない
  wordBreak: 'auto-phrase',
};

/** 1 枚の中で文字に使える広さ。単位は 1 枚の横幅の 1/100（cqw） */
const FULL = { width: 84, height: 44 };
const HALF = { width: 40, height: 44 };
const LINE = 1.6;
const cqw = (size: number): string => `${size}cqw`;

/** スライドの 1 枚。大きさは置いた場所の横幅に合わせ、画面でも印刷でも同じ見た目にする */
export function SlideView({ content, slide }: { content: Content; slide: Slide }) {
  const { page, accent } = LOOK[content.theme];
  return (
    <Box sx={{ width: '100%', containerType: 'inline-size' }}>
      <Box
        sx={[
          {
            aspectRatio: '16 / 9',
            overflow: 'hidden',
            display: 'grid',
            placeItems: 'center',
            px: '6cqw',
            py: '4cqw',
            printColorAdjust: 'exact',
          },
          ...(Array.isArray(page) ? page : [page]),
        ]}
      >
        <Inside content={content} slide={slide} accent={accent} />
      </Box>
    </Box>
  );
}

function Inside({ content, slide, accent }: { content: Content; slide: Slide; accent: string }) {
  if (slide.kind === 'title') {
    const title = content.title || '（だいめい なし）';
    return (
      <Box sx={{ textAlign: 'center', maxWidth: '100%' }}>
        <Typography
          component="h2"
          sx={{
            ...words,
            fontWeight: 700,
            fontSize: cqw(fitFont(title, { width: 84, height: 30 }, 8.5, LINE)),
            lineHeight: LINE,
            borderBottom: `.6cqw solid ${accent}`,
            pb: '2cqw',
          }}
        >
          {title}
        </Typography>
        <Typography sx={{ ...words, fontSize: '3.4cqw', mt: '2.5cqw' }}>🦊 {NICKNAME}</Typography>
      </Box>
    );
  }
  if (slide.kind === 'sources') {
    const text = content.sources.trim();
    const columns = text.split('\n').length > 6 ? 2 : 1;
    // 2 段のときは、段の終わりに空きが出る分を引いておく
    const area = columns === 2 ? { width: 40, height: 62 } : { width: 84, height: 35 };
    return (
      <Box sx={{ width: '100%' }}>
        <Typography
          component="h2"
          sx={{ ...words, fontWeight: 700, fontSize: '4.4cqw', color: accent, mb: '1.5cqw' }}
        >
          しらべた もの
        </Typography>
        <Typography
          sx={{
            ...words,
            columnCount: columns,
            columnGap: '4cqw',
            fontSize: cqw(fitFont(text, area, 4.4, LINE)),
            lineHeight: LINE,
          }}
        >
          {text}
        </Typography>
      </Box>
    );
  }
  if (slide.kind === 'image') return <Photo dataUrl={slide.image.dataUrl} title={content.title} />;
  const text = (
    <Typography
      sx={{
        ...words,
        fontSize: cqw(fitFont(slide.text, slide.image ? HALF : FULL, 6.4, LINE)),
        lineHeight: LINE,
      }}
    >
      {slide.text}
    </Typography>
  );
  if (!slide.image) return text;
  return (
    <Box
      sx={{
        width: '100%',
        height: '100%',
        minHeight: 0,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
        gap: '3cqw',
        alignItems: 'center',
      }}
    >
      {text}
      <Photo dataUrl={slide.image.dataUrl} title={content.title} />
    </Box>
  );
}

function Photo({ dataUrl, title }: { dataUrl: string; title: string }) {
  return (
    <Box
      component="img"
      src={dataUrl}
      alt={`${title}の しゃしん`}
      sx={{ display: 'block', mx: 'auto', maxWidth: '100%', maxHeight: '45cqw' }}
    />
  );
}

/** 全部の枚数を縦に並べる。印刷では 1 枚を 1 ページにする */
export function SlideStack({ content, slides }: { content: Content; slides: Slide[] }) {
  return (
    <Box
      sx={{ display: 'grid', gap: 2, '@media print': { display: 'block' } }}
      aria-label="スライド"
      role="group"
    >
      {slides.map((slide, i) => (
        <Box
          key={i}
          sx={{
            '@media print': {
              height: '100vh',
              display: 'grid',
              placeItems: 'center',
              breakInside: 'avoid',
              '&:not(:last-child)': { breakAfter: 'page' },
            },
          }}
        >
          <SlideView content={content} slide={slide} />
        </Box>
      ))}
    </Box>
  );
}
