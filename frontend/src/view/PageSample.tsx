import { Box, Button, Container, GlobalStyles, Typography } from '@mui/material';
import { useEffect } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useStore, useWork } from '../lib/store';
import { WorkPage } from './WorkPage';

/** 公開ページの見本。本番では、スクリプトを含まない静的な HTML にする */
export function PageSample() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { loaded } = useStore();
  const work = useWork(id);
  const navigate = useNavigate();
  const printing = params.has('print');
  const ready = loaded && Boolean(work?.published);

  useEffect(() => {
    if (!printing || !ready) return;
    // 画像の表示を待ってから印刷画面を出す
    const timer = window.setTimeout(() => window.print(), 500);
    return () => window.clearTimeout(timer);
  }, [printing, ready]);

  if (!loaded) return null;
  if (!work?.published) return <Navigate to="/" replace />;
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#E9EEF2', '@media print': { bgcolor: '#fff' } }}>
      <GlobalStyles
        styles={{
          '@page': { margin: '12mm' },
          '@media print': { '.no-print': { display: 'none' } },
        }}
      />
      <Box
        className="no-print"
        sx={{
          bgcolor: '#17324D',
          color: '#fff',
          p: 1.5,
          display: 'flex',
          gap: 2,
          alignItems: 'center',
        }}
      >
        <Button color="inherit" onClick={() => void navigate('/')}>
          ◀ もどる
        </Button>
        <Typography variant="body2">
          公開ページの見本（試作）。このブラウザの中だけで見られます。
        </Typography>
      </Box>
      <Container maxWidth="md" sx={{ py: { xs: 2, sm: 4 }, '@media print': { p: 0 } }}>
        <WorkPage content={work.published.snapshot} />
      </Container>
    </Box>
  );
}
