import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import { Link, Navigate, useParams } from 'react-router-dom';
import { type Destination, DESTINATIONS, unavailableReason } from '../lib/destinations';
import { useStore, useWork } from '../lib/store';
import type { Work } from '../lib/types';

/** 公開した作品の届け先。design.md「媒体」 */
export function Share() {
  const { id } = useParams();
  const { loaded } = useStore();
  const work = useWork(id);
  if (!loaded) return null;
  if (!work?.published) return <Navigate to="/parent" replace />;
  const { audience } = work.published;
  return (
    <Stack spacing={3}>
      <Typography variant="h1">「{work.title}」の届け先</Typography>
      <Alert severity="success">
        承認しました（公開範囲: {audience === 'public' ? 'みんな' : 'かぞくだけ'}
        ）。試作なので、実際には公開されていません。
      </Alert>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        {DESTINATIONS.map((d) => {
          const reason = unavailableReason(d, work.kind, audience);
          return (
            <Paper
              key={d.id}
              variant="outlined"
              sx={{ p: 2, bgcolor: reason ? 'transparent' : '#fff' }}
            >
              <Typography sx={{ fontWeight: 700 }}>
                <span aria-hidden>{d.icon}</span> {d.name}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {d.description}
              </Typography>
              {reason ? (
                <Typography variant="body2">{reason}</Typography>
              ) : (
                <Action destination={d} work={work} />
              )}
            </Paper>
          );
        })}
      </Box>
      <Button component={Link} to="/parent" sx={{ alignSelf: 'flex-start' }}>
        一覧に戻る
      </Button>
    </Stack>
  );
}

function Action({ destination, work }: { destination: Destination; work: Work }) {
  const open = { target: '_blank', rel: 'noopener' } as const;
  if (destination.id === 'line') {
    return (
      <Box
        component="blockquote"
        sx={{ m: 0, p: 1.5, bgcolor: '#EEF3F7', borderRadius: 1, fontSize: '.95rem' }}
      >
        「{work.title}」ができました。見てね！
        <br />
        （ここに公開ページのリンクが入ります）
      </Box>
    );
  }
  const [path, label] = {
    page: [`/page/${work.id}`, 'ページの見本を開く'],
    print: [`/page/${work.id}?print`, '印刷画面を開く'],
    slides: [`/page/${work.id}?as=slides&print`, 'スライドの印刷画面を開く'],
    tv: [`/show/${work.id}`, '発表会を始める'],
  }[destination.id] ?? [`/page/${work.id}`, '開く'];
  return (
    <Button component="a" href={path} variant="outlined" {...open}>
      {label}
    </Button>
  );
}
