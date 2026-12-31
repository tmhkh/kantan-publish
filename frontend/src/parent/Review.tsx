import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { type ReactNode, useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { FindingContext } from '../components/FindingContext';
import { FINDING_TEXT } from '../lib/findingText';
import { buildSlides } from '../lib/slides';
import { saveWork, useStore, useWork } from '../lib/store';
import type { Audience, Finding, FindingField, Work } from '../lib/types';
import {
  approvalBlockers,
  approve,
  editWork,
  maskFinding,
  needsRecheck,
  passedFindings,
  returnToChild,
  runCheck,
  type WorkflowErrorCode,
} from '../lib/workflow';
import { ASK, STOP } from '../theme';
import { SlideStack } from '../view/SlideView';
import { WorkPage } from '../view/WorkPage';

const BLOCKER: Record<WorkflowErrorCode, string> = {
  forbidden: '保護者だけが承認できます。',
  not_checked: '内容の確認が終わっていません。',
  changed_after_check: '確認した後に内容が変わりました。もう一度確認してください。',
  unresolved_findings: '「確認すること」がまだ残っています。',
  unconfirmed_images: 'まだ確認していない画像があります。',
  family_word_in_public:
    '家族の登録ワードが入っているため「みんな」には公開できません。伏せるか、「かぞくだけ」を選んでください。',
  wrong_status: 'この作品は承認待ちではありません。',
  empty: '内容がありません。',
};

const FIELD: Record<FindingField, string> = {
  title: '題名',
  body: '本文',
  sources: '調べたもの',
  page: 'スライド',
};

const STAMPS = ['💮', '👍', '✨', '✏️'];

const toggle = (list: string[], id: string): string[] =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

export function Review() {
  const { id } = useParams();
  const { loaded } = useStore();
  const work = useWork(id);
  if (!loaded) return null;
  // 承認するとここに来る
  if (work?.status === 'published') return <Navigate to={`/parent/share/${work.id}`} replace />;
  if (work?.status !== 'requested') return <Navigate to="/parent" replace />;
  return <ReviewWork key={work.id} work={work} />;
}

function ReviewWork({ work }: { work: Work }) {
  const { words } = useStore();
  const [accepted, setAccepted] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const [audience, setAudience] = useState<Audience>('family');
  const [contest, setContest] = useState(false);
  const [view, setView] = useState<'page' | 'slides'>('page');
  const [dialog, setDialog] = useState<'approve' | 'return' | null>(null);
  const [problem, setProblem] = useState<WorkflowErrorCode | null>(null);

  // お願いの後に登録ワードが変わったときなどは調べ直す。失敗したら承認できないまま止める
  useEffect(() => {
    if (!needsRecheck(work, words)) return;
    runCheck(work, words, passedFindings(work)).then(saveWork, () => setProblem('not_checked'));
  }, [work, words]);

  const approval = { audience, acceptedFindings: accepted, confirmedImages: confirmed };
  const blockers = approvalBlockers(work, approval, words);
  const findings = work.check?.findings ?? [];

  const mask = (finding: Finding): void => {
    const patch = maskFinding(work, finding, FINDING_TEXT[finding.kind].replacement);
    if (!patch) return;
    // 位置がずれて別の指摘になるため、「問題なし」は選び直してもらう
    setAccepted([]);
    runCheck(editWork(work, 'parent', patch), words, passedFindings(work)).then(saveWork, () =>
      setProblem('not_checked'),
    );
  };

  const publish = (): void => {
    approve(work, 'parent', approval, words).then(
      saveWork,
      (error: { code?: WorkflowErrorCode }) => {
        setDialog(null);
        setProblem(error.code ?? 'not_checked');
      },
    );
  };

  return (
    <Stack spacing={3}>
      <Typography variant="h1">「{work.title}」を確認する</Typography>
      <Box
        sx={{
          display: 'grid',
          gap: 3,
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr)' },
        }}
      >
        <Box component="section">
          <Typography variant="h2" sx={{ mb: 1 }}>
            見る人にはこう見えます
          </Typography>
          <ToggleButtonGroup
            exclusive
            value={view}
            onChange={(_, next: 'page' | 'slides' | null) => next && setView(next)}
            aria-label="見せ方"
            sx={{ mb: 1, bgcolor: '#fff' }}
          >
            <ToggleButton value="page">ページ</ToggleButton>
            <ToggleButton value="slides">スライド</ToggleButton>
          </ToggleButtonGroup>
          <Box
            sx={{
              maxHeight: { xs: 420, md: '75vh' },
              overflow: 'auto',
              position: { md: 'sticky' },
              top: 16,
            }}
            tabIndex={0}
            aria-label="プレビュー"
          >
            {view === 'page' ? (
              <WorkPage content={work} />
            ) : (
              <SlideStack content={work} slides={buildSlides(work)} />
            )}
          </Box>
        </Box>

        <Stack spacing={3}>
          <Card
            title={`1. 確認すること（残り ${findings.filter((f) => !accepted.includes(f.id)).length}件）`}
          >
            {findings.length === 0 && (
              <Typography>規則に当てはまる言葉は見つかりませんでした。</Typography>
            )}
            <Stack spacing={2}>
              {findings.map((finding) => (
                <FindingRow
                  key={finding.id}
                  work={work}
                  finding={finding}
                  accepted={accepted.includes(finding.id)}
                  onAccept={() => setAccepted(toggle(accepted, finding.id))}
                  onMask={() => mask(finding)}
                />
              ))}
            </Stack>
            <Alert severity="info" sx={{ mt: 2 }}>
              試作で調べているのは、電話番号や学校名などの決まった形の言葉と、登録ワードだけです。
              <strong>写真の中身と、文章の流れから本人が分かるかどうかは調べていません。</strong>
              プレビューを一度通して読んでください。
            </Alert>
          </Card>

          {work.images.length > 0 && (
            <Card
              title={`2. 画像を1枚ずつ見る（残り ${work.images.filter((i) => !confirmed.includes(i.id)).length}枚）`}
            >
              <Typography variant="body2" sx={{ mb: 1 }}>
                顔、名札・制服、表札・郵便物、車のナンバー、家の外観が写っていないか見てください。撮影場所などの情報は自動で取り除いてあります。
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gap: 1.5,
                  gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                }}
              >
                {work.images.map((image, i) => (
                  <Box key={image.id}>
                    <Box
                      component="img"
                      src={image.dataUrl}
                      alt=""
                      sx={{
                        width: '100%',
                        aspectRatio: '4 / 3',
                        objectFit: 'contain',
                        bgcolor: '#E6ECF1',
                      }}
                    />
                    <FormControlLabel
                      label={`${i + 1}枚目は問題なし`}
                      control={
                        <Checkbox
                          checked={confirmed.includes(image.id)}
                          onChange={() => setConfirmed(toggle(confirmed, image.id))}
                        />
                      }
                    />
                  </Box>
                ))}
              </Box>
            </Card>
          )}

          <Card title={`${work.images.length > 0 ? 3 : 2}. だれに見せるか`}>
            <RadioGroup
              aria-label="公開範囲"
              value={audience}
              onChange={(e) => setAudience(e.target.value as Audience)}
            >
              <FormControlLabel
                value="family"
                control={<Radio />}
                label="かぞくだけ — リンクを知っている人だけ。検索に出ず、90日で見られなくなります"
              />
              <FormControlLabel
                value="public"
                control={<Radio />}
                label="みんな — だれでも見られ、検索に出ることがあります"
              />
            </RadioGroup>
            <FormControlLabel
              control={
                <Checkbox checked={contest} onChange={(e) => setContest(e.target.checked)} />
              }
              label="コンクールや新聞に応募するかもしれない"
            />
            {contest && (
              <Alert severity="warning">
                「未発表の作品に限る」とする募集があります。先に「みんな」に公開すると応募できなくなることがあるので、募集要項を確かめてください。
              </Alert>
            )}
            {audience === 'public' && (
              <Alert severity="warning" sx={{ mt: 1 }}>
                公開した後に取り下げても、だれかが保存したものは消せません。
              </Alert>
            )}
          </Card>

          <Paper variant="outlined" sx={{ p: 2, position: 'sticky', bottom: 8, zIndex: 1 }}>
            {(problem ? [problem] : blockers).map((code) => (
              <Typography key={code} variant="body2" color="error" sx={{ mb: 1 }}>
                {BLOCKER[code]}
              </Typography>
            ))}
            <Stack direction="row" spacing={1.5}>
              <Button
                variant="contained"
                size="large"
                disabled={blockers.length > 0}
                onClick={() => {
                  setProblem(null);
                  setDialog('approve');
                }}
              >
                承認して公開する
              </Button>
              <Button variant="outlined" size="large" onClick={() => setDialog('return')}>
                子どもに返す
              </Button>
            </Stack>
          </Paper>
        </Stack>
      </Box>

      <Dialog open={dialog === 'approve'} onClose={() => setDialog(null)}>
        <DialogTitle>保護者本人の確認</DialogTitle>
        <DialogContent>
          「{work.title}」を<strong>{audience === 'public' ? 'みんな' : 'かぞくだけ'}</strong>
          に公開します。本番では、ここでパスキーによる確認をもう一度行います。
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>やめる</Button>
          <Button variant="contained" onClick={publish}>
            公開する
          </Button>
        </DialogActions>
      </Dialog>
      {dialog === 'return' && (
        <ReturnDialog
          onClose={() => setDialog(null)}
          onSend={(message) => saveWork(returnToChild(work, 'parent', message))}
        />
      )}
    </Stack>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper component="section" variant="outlined" sx={{ p: 2.5 }}>
      <Typography variant="h2" sx={{ mb: 1.5 }}>
        {title}
      </Typography>
      {children}
    </Paper>
  );
}

interface FindingRowProps {
  work: Work;
  finding: Finding;
  accepted: boolean;
  onAccept: () => void;
  onMask: () => void;
}

function FindingRow({ work, finding, accepted, onAccept, onMask }: FindingRowProps) {
  const text = FINDING_TEXT[finding.kind];
  const color = finding.severity === 'stop' ? STOP : ASK;
  const where = `${FIELD[finding.field]}${finding.page === null ? '' : ` ${finding.page + 1}枚目`}`;
  return (
    <Box sx={{ borderLeft: `4px solid ${color}`, pl: 2, opacity: accepted ? 0.65 : 1 }}>
      <Typography sx={{ fontWeight: 700 }}>
        {finding.severity === 'stop' ? '要注意: ' : '確認: '}
        {text.parent}
        <Typography component="span" variant="body2" color="text.secondary">
          （{where}）
        </Typography>
      </Typography>
      <Typography component="div" sx={{ my: 0.5 }}>
        <FindingContext content={work} finding={finding} color={color} />
      </Typography>
      <Stack direction="row" spacing={1}>
        <Button
          size="small"
          variant={accepted ? 'contained' : 'outlined'}
          color="success"
          aria-pressed={accepted}
          onClick={onAccept}
        >
          {accepted ? '✔ 問題なし' : '問題なし'}
        </Button>
        {finding.field === 'page' ? (
          <Typography variant="body2" color="text.secondary" sx={{ alignSelf: 'center' }}>
            スライドの文字は、子どもに返して直してもらいます
          </Typography>
        ) : (
          <Button size="small" variant="outlined" onClick={onMask}>
            「{text.replacement}」に伏せる
          </Button>
        )}
      </Stack>
    </Box>
  );
}

function ReturnDialog({
  onClose,
  onSend,
}: {
  onClose: () => void;
  onSend: (m: { stamp: string; text: string }) => void;
}) {
  const [stamp, setStamp] = useState('💮');
  const [text, setText] = useState('');
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>ひとこと付けて返す</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} role="group" aria-label="スタンプ">
            {STAMPS.map((s) => (
              <Button
                key={s}
                variant={s === stamp ? 'contained' : 'outlined'}
                aria-pressed={s === stamp}
                onClick={() => setStamp(s)}
                sx={{ fontSize: '1.4rem' }}
              >
                {s}
              </Button>
            ))}
          </Stack>
          <TextField
            multiline
            minRows={2}
            label="ひとこと（ひらがなで）"
            placeholder="れい：よく しらべたね。がっこうの なまえだけ なおそう。"
            value={text}
            onChange={(e) => setText(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 100 } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>やめる</Button>
        <Button
          variant="contained"
          disabled={text.trim() === ''}
          onClick={() => onSend({ stamp, text: text.trim() })}
        >
          返す
        </Button>
      </DialogActions>
    </Dialog>
  );
}
