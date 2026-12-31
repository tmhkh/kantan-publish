import type { Audience, WorkKind } from './types';

export interface Destination {
  id: string;
  icon: string;
  name: string;
  /** 段階 1 は最初に作るもの。design.md「媒体」と合わせる */
  stage: 1 | 2 | 3;
  description: string;
  /** 「みんな」に公開した作品だけに使えるか */
  publicOnly: boolean;
  kinds: WorkKind[];
}

const ALL: WorkKind[] = ['article', 'slides', 'paper'];

export const DESTINATIONS: Destination[] = [
  {
    id: 'page',
    icon: '🏠',
    name: 'Webページ',
    stage: 1,
    publicOnly: false,
    kinds: ALL,
    description: '選んだ公開範囲で公開します。',
  },
  {
    id: 'print',
    icon: '🖨️',
    name: '印刷・PDF（かべ新聞）',
    stage: 1,
    publicOnly: false,
    kinds: ALL,
    description: 'ネットに出さずに、家や教室に貼れます。',
  },
  {
    id: 'tv',
    icon: '📺',
    name: 'テレビで発表会（スライド）',
    stage: 1,
    publicOnly: false,
    kinds: ALL,
    description: '全画面で 1 枚ずつめくります。家の中で見せるだけなら、承認の前でも使えます。',
  },
  {
    id: 'slides',
    icon: '🖼️',
    name: 'スライドの印刷・PDF',
    stage: 1,
    publicOnly: false,
    kinds: ALL,
    description:
      '1 枚を 1 ページにします。印刷画面で「PDF に保存」を選ぶと、学校に持って行けます。',
  },
  {
    id: 'line',
    icon: '💬',
    name: 'LINE',
    stage: 1,
    publicOnly: false,
    kinds: ALL,
    description: 'リンクを入れた送信画面を開きます。祖父母に届けるときに。',
  },
  {
    id: 'youtube',
    icon: '▶️',
    name: 'YouTube（限定公開）',
    stage: 2,
    publicOnly: false,
    kinds: ALL,
    description: 'スライドを動画にします。声は合成音声、チャンネルは親のもの。',
  },
  {
    id: 'sns',
    icon: '📱',
    name: 'X・Threads・Facebook・Bluesky',
    stage: 2,
    publicOnly: true,
    kinds: ALL,
    description: '親のアカウントの投稿画面を開きます。載せるのはリンクだけ。',
  },
  {
    id: 'blog',
    icon: '📝',
    name: 'ブログ（Blogger・はてなブログ）',
    stage: 2,
    publicOnly: true,
    kinds: ['article'],
    description: '親のブログに記事として送ります。',
  },
  {
    id: 'book',
    icon: '📚',
    name: 'じぶんの本（EPUB）',
    stage: 3,
    publicOnly: false,
    kinds: ['article'],
    description: '1 年分の記事を 1 冊にまとめます。',
  },
  {
    id: 'podcast',
    icon: '🎧',
    name: '音声番組',
    stage: 3,
    publicOnly: true,
    kinds: ['article'],
    description: '合成音声で読み上げて配信します。子どもの声は使いません。',
  },
  {
    id: 'contest',
    icon: '🏅',
    name: 'コンクール応募用の印刷',
    stage: 3,
    publicOnly: false,
    kinds: ['article', 'paper'],
    description: '募集要項の大きさとページ数に合わせます。',
  },
];

/** 使えない理由。使えるなら null */
export function unavailableReason(
  d: Destination,
  kind: WorkKind,
  audience: Audience,
): string | null {
  if (!d.kinds.includes(kind)) return 'この種類の作品には向いていません';
  if (d.publicOnly && audience !== 'public') return '公開範囲が「みんな」の作品だけで使えます';
  if (d.stage > 1) return 'これから作る予定です';
  return null;
}
