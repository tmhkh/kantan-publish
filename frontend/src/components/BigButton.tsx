import { Button, type ButtonProps } from '@mui/material';
import { Link } from 'react-router-dom';
import { INK, SUN } from '../theme';

/** その画面で「次に押すボタン」。1 画面に 1 つだけ置く */
export function BigButton({ sx, ...props }: ButtonProps) {
  return (
    <Button
      variant="contained"
      {...props}
      sx={[
        {
          minHeight: 76,
          px: 5,
          fontSize: '1.45rem',
          bgcolor: SUN,
          color: INK,
          border: `3px solid ${INK}`,
          boxShadow: `0 6px 0 ${INK}`,
          '&:hover': { bgcolor: '#FFDC66', boxShadow: `0 6px 0 ${INK}` },
          '&:active': { transform: 'translateY(4px)', boxShadow: `0 2px 0 ${INK}` },
          '&.Mui-disabled': {
            bgcolor: '#E3E9EE',
            color: '#66788A',
            borderColor: '#9AAAB8',
            boxShadow: 'none',
          },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  );
}

/** ほかの選択肢。白地で、BigButton より目立たせない */
export function SubButton({ sx, to, ...props }: ButtonProps & { to?: string }) {
  return (
    <Button
      variant="outlined"
      {...(to !== undefined && { component: Link, to })}
      {...props}
      sx={[
        {
          bgcolor: '#fff',
          color: INK,
          borderColor: INK,
          borderWidth: 2,
          '&:hover': { bgcolor: '#F2F8FC' },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  );
}
