import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { BigButton, SubButton } from '../components/BigButton';
import { ImagePicker } from '../components/ImagePicker';
import { KidsTextField } from '../components/KidsTextField';
import { saveWork, useStore, useWork } from '../lib/store';
import type { Content, Theme, Work, WorkKind } from '../lib/types';
import { editWork, isEditable, isEmpty } from '../lib/workflow';
import { INK, SUN } from '../theme';
import { WorkPage } from '../view/WorkPage';
import { ChildShell } from './ChildShell';
import { slidesPath, type Step, STEPS } from './steps';

const PHOTOS: Record<
  WorkKind,
  {
    title: string;
    hint: string;
    max: number;
    pdf: boolean;
    camera: boolean;
    choose: string;
    unit: string;
  }
> = {
  article: {
    title: 'しゃしんを のせる？',
    hint: 'なくても だいじょうぶ。ほかの人の かおは うつさないでね。',
    max: 5,
    pdf: false,
    camera: false,
    choose: '📷 しゃしんを えらぶ',
    unit: 'まいめ',
  },
  slides: {
    title: 'スライドを えらぼう',
    hint: 'PDFか、しゃしんの かたちの スライドを えらんでね。',
    max: 30,
    pdf: true,
    camera: false,
    choose: '🖼️ スライドを えらぶ',
    unit: 'まいめ',
  },
  paper: {
    title: 'かみの さくひんを とろう',
    hint: 'あかるい ところで、まうえから とると きれいだよ。',
    max: 10,
    pdf: false,
    camera: true,
    choose: '📷 とる・えらぶ',
    unit: 'まいめ',
  },
};

const LOOKS: { theme: Theme; name: string; bg: string; fg: string }[] = [
  { theme: 'newspaper', name: 'しんぶん', bg: '#FBFBF8', fg: '#1C1C1C' },
  { theme: 'notebook', name: 'ノート', bg: '#EAF6FC', fg: '#20324A' },
  { theme: 'blackboard', name: 'こくばん', bg: '#1F4D3E', fg: '#F7F7EE' },
];

/** その画面が終わっていて、次へ進めるか */
const isDone = (work: Work, step: Step): boolean => {
  if (step === 'title') return work.title.trim() !== '';
  if (step === 'body') return work.body.trim() !== '';
  if (step === 'photos') return work.kind === 'article' || work.images.length > 0;
  return true;
};

export function Make() {
  const { id, step: stepParam } = useParams();
  const { loaded } = useStore();
  const work = useWork(id);
  const navigate = useNavigate();
  if (!loaded) return null;
  if (!work || !isEditable(work)) return <Navigate to="/" replace />;

  const steps = STEPS[work.kind];
  const index = steps.findIndex((s) => s === stepParam);
  const step = steps[index];
  if (!step) return <Navigate to={`/make/${work.id}/${steps[0]}`} replace />;

  const edit = (patch: Partial<Content>): void => saveWork(editWork(work, 'child', patch));
  const next = steps[index + 1];
  const photos = PHOTOS[work.kind];
  const { title, hint } = {
    title: { title: 'だいめいを つけよう', hint: 'なにの おはなしか、わかる なまえに しよう。' },
    body: { title: 'おはなしを かこう', hint: 'しらべたこと、おもったことを かいてね。' },
    photos: { title: photos.title, hint: photos.hint },
    sources: {
      title: 'なにで しらべた？',
      hint: '本や ページの なまえを かこう。わすれたら そのままで いいよ。',
    },
    look: { title: 'どの かたちに する？', hint: 'すきな ものを おしてね。' },
  }[step];

  return (
    <ChildShell
      title={title}
      hint={hint}
      backTo={index === 0 ? '/' : `/make/${work.id}/${steps[index - 1]}`}
    >
      {step === 'title' && (
        <KidsTextField
          key="title"
          label="だいめい"
          value={work.title}
          maxLength={40}
          placeholder="れい：カブトムシの ひみつ"
          onChange={(value) => edit({ title: value })}
        />
      )}
      {step === 'body' && (
        <KidsTextField
          key="body"
          label="おはなし"
          multiline
          value={work.body}
          maxLength={4000}
          onChange={(value) => edit({ body: value })}
        />
      )}
      {step === 'photos' && (
        <ImagePicker
          images={work.images}
          onChange={(images) => edit({ images })}
          max={photos.max}
          allowPdf={photos.pdf}
          camera={photos.camera}
          chooseLabel={photos.choose}
          unit={photos.unit}
        />
      )}
      {step === 'sources' && (
        <KidsTextField
          key="sources"
          label="しらべた もの"
          multiline
          value={work.sources}
          maxLength={500}
          placeholder="れい：こんちゅうの ずかん"
          onChange={(value) => edit({ sources: value })}
        />
      )}
      {step === 'look' && (
        <Stack spacing={3}>
          <Box
            role="group"
            aria-label="かたち"
            sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(3, 1fr)' }}
          >
            {LOOKS.map((look) => {
              const selected = work.theme === look.theme;
              return (
                <ButtonBase
                  key={look.theme}
                  aria-pressed={selected}
                  onClick={() => edit({ theme: look.theme })}
                  sx={{
                    minHeight: 96,
                    borderRadius: 4,
                    bgcolor: look.bg,
                    color: look.fg,
                    border: `3px solid ${INK}`,
                    boxShadow: selected ? `0 0 0 6px ${SUN}, 0 0 0 9px ${INK}` : 'none',
                    fontSize: '1.3rem',
                    fontWeight: 700,
                    fontFamily: 'inherit',
                  }}
                >
                  {selected ? '✔ ' : ''}
                  {look.name}
                </ButtonBase>
              );
            })}
          </Box>
          <Box
            sx={{ maxHeight: 420, overflow: 'auto', borderRadius: 2 }}
            tabIndex={0}
            aria-label="できあがりの みほん"
          >
            <WorkPage content={work} />
          </Box>
          {!isEmpty(work) && (
            <SubButton to={slidesPath(work)} sx={{ alignSelf: 'flex-start' }}>
              📺 スライドで みる
            </SubButton>
          )}
        </Stack>
      )}
      <Stack
        direction="row"
        sx={{ mt: 4, justifyContent: 'space-between', alignItems: 'center', gap: 2 }}
      >
        <Typography
          aria-label={`${steps.length}この うち ${index + 1}こめ`}
          sx={{ letterSpacing: '.2em' }}
        >
          {steps.map((_, i) => (i <= index ? '●' : '○')).join('')}
        </Typography>
        <BigButton
          disabled={!isDone(work, step)}
          onClick={() => void navigate(next ? `/make/${work.id}/${next}` : `/check/${work.id}`)}
        >
          {next ? 'つぎへ ▶' : '🔍 しらべてもらう'}
        </BigButton>
      </Stack>
    </ChildShell>
  );
}
