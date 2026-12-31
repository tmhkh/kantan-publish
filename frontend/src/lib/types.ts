/** 作品の作り方。きじ・スライド・かみの作品の 3 種類 */
export type WorkKind = 'article' | 'slides' | 'paper';

export type WorkStatus = 'draft' | 'checked' | 'requested' | 'published' | 'unpublished';

export type Audience = 'family' | 'public';

export type Theme = 'newspaper' | 'notebook' | 'blackboard';

export interface WorkImage {
  id: string;
  /** 無害化（描き直し）を済ませた JPEG の data URL。元の画像は持たない */
  dataUrl: string;
  /** PDF から取り出したページ内の文字。画像では空 */
  pageText: string;
}

export type TextField = 'title' | 'body' | 'sources';
export type FindingField = TextField | 'page';

/** stop: 直すか、親が個別に判断するまで公開できない / ask: 親が 1 件ずつ確認する */
export type Severity = 'stop' | 'ask';

export type FindingKind =
  | 'family'
  | 'secret'
  | 'phone'
  | 'email'
  | 'address'
  | 'school'
  | 'class'
  | 'name'
  | 'account'
  | 'number'
  | 'url'
  | 'friend'
  | 'birthday'
  | 'away'
  | 'placeNow'
  | 'routine'
  | 'live'
  | 'unkind';

export interface Finding {
  id: string;
  kind: FindingKind;
  severity: Severity;
  field: FindingField;
  /** field が page のときの、何枚目か（0 始まり） */
  page: number | null;
  start: number;
  end: number;
  text: string;
}

export interface CheckResult {
  /** 調べた内容のハッシュ。今の内容と違えば、この結果は使えない */
  hash: string;
  /** 調べたときの登録ワードの組。後から登録ワードが変わったら、調べ直しになる */
  wordsKey: string;
  findings: Finding[];
  /** 子どもが「だいじょうぶ と おもう」「おうちの人に きく」とした指摘 */
  childPassed: string[];
}

export interface Content {
  title: string;
  body: string;
  sources: string;
  images: WorkImage[];
  theme: Theme;
}

export interface Work extends Content {
  id: string;
  kind: WorkKind;
  status: WorkStatus;
  hidden: boolean;
  check: CheckResult | null;
  /** 親から返ってきたときのひとこと */
  message: { stamp: string; text: string } | null;
  /** 子どもからの「けしてほしい」 */
  wantsRemoval: boolean;
  published: { snapshot: Content; hash: string; audience: Audience; at: string } | null;
  updatedAt: string;
}

export interface FamilyWord {
  id: string;
  label: string;
  /** プロトタイプだけの扱い。本番では平文を保存せず HMAC にする */
  value: string;
}
