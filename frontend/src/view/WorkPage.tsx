import { Box, type SxProps, Typography } from '@mui/material';
import type { Content, Theme } from '../lib/types';

/** プロトタイプの作者名。本番では親が決めたニックネームを使う */
export const NICKNAME = 'きつね きしゃ';

export const SERIF = '"BIZ UDPMincho","Yu Mincho","Hiragino Mincho ProN",serif';

const LOOK: Record<Theme, { page: SxProps; title: SxProps; band: string | null }> = {
  newspaper: {
    page: { bgcolor: '#FBFBF8', color: '#1C1C1C', fontFamily: SERIF, border: '1px solid #1C1C1C' },
    title: { borderBlock: '4px double #1C1C1C', py: 2, textAlign: 'center' },
    band: 'こども しんぶん',
  },
  notebook: {
    page: {
      color: '#20324A',
      bgcolor: '#fff',
      backgroundImage: 'linear-gradient(#BFDCEB 1px, transparent 1px)',
      backgroundSize: '100% 2.4em',
      borderLeft: '6px solid #E9899A',
    },
    title: {},
    band: null,
  },
  blackboard: {
    page: { bgcolor: '#1F4D3E', color: '#F7F7EE', border: '14px solid #9B6B3D' },
    title: { borderBottom: '3px dashed #F4DE8B', color: '#F4DE8B', pb: 1.5 },
    band: null,
  },
};

/** 見る人に見える形。承認画面のプレビューと公開ページで同じものを使う */
export function WorkPage({ content }: { content: Content }) {
  const look = LOOK[content.theme];
  const [lead, ...rest] = content.images;
  return (
    <Box
      component="article"
      sx={[
        {
          p: { xs: 2.5, sm: 5 },
          fontSize: '1.15rem',
          lineHeight: '2.4em',
          overflowWrap: 'anywhere',
        },
        ...(Array.isArray(look.page) ? look.page : [look.page]),
      ]}
    >
      {look.band && (
        <Typography
          sx={{ fontFamily: 'inherit', letterSpacing: '.3em', textAlign: 'center', mb: 1 }}
        >
          {look.band}
        </Typography>
      )}
      <Typography
        component="h1"
        sx={[
          {
            fontFamily: 'inherit',
            fontSize: 'clamp(1.6rem, 5vw, 2.6rem)',
            fontWeight: 700,
            lineHeight: 1.4,
          },
          ...(Array.isArray(look.title) ? look.title : [look.title]),
        ]}
      >
        {content.title || '（だいめい なし）'}
      </Typography>
      <Typography sx={{ fontFamily: 'inherit', lineHeight: '2.4em' }}>
        かいた人：🦊 {NICKNAME}
      </Typography>
      {lead && <Picture dataUrl={lead.dataUrl} alt={`${content.title}（1まいめ）`} />}
      {content.body
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line, i) => (
          <Typography
            key={i}
            sx={{
              fontFamily: 'inherit',
              fontSize: 'inherit',
              lineHeight: '2.4em',
              textIndent: '1em',
            }}
          >
            {line}
          </Typography>
        ))}
      {rest.map((image, i) => (
        <Picture
          key={image.id}
          dataUrl={image.dataUrl}
          alt={`${content.title}（${i + 2}まいめ）`}
        />
      ))}
      {content.sources.trim() !== '' && (
        <Box sx={{ mt: 3, borderTop: '1px solid currentColor' }}>
          <Typography
            component="h2"
            sx={{ fontFamily: 'inherit', fontWeight: 700, lineHeight: '2.4em' }}
          >
            しらべた もの
          </Typography>
          <Typography sx={{ fontFamily: 'inherit', whiteSpace: 'pre-wrap', lineHeight: '2.4em' }}>
            {content.sources}
          </Typography>
        </Box>
      )}
    </Box>
  );
}

function Picture({ dataUrl, alt }: { dataUrl: string; alt: string }) {
  return (
    <Box
      component="img"
      src={dataUrl}
      alt={alt}
      sx={{
        display: 'block',
        maxWidth: '100%',
        maxHeight: '80vh',
        mx: 'auto',
        my: 3,
        breakInside: 'avoid',
      }}
    />
  );
}
