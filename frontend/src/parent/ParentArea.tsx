import {
  AppBar,
  Box,
  Button,
  Container,
  Stack,
  ThemeProvider,
  Toolbar,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { INK, parentTheme } from '../theme';

/**
 * 親の画面の入口。この画面群から出ると、ログインした状態も消える。
 * 本番では Cognito（パスキー）に置き換える。ここは見本で、何も確認していない。
 */
export function ParentArea() {
  const [unlocked, setUnlocked] = useState(false);
  return (
    <ThemeProvider theme={parentTheme}>
      <Box
        sx={{
          minHeight: '100vh',
          bgcolor: 'background.default',
          color: INK,
          fontFamily: parentTheme.typography.fontFamily,
        }}
      >
        <AppBar position="static" elevation={0} sx={{ bgcolor: INK }}>
          <Toolbar sx={{ justifyContent: 'space-between', gap: 2 }}>
            <Typography sx={{ fontWeight: 700 }}>かんたん しゅっぱん｜保護者</Typography>
            <Button component={Link} to="/" color="inherit">
              子どもの画面へ
            </Button>
          </Toolbar>
        </AppBar>
        <Container maxWidth="lg" sx={{ py: 3 }}>
          {unlocked ? (
            <Outlet />
          ) : (
            <Stack spacing={2} sx={{ maxWidth: 480, mx: 'auto', mt: 6, alignItems: 'flex-start' }}>
              <Typography variant="h1">保護者の確認</Typography>
              <Typography>
                公開できるのは保護者だけです。本番では、ご自身のスマートフォンからパスキーでログインします。
              </Typography>
              <Button variant="contained" size="large" onClick={() => setUnlocked(true)}>
                パスキーでログイン（試作では押すだけ）
              </Button>
            </Stack>
          )}
        </Container>
      </Box>
    </ThemeProvider>
  );
}
