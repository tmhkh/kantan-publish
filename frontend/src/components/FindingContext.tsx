import { Box } from '@mui/material';
import type { Content, Finding } from '../lib/types';

const AROUND = 14;

/** 指摘された部分を、前後の文と一緒に見せる */
export function FindingContext({
  content,
  finding,
  color,
}: {
  content: Content;
  finding: Finding;
  color: string;
}) {
  const text =
    finding.field === 'page'
      ? (content.images[finding.page ?? 0]?.pageText ?? '')
      : content[finding.field];
  const from = Math.max(0, finding.start - AROUND);
  const to = Math.min(text.length, finding.end + AROUND);
  return (
    <Box component="span" sx={{ overflowWrap: 'anywhere' }}>
      {from > 0 && '…'}
      {text.slice(from, finding.start)}
      <Box
        component="mark"
        sx={{
          bgcolor: '#FFF0A8',
          color: 'inherit',
          fontWeight: 700,
          borderBottom: `4px solid ${color}`,
          px: 0.5,
        }}
      >
        {text.slice(finding.start, finding.end)}
      </Box>
      {text.slice(finding.end, to)}
      {to < text.length && '…'}
    </Box>
  );
}
