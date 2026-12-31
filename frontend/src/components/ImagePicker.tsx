import { Alert, Box, Stack, Typography } from '@mui/material';
import { useRef, useState } from 'react';
import { sanitizeImage, UnusableFileError } from '../lib/image';
import type { WorkImage } from '../lib/types';
import { INK } from '../theme';
import { SubButton } from './BigButton';
import { StampDialog } from './StampDialog';

interface Props {
  images: WorkImage[];
  onChange: (images: WorkImage[]) => void;
  max: number;
  /** PDF も受け付けるか（スライド用） */
  allowPdf: boolean;
  /** スマートフォン・タブレットでカメラを開くか */
  camera: boolean;
  chooseLabel: string;
  /** 1 枚を何と呼ぶか */
  unit: string;
}

const newId = (): string => crypto.randomUUID();

export function ImagePicker({ images, onChange, max, allowPdf, camera, chooseLabel, unit }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [stamping, setStamping] = useState<WorkImage | null>(null);
  const room = max - images.length;

  const load = async (file: File): Promise<WorkImage[]> => {
    if (allowPdf && file.type === 'application/pdf') {
      const { pdfToPages } = await import('../lib/pdf');
      return (await pdfToPages(file, max)).map((page) => ({ id: newId(), ...page }));
    }
    return [{ id: newId(), dataUrl: await sanitizeImage(file), pageText: '' }];
  };

  const add = async (files: File[]): Promise<void> => {
    setBusy(true);
    setNotice('');
    const added: WorkImage[] = [];
    let failed = false;
    for (const file of files) {
      try {
        added.push(...(await load(file)));
      } catch (error) {
        if (!(error instanceof UnusableFileError)) throw error;
        failed = true;
      }
    }
    if (failed) setNotice('つかえない ものが あったよ。べつの ものを えらんでね。');
    else if (added.length > room) setNotice(`のせられるのは ${max}まいまで だよ。`);
    onChange([...images, ...added.slice(0, room)]);
    setBusy(false);
  };

  const move = (index: number, by: number): void => {
    const next = [...images];
    const [item] = next.splice(index, 1);
    if (item) next.splice(index + by, 0, item);
    onChange(next);
  };

  return (
    <Stack spacing={3}>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        data-testid="file-input"
        accept={`image/jpeg,image/png,image/webp,image/gif${allowPdf ? ',application/pdf' : ''}`}
        {...(camera && { capture: 'environment' as const })}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          void add(files);
        }}
      />
      {room > 0 && (
        <SubButton
          disabled={busy}
          onClick={() => input.current?.click()}
          sx={{ minHeight: 120, borderStyle: 'dashed', borderWidth: 3, fontSize: '1.4rem' }}
        >
          {busy ? 'じゅんびして いるよ…' : chooseLabel}
        </SubButton>
      )}
      <Box aria-live="polite">{notice && <Alert severity="info">{notice}</Alert>}</Box>
      <Box
        component="ul"
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
          gap: 2,
          p: 0,
          m: 0,
          listStyle: 'none',
        }}
      >
        {images.map((image, i) => (
          <Box
            component="li"
            key={image.id}
            sx={{ bgcolor: '#fff', border: `2px solid ${INK}`, borderRadius: 3, p: 1.5 }}
          >
            <Typography sx={{ fontWeight: 700 }}>
              {i + 1}
              {unit}
            </Typography>
            <Box
              component="img"
              src={image.dataUrl}
              alt={`${i + 1}${unit}`}
              sx={{ width: '100%', height: 180, objectFit: 'contain', bgcolor: '#EEF3F7' }}
            />
            <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap', mt: 1 }}>
              <SubButton onClick={() => setStamping(image)}>🙂 かくす</SubButton>
              <SubButton onClick={() => onChange(images.filter((x) => x.id !== image.id))}>
                はずす
              </SubButton>
              {i > 0 && (
                <SubButton onClick={() => move(i, -1)} aria-label={`${i + 1}${unit}を まえへ`}>
                  ◀ まえへ
                </SubButton>
              )}
            </Stack>
          </Box>
        ))}
      </Box>
      {stamping && (
        <StampDialog
          dataUrl={stamping.dataUrl}
          onClose={() => setStamping(null)}
          onDone={(dataUrl) => {
            onChange(
              images.map((x) => (x.id === stamping.id ? { ...x, id: newId(), dataUrl } : x)),
            );
            setStamping(null);
          }}
        />
      )}
    </Stack>
  );
}
