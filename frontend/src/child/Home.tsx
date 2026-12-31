import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SubButton } from '../components/BigButton';
import { createSample } from '../lib/sample';
import { saveWork, useStore } from '../lib/store';
import type { Work, WorkKind, WorkStatus } from '../lib/types';
import { createWork, withdrawRequest } from '../lib/workflow';
import { INK, SUN } from '../theme';
import { ChildShell } from './ChildShell';
import { firstStep } from './steps';

const KINDS: { kind: WorkKind; icon: string; name: string; note: string }[] = [
  { kind: 'article', icon: '✏️', name: 'きじを かく', note: 'もじと しゃしんで つくる' },
  { kind: 'paper', icon: '📷', name: 'かみの さくひん', note: 'かみに かいたものを とる' },
  { kind: 'slides', icon: '🖼️', name: 'スライド', note: 'つくった スライドを のせる' },
];

const STATUS: Record<WorkStatus, string> = {
  draft: '✏️ つくっている とちゅう',
  checked: '✏️ つくっている とちゅう',
  requested: '👀 おうちの人が みるのを まっているよ',
  published: '🎉 みんなに とどいたよ',
  unpublished: '📦 いまは しまってあるよ',
};

export function Home() {
  const { works, loaded } = useStore();
  const navigate = useNavigate();
  const [showHidden, setShowHidden] = useState(false);
  const sorted = [...works].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const visible = sorted.filter((w) => showHidden || !w.hidden);
  const hasHidden = works.some((w) => w.hidden);

  const start = (work: Work): void => {
    saveWork(work);
    void navigate(`/make/${work.id}/${firstStep(work.kind)}`);
  };

  return (
    <ChildShell title="きょうは なにを つくる？">
      <Box
        sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}
      >
        {KINDS.map(({ kind, icon, name, note }) => (
          <ButtonBase
            key={kind}
            onClick={() => start(createWork(kind))}
            sx={{
              bgcolor: '#fff',
              border: `3px solid ${INK}`,
              borderRadius: 5,
              boxShadow: `0 6px 0 ${INK}`,
              p: 3,
              flexDirection: { xs: 'row', sm: 'column' },
              justifyContent: { xs: 'flex-start', sm: 'center' },
              gap: 1.5,
              textAlign: { xs: 'left', sm: 'center' },
              '&:hover': { bgcolor: '#FFF6D6' },
              '&:active': { transform: 'translateY(4px)', boxShadow: `0 2px 0 ${INK}` },
            }}
          >
            <Box component="span" aria-hidden sx={{ fontSize: '3.4rem', lineHeight: 1.1 }}>
              {icon}
            </Box>
            <Box component="span">
              <Typography
                component="span"
                sx={{ display: 'block', fontWeight: 700, fontSize: '1.4rem' }}
              >
                {name}
              </Typography>
              <Typography
                component="span"
                sx={{ display: 'block', fontSize: '1.05rem', lineHeight: 1.5 }}
              >
                {note}
              </Typography>
            </Box>
          </ButtonBase>
        ))}
      </Box>

      {visible.length > 0 && (
        <Typography variant="h2" sx={{ mt: 6, mb: 2 }}>
          つくった もの
        </Typography>
      )}
      <Stack component="ul" spacing={2} sx={{ p: 0, m: 0, listStyle: 'none' }}>
        {visible.map((work) => (
          <WorkCard key={work.id} work={work} />
        ))}
      </Stack>
      {hasHidden && (
        <SubButton sx={{ mt: 2 }} onClick={() => setShowHidden(!showHidden)}>
          {showHidden ? 'かくした ものを しまう' : 'かくした ものも みる'}
        </SubButton>
      )}

      <Box
        component="footer"
        sx={{ mt: 8, pt: 2, borderTop: `2px dashed ${INK}`, fontSize: '.95rem' }}
      >
        <Stack
          direction="row"
          useFlexGap
          spacing={2}
          sx={{ flexWrap: 'wrap', alignItems: 'center' }}
        >
          <SubButton to="/parent">おうちの人は こちら</SubButton>
          {loaded && (
            <SubButton onClick={() => start(createSample())}>れいの きじで ためす</SubButton>
          )}
        </Stack>
        <Typography sx={{ fontSize: '.95rem', mt: 1 }}>
          試作版です。作品はこのブラウザの中だけに保存され、インターネットには公開されません。
        </Typography>
      </Box>
    </ChildShell>
  );
}

function WorkCard({ work }: { work: Work }) {
  const editable = work.status !== 'requested' && work.status !== 'published';
  return (
    <Box
      component="li"
      sx={{ bgcolor: '#fff', borderRadius: 4, p: 2.5, border: `2px solid ${INK}` }}
    >
      <Typography sx={{ fontWeight: 700, fontSize: '1.35rem' }}>
        {work.title || 'だいめいは まだ ないよ'}
      </Typography>
      <Typography sx={{ fontSize: '1.1rem' }}>{STATUS[work.status]}</Typography>
      {work.message && (
        <Box sx={{ bgcolor: SUN, borderRadius: 3, p: 2, my: 1 }}>
          <Typography sx={{ fontWeight: 700, fontSize: '1.1rem' }}>おうちの人から</Typography>
          <Typography>
            {work.message.stamp} {work.message.text}
          </Typography>
        </Box>
      )}
      <Stack direction="row" useFlexGap spacing={1.5} sx={{ flexWrap: 'wrap', mt: 1.5 }}>
        {editable && (
          <SubButton to={`/make/${work.id}/${firstStep(work.kind)}`}>つづきを つくる</SubButton>
        )}
        {work.status === 'requested' && (
          <SubButton onClick={() => saveWork(withdrawRequest(work))}>やっぱり なおす</SubButton>
        )}
        {work.status === 'published' && (
          <>
            <SubButton to={`/page/${work.id}`}>みる</SubButton>
            <SubButton to={`/show/${work.id}`}>📺 はっぴょうかい</SubButton>
            <SubButton
              disabled={work.wantsRemoval}
              onClick={() => saveWork({ ...work, wantsRemoval: true })}
            >
              {work.wantsRemoval ? 'おうちの人に つたえたよ' : 'けしてほしい'}
            </SubButton>
          </>
        )}
        {editable && (
          <SubButton onClick={() => saveWork({ ...work, hidden: !work.hidden })}>
            {work.hidden ? 'もとに もどす' : 'かくす'}
          </SubButton>
        )}
      </Stack>
    </Box>
  );
}
