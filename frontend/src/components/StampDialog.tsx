import { Box, Dialog, Stack, Typography } from '@mui/material';
import { type MouseEvent, useState } from 'react';
import { burnStamps, type Stamp } from '../lib/image';
import { INK, SKY, SUN } from '../theme';
import { BigButton, SubButton } from './BigButton';

const SIZES = [
  { label: 'ちいさい', radius: 0.04 },
  { label: 'ふつう', radius: 0.08 },
  { label: 'おおきい', radius: 0.15 },
];

interface Props {
  dataUrl: string;
  onClose: () => void;
  onDone: (dataUrl: string) => void;
}

/** 顔や名札をスタンプで隠す。「できた」で画像に焼き付け、元の写真は残さない */
export function StampDialog({ dataUrl, onClose, onDone }: Props) {
  const [stamps, setStamps] = useState<Stamp[]>([]);
  const [radius, setRadius] = useState(0.08);

  const put = (e: MouseEvent<HTMLElement>): void => {
    const box = e.currentTarget.getBoundingClientRect();
    setStamps([
      ...stamps,
      { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height, radius },
    ]);
  };

  return (
    <Dialog open fullScreen onClose={onClose} aria-labelledby="stamp-title">
      <Stack
        spacing={2}
        sx={{ p: { xs: 2, sm: 3 }, alignItems: 'center', bgcolor: SKY, minHeight: '100%' }}
      >
        <Typography id="stamp-title" variant="h1" component="h2">
          かくしたい ところを おしてね
        </Typography>
        <Typography>かおや なふだを、スタンプで かくせるよ。</Typography>
        <Stack direction="row" spacing={1} role="group" aria-label="スタンプの おおきさ">
          {SIZES.map((size) => (
            <SubButton
              key={size.label}
              aria-pressed={radius === size.radius}
              onClick={() => setRadius(size.radius)}
              sx={radius === size.radius ? { bgcolor: '#FFF3C4', borderWidth: 4 } : undefined}
            >
              {size.label}
            </SubButton>
          ))}
        </Stack>
        <Box
          onClick={put}
          data-testid="stamp-area"
          sx={{ position: 'relative', cursor: 'crosshair', lineHeight: 0 }}
        >
          <Box
            component="img"
            src={dataUrl}
            alt="スタンプを おす しゃしん"
            sx={{ display: 'block', maxWidth: '100%', maxHeight: '58vh' }}
          />
          {stamps.map((s, i) => (
            <Box
              key={i}
              component="svg"
              viewBox="0 0 100 100"
              aria-hidden
              sx={{
                position: 'absolute',
                left: `${s.x * 100}%`,
                top: `${s.y * 100}%`,
                width: `${s.radius * 200}%`,
                transform: 'translate(-50%, -50%)',
                pointerEvents: 'none',
              }}
            >
              <circle cx="50" cy="50" r="50" fill={SUN} />
              <circle cx="32" cy="40" r="5" fill={INK} />
              <circle cx="68" cy="40" r="5" fill={INK} />
              <path
                d="M28 64 Q50 86 72 64"
                fill="none"
                stroke={INK}
                strokeWidth="5"
                strokeLinecap="round"
              />
            </Box>
          ))}
        </Box>
        <Stack
          direction="row"
          spacing={2}
          useFlexGap
          sx={{ flexWrap: 'wrap', justifyContent: 'center' }}
        >
          <SubButton onClick={onClose}>やめる</SubButton>
          <SubButton disabled={stamps.length === 0} onClick={() => setStamps(stamps.slice(0, -1))}>
            ひとつ もどす
          </SubButton>
          <BigButton
            disabled={stamps.length === 0}
            onClick={() => void burnStamps(dataUrl, stamps).then(onDone)}
          >
            できた
          </BigButton>
        </Stack>
      </Stack>
    </Dialog>
  );
}
