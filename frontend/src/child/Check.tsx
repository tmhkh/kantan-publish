import { Box, Stack, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { BigButton, SubButton } from '../components/BigButton';
import { FindingContext } from '../components/FindingContext';
import { FINDING_TEXT } from '../lib/findingText';
import { saveWork, useStore, useWork } from '../lib/store';
import type { Content, Finding, Work } from '../lib/types';
import {
  editWork,
  isEmpty,
  maskFinding,
  passedFindings,
  passFinding,
  requestApproval,
  runCheck,
} from '../lib/workflow';
import { ASK, INK, STOP } from '../theme';
import { WorkPage } from '../view/WorkPage';
import { ChildShell } from './ChildShell';
import { firstStep } from './steps';

export function Check() {
  const { id } = useParams();
  const { loaded, words } = useStore();
  const work = useWork(id);
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(false);
  const needsCheck = work !== undefined && !work.check && !failed && !isEmpty(work) && !asked;

  useEffect(() => {
    if (!needsCheck || !work) return;
    // 失敗したら「問題なし」にせず、調べ直しの画面を出す
    runCheck(work, words).then(saveWork, () => setFailed(true));
  }, [needsCheck, work, words]);

  if (!loaded) return null;
  if (!work) return <Navigate to="/" replace />;
  if (asked) return <Asked />;
  if (work.status === 'requested' || work.status === 'published')
    return <Navigate to="/" replace />;
  const makeTop = `/make/${work.id}/${firstStep(work.kind)}`;
  if (isEmpty(work)) return <Navigate to={makeTop} replace />;

  if (failed) {
    return (
      <ChildShell
        title="まだ しらべられて いないよ"
        hint="もういちど おしてみてね。"
        backTo={makeTop}
      >
        <BigButton onClick={() => setFailed(false)}>もういちど しらべる</BigButton>
      </ChildShell>
    );
  }
  if (!work.check) return <ChildShell title="しらべて いるよ…">{null}</ChildShell>;

  const passed = work.check.childPassed;
  const remaining = work.check.findings.filter((f) => !passed.includes(f.id));
  const current = remaining[0];

  const recheck = (patch: Partial<Content>): void => {
    runCheck(editWork(work, 'child', patch), words, passedFindings(work)).then(saveWork, () =>
      setFailed(true),
    );
  };

  if (current) {
    return (
      <FindingCard
        key={current.id}
        work={work}
        finding={current}
        count={remaining.length}
        onFix={recheck}
      />
    );
  }

  const send = (): void => {
    requestApproval(work).then(
      (requested) => {
        setAsked(true);
        saveWork(requested);
      },
      () => setFailed(true),
    );
  };

  return (
    <ChildShell
      title="できた！ おうちの人に みてもらおう"
      hint={
        passed.length > 0
          ? `おうちの人に きくことが ${passed.length}こ あるよ。`
          : 'あぶない ことばは みつからなかったよ。さいごは おうちの人が みるよ。'
      }
      backTo={makeTop}
    >
      <Stack spacing={4}>
        <Stack direction="row" sx={{ justifyContent: 'center' }}>
          <BigButton onClick={send}>🙋 おうちの人に おねがいする</BigButton>
        </Stack>
        {work.images.length > 0 && (
          <Box sx={{ bgcolor: '#fff', border: `2px solid ${INK}`, borderRadius: 4, p: 2.5 }}>
            <Typography>しゃしんに、かおや なふだ、おうちが うつって いないかな？</Typography>
            <SubButton sx={{ mt: 1.5 }} onClick={() => void navigate(`/make/${work.id}/photos`)}>
              しゃしんを みなおす
            </SubButton>
          </Box>
        )}
        <WorkPage content={work} />
      </Stack>
    </ChildShell>
  );
}

interface CardProps {
  work: Work;
  finding: Finding;
  count: number;
  onFix: (patch: Partial<Content>) => void;
}

function FindingCard({ work, finding, count, onFix }: CardProps) {
  const navigate = useNavigate();
  const text = FINDING_TEXT[finding.kind];
  const patch = maskFinding(work, finding, text.replacement);
  const step = finding.field === 'page' ? 'photos' : finding.field;
  const color = finding.severity === 'stop' ? STOP : ASK;
  return (
    <ChildShell
      title={text.child}
      hint={text.why}
      backTo={`/make/${work.id}/${firstStep(work.kind)}`}
    >
      <Stack spacing={3}>
        <Typography role="status" sx={{ fontWeight: 700 }}>
          あと {count}こ みてみよう
        </Typography>
        <Box
          sx={{
            bgcolor: '#fff',
            border: `4px solid ${color}`,
            borderRadius: 4,
            p: 3,
            fontSize: '1.5rem',
          }}
        >
          <FindingContext content={work} finding={finding} color={color} />
          {finding.page !== null && (
            <Typography>（{finding.page + 1}まいめの スライド）</Typography>
          )}
        </Box>
        {patch ? (
          <BigButton onClick={() => onFix(patch)}>「{text.replacement}」に かえる</BigButton>
        ) : (
          <BigButton onClick={() => void navigate(`/make/${work.id}/photos`)}>
            🙂 スライドを みなおす
          </BigButton>
        )}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          {patch && (
            <SubButton sx={{ flex: 1 }} onClick={() => void navigate(`/make/${work.id}/${step}`)}>
              じぶんで なおす
            </SubButton>
          )}
          <SubButton sx={{ flex: 1 }} onClick={() => saveWork(passFinding(work, finding.id))}>
            このままで、おうちの人に きく
          </SubButton>
        </Stack>
      </Stack>
    </ChildShell>
  );
}

function Asked() {
  const navigate = useNavigate();
  return (
    <ChildShell
      title="おねがい したよ！"
      hint="おうちの人が みてくれるまで まっててね。だれかに とどくのは、おうちの人が いいよと いってからだよ。"
    >
      <Stack sx={{ alignItems: 'center' }} spacing={3}>
        <Box aria-hidden sx={{ fontSize: '6rem', lineHeight: 1.2 }}>
          📮
        </Box>
        <BigButton onClick={() => void navigate('/')}>さいしょに もどる</BigButton>
      </Stack>
    </ChildShell>
  );
}
