import { Box, ThemeProvider, Typography } from '@mui/material';
import { type ReactNode, useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { SubButton } from '../components/BigButton';
import { useStore, useWork } from '../lib/store';
import type { Content } from '../lib/types';
import { INK, kidsTheme, SUN } from '../theme';
import { NICKNAME } from './WorkPage';

/** 発表会で 1 枚ずつめくる画面の中身。題名 → 画像・文章 → おしまい */
function toPages(content: Content): ReactNode[] {
  const paragraphs = content.body.split('\n').filter((line) => line.trim() !== '');
  return [
    <Box key="title" sx={{ textAlign: 'center' }}>
      <Typography
        component="h1"
        sx={{ fontSize: 'clamp(2.2rem, 8vw, 6rem)', fontWeight: 700, lineHeight: 1.3 }}
      >
        {content.title}
      </Typography>
      <Typography sx={{ fontSize: 'clamp(1.2rem, 3vw, 2.2rem)', mt: 3 }}>🦊 {NICKNAME}</Typography>
    </Box>,
    ...paragraphs.map((text, i) => (
      <Typography
        key={`p${i}`}
        sx={{ fontSize: 'clamp(1.6rem, 4.6vw, 3.6rem)', lineHeight: 1.7, maxWidth: '22em' }}
      >
        {text}
      </Typography>
    )),
    ...content.images.map((image, i) => (
      <Box
        key={image.id}
        component="img"
        src={image.dataUrl}
        alt={`${i + 1}まいめ`}
        sx={{ maxWidth: '100%', maxHeight: '78vh', objectFit: 'contain' }}
      />
    )),
    <Typography key="end" sx={{ fontSize: 'clamp(2.2rem, 8vw, 6rem)', fontWeight: 700 }}>
      おしまい 👏
    </Typography>,
  ];
}

export function Show() {
  const { id } = useParams();
  const { loaded } = useStore();
  const work = useWork(id);
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const pages = work?.published ? toPages(work.published.snapshot) : [];
  const last = pages.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(last, i + 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [last]);

  if (!loaded) return null;
  if (!work?.published) return <Navigate to="/" replace />;
  return (
    <ThemeProvider theme={kidsTheme}>
      <Box
        sx={{
          height: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          bgcolor: '#FFFDF5',
          color: INK,
          fontFamily: kidsTheme.typography.fontFamily,
        }}
      >
        <Box
          aria-live="polite"
          sx={{
            flex: 1,
            minHeight: 0,
            overflow: 'auto',
            display: 'grid',
            placeItems: 'center',
            p: 3,
          }}
        >
          {pages[index]}
        </Box>
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1,
            p: 1.5,
            bgcolor: SUN,
          }}
        >
          <SubButton disabled={index === 0} onClick={() => setIndex(index - 1)}>
            ◀ まえ
          </SubButton>
          <SubButton onClick={() => void navigate('/')}>おわる</SubButton>
          <SubButton
            onClick={() => void document.documentElement.requestFullscreen?.()}
            sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
          >
            おおきく する
          </SubButton>
          <SubButton disabled={index === last} onClick={() => setIndex(index + 1)}>
            つぎ ▶
          </SubButton>
        </Box>
      </Box>
    </ThemeProvider>
  );
}
