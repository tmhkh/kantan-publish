import { Box, Button, Chip, Paper, Stack, TextField, Typography } from '@mui/material';
import { type FormEvent, type ReactNode, useState } from 'react';
import { Link } from 'react-router-dom';
import { deleteWord, deleteWork, saveWord, saveWork, useStore } from '../lib/store';
import type { Work, WorkKind } from '../lib/types';
import { unpublish } from '../lib/workflow';

const KIND: Record<WorkKind, string> = { article: '記事', slides: 'スライド', paper: '紙の作品' };

const day = (iso: string): string =>
  new Date(iso).toLocaleDateString('ja-JP', { month: 'long', day: 'numeric' });

export function Dashboard() {
  const { works, loaded } = useStore();
  if (!loaded) return null;
  const by = (status: Work['status']) =>
    works.filter((w) => w.status === status).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const requested = by('requested');
  const published = by('published');
  const others = works.filter((w) => w.status !== 'requested' && w.status !== 'published');

  return (
    <Stack spacing={5}>
      <Section title={`承認待ち（${requested.length}件）`} empty="いま確認するものはありません。">
        {requested.map((work) => (
          <Row
            key={work.id}
            work={work}
            note={`確認すること ${work.check?.findings.length ?? 0}件・画像 ${work.images.length}枚`}
          >
            <Button component={Link} to={`/parent/review/${work.id}`} variant="contained">
              確認する
            </Button>
          </Row>
        ))}
      </Section>

      <Section title={`公開中（${published.length}件）`} empty="公開中の作品はありません。">
        {published.map((work) => (
          <Row
            key={work.id}
            work={work}
            note={
              work.published?.audience === 'public' ? '公開範囲: みんな' : '公開範囲: かぞくだけ'
            }
            alert={work.wantsRemoval ? '子どもが「けしてほしい」と言っています' : undefined}
          >
            <Button component={Link} to={`/parent/share/${work.id}`} variant="outlined">
              届け先
            </Button>
            <ConfirmButton
              label="取り下げる"
              confirm="本当に取り下げる"
              onConfirm={() => saveWork(unpublish(work, 'parent'))}
            />
          </Row>
        ))}
      </Section>

      <FamilyWords />

      <Section title={`作りかけ・しまってある作品（${others.length}件）`} empty="ありません。">
        {others.map((work) => (
          <Row
            key={work.id}
            work={work}
            note={work.hidden ? '子どもが隠しています' : '編集できる状態です'}
          >
            <ConfirmButton
              label="完全に消す"
              confirm="本当に消す（戻せません）"
              onConfirm={() => void deleteWork(work.id)}
            />
          </Row>
        ))}
      </Section>
    </Stack>
  );
}

function Section({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: ReactNode[];
}) {
  return (
    <Box component="section">
      <Typography variant="h2" sx={{ mb: 1.5 }}>
        {title}
      </Typography>
      {children.length > 0 ? (
        <Stack spacing={1.5}>{children}</Stack>
      ) : (
        <Typography color="text.secondary">{empty}</Typography>
      )}
    </Box>
  );
}

function Row({
  work,
  note,
  alert,
  children,
}: {
  work: Work;
  note: string;
  alert?: string | undefined;
  children: ReactNode;
}) {
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ justifyContent: 'space-between' }}
      >
        <Box>
          <Typography sx={{ fontWeight: 700 }}>{work.title || '（題名なし）'}</Typography>
          <Typography variant="body2" color="text.secondary">
            {KIND[work.kind]}・{day(work.updatedAt)}・{note}
          </Typography>
          {alert && <Chip color="warning" size="small" label={alert} sx={{ mt: 1 }} />}
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
          {children}
        </Stack>
      </Stack>
    </Paper>
  );
}

/** 取り消しにくい操作は、同じ場所でもう一度押してもらう */
function ConfirmButton({
  label,
  confirm,
  onConfirm,
}: {
  label: string;
  confirm: string;
  onConfirm: () => void;
}) {
  const [armed, setArmed] = useState(false);
  return (
    <Button
      color="error"
      variant={armed ? 'contained' : 'outlined'}
      onBlur={() => setArmed(false)}
      onClick={() => (armed ? onConfirm() : setArmed(true))}
    >
      {armed ? confirm : label}
    </Button>
  );
}

function FamilyWords() {
  const { words } = useStore();
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const ready = label.trim() !== '' && value.trim().length >= 2;

  const add = (e: FormEvent): void => {
    e.preventDefault();
    if (!ready) return;
    void saveWord({ id: crypto.randomUUID(), label: label.trim(), value: value.trim() });
    setLabel('');
    setValue('');
  };

  return (
    <Box component="section">
      <Typography variant="h2">家族の登録ワード</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2, maxWidth: '70ch' }}>
        名字、名前、学校名、最寄り駅など、外に出したくない言葉です。見つけると必ず止めます。登録後は種類だけを表示します。
        試作では平文でこのブラウザに保存されるので、架空の言葉で試してください。
      </Typography>
      <Stack
        component="form"
        onSubmit={add}
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{ mb: 2 }}
      >
        <TextField
          size="small"
          label="種類（例: 学校の名前）"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <TextField
          size="small"
          label="言葉（2文字以上）"
          value={value}
          autoComplete="off"
          onChange={(e) => setValue(e.target.value)}
        />
        <Button type="submit" variant="outlined" disabled={!ready}>
          登録する
        </Button>
      </Stack>
      <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
        {words.map((word) => (
          <Chip key={word.id} label={word.label} onDelete={() => void deleteWord(word.id)} />
        ))}
      </Stack>
    </Box>
  );
}
