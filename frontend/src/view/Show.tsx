import { Box, ThemeProvider, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { slidesPath } from '../child/steps';
import { SubButton } from '../components/BigButton';
import { buildSlides } from '../lib/slides';
import { useStore, useWork } from '../lib/store';
import { isEditable, isEmpty } from '../lib/workflow';
import { INK, kidsTheme, SUN } from '../theme';
import { SlideView } from './SlideView';

/** 発表会。この画面に映すだけで外には出ないので、承認の前でも使える */
export function Show() {
  const { id } = useParams();
  const { loaded } = useStore();
  const work = useWork(id);
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const content = work?.published?.snapshot ?? work;
  const slides = content ? buildSlides(content) : [];
  // 最後の次に「おしまい」を 1 枚足す
  const last = slides.length;
  const index = Math.min(page, last);
  const slide = slides[index];

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') setPage(Math.min(last, index + 1));
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') setPage(Math.max(0, index - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, last]);

  if (!loaded) return null;
  if (!work || !content || (!work.published && isEmpty(work))) return <Navigate to="/" replace />;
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
          sx={{ flex: 1, minHeight: 0, display: 'grid', placeItems: 'center', p: { xs: 1, sm: 2 } }}
        >
          {slide ? (
            // 画面の縦と横のどちらにも収まる、いちばん大きい 16:9
            <Box sx={{ width: 'min(100%, (100dvh - 140px) * 16 / 9)' }}>
              <SlideView content={content} slide={slide} />
            </Box>
          ) : (
            <Typography sx={{ fontSize: 'clamp(2.2rem, 8vw, 6rem)', fontWeight: 700 }}>
              おしまい 👏
            </Typography>
          )}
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
          <SubButton disabled={index === 0} onClick={() => setPage(index - 1)}>
            ◀ まえ
          </SubButton>
          <SubButton
            onClick={() =>
              void navigate(work.kind === 'article' && isEditable(work) ? slidesPath(work) : '/')
            }
          >
            おわる
          </SubButton>
          <SubButton
            onClick={() => void document.documentElement.requestFullscreen?.()}
            sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
          >
            おおきく する
          </SubButton>
          <SubButton disabled={index === last} onClick={() => setPage(index + 1)}>
            つぎ ▶
          </SubButton>
        </Box>
      </Box>
    </ThemeProvider>
  );
}
