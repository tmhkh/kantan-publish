import { Box, Container, Stack, ThemeProvider, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { SubButton } from '../components/BigButton';
import { SpeakButton } from '../components/SpeakButton';
import { INK, kidsTheme, SKY } from '../theme';

interface Props {
  title: string;
  /** 見出しの下に出す短い説明 */
  hint?: string;
  /** もどる先。省略するとボタンを出さない */
  backTo?: string;
  children: ReactNode;
}

export function ChildShell({ title, hint, backTo, children }: Props) {
  const navigate = useNavigate();
  return (
    <ThemeProvider theme={kidsTheme}>
      <Box
        sx={{
          minHeight: '100vh',
          bgcolor: SKY,
          color: INK,
          fontFamily: kidsTheme.typography.fontFamily,
        }}
      >
        <Container maxWidth="md" sx={{ py: { xs: 2, sm: 3 } }}>
          <Stack
            direction="row"
            sx={{ justifyContent: 'space-between', alignItems: 'center', minHeight: 60, gap: 1 }}
          >
            {backTo ? (
              <SubButton onClick={() => void navigate(backTo)}>◀ もどる</SubButton>
            ) : (
              <Typography sx={{ fontWeight: 700 }}>📰 かんたん しゅっぱん</Typography>
            )}
            <SpeakButton text={[title, hint].filter(Boolean).join('。')} />
          </Stack>
          <Typography variant="h1" sx={{ mt: 3 }}>
            {title}
          </Typography>
          {hint && <Typography sx={{ mt: 1 }}>{hint}</Typography>}
          <Box component="main" sx={{ mt: 3, pb: 6 }}>
            {children}
          </Box>
        </Container>
      </Box>
    </ThemeProvider>
  );
}
