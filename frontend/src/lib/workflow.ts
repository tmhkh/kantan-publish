import { checkContent } from './privacyCheck';
import { AUTO_LAYOUT, keepLayout, keepPhotos, slideOrder } from './slides';
import type { Audience, CheckResult, Content, FamilyWord, Finding, Work, WorkKind } from './types';

/**
 * 作品の状態と、子ども・親の権限（design.md「作品の状態」）。
 * 本番ではサーバー側に置く。画面からはこの関数だけを通して状態を変える。
 */

export type Role = 'child' | 'parent';

export type WorkflowErrorCode =
  | 'forbidden'
  | 'not_checked'
  | 'changed_after_check'
  | 'unresolved_findings'
  | 'unconfirmed_images'
  | 'family_word_in_public'
  | 'wrong_status'
  | 'empty';

export class WorkflowError extends Error {
  constructor(readonly code: WorkflowErrorCode) {
    super(code);
    this.name = 'WorkflowError';
  }
}

const now = (): string => new Date().toISOString();

export function createWork(kind: WorkKind): Work {
  return {
    id: crypto.randomUUID(),
    kind,
    status: 'draft',
    hidden: false,
    title: '',
    body: '',
    sources: '',
    images: [],
    theme: kind === 'article' ? 'newspaper' : 'notebook',
    slides: AUTO_LAYOUT,
    check: null,
    message: null,
    wantsRemoval: false,
    published: null,
    updatedAt: now(),
  };
}

export function contentOf(work: Content): Content {
  const { title, body, sources, images, theme, slides } = work;
  return { title, body, sources, images, theme, slides };
}

export async function hashContent(content: Content): Promise<string> {
  const { title, body, sources, images, theme } = content;
  const source = JSON.stringify([
    title,
    body,
    sources,
    theme,
    images.map((i) => [i.dataUrl, i.pageText]),
    // スライドの並びも見せる形の一部なので、承認した後に変わったら分かるようにする
    slideOrder(content),
  ]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const isEmpty = (work: Work): boolean =>
  work.title.trim() === '' ||
  (work.kind === 'article' ? work.body.trim() === '' : work.images.length === 0);

/** 子どもが中身を直せる状態か */
export const isEditable = (work: Work): boolean =>
  work.status !== 'requested' && work.status !== 'published';

/** 中身を変える。変えたら必ず査読前に戻る */
export function editWork(work: Work, role: Role, patch: Partial<Content>): Work {
  if (role === 'child' && !isEditable(work)) throw new WorkflowError('wrong_status');
  const { body = work.body, images = work.images } = patch;
  return {
    ...work,
    slides: keepPhotos(keepLayout(work.slides, work.body, body), work.images, images),
    ...patch,
    // 親が承認画面で直したときは、お願いされた状態のまま査読だけをやり直す
    status: role === 'parent' && work.status === 'requested' ? 'requested' : 'draft',
    check: null,
    updatedAt: now(),
  };
}

const wordsKeyOf = (words: FamilyWord[]): string =>
  words
    .map((w) => w.id)
    .sort()
    .join(',');

/** 結果が無いか、登録ワードが変わった後なら true */
export const needsRecheck = (work: Work, words: FamilyWord[]): boolean =>
  !work.check || work.check.wordsKey !== wordsKeyOf(words);

export async function attachCheck(
  work: Work,
  findings: Finding[],
  checked: Content,
  words: FamilyWord[],
): Promise<Work> {
  const hash = await hashContent(checked);
  if (hash !== (await hashContent(work))) throw new WorkflowError('changed_after_check');
  return {
    ...work,
    status: work.status === 'requested' ? 'requested' : 'checked',
    check: { hash, wordsKey: wordsKeyOf(words), findings, childPassed: [] },
  };
}

export function passFinding(work: Work, findingId: string): Work {
  if (!work.check) throw new WorkflowError('not_checked');
  const childPassed = [...new Set([...work.check.childPassed, findingId])];
  return { ...work, check: { ...work.check, childPassed } };
}

async function requireFreshCheck(work: Work): Promise<CheckResult> {
  if (!work.check) throw new WorkflowError('not_checked');
  if (work.check.hash !== (await hashContent(work))) throw new WorkflowError('changed_after_check');
  return work.check;
}

/** 子どもが親にお願いする。指摘は直すか「おうちの人に きく」を済ませておく */
export async function requestApproval(work: Work): Promise<Work> {
  if (isEmpty(work)) throw new WorkflowError('empty');
  if (work.status !== 'checked') throw new WorkflowError('not_checked');
  const check = await requireFreshCheck(work);
  if (check.findings.some((f) => !check.childPassed.includes(f.id))) {
    throw new WorkflowError('unresolved_findings');
  }
  return { ...work, status: 'requested', message: null, updatedAt: now() };
}

/** 子どもが、お願いを取り消して直しに戻る */
export function withdrawRequest(work: Work): Work {
  if (work.status !== 'requested') throw new WorkflowError('wrong_status');
  return { ...work, status: 'draft', check: null, updatedAt: now() };
}

export interface Approval {
  audience: Audience;
  /** 親が「問題なし」とした指摘 */
  acceptedFindings: string[];
  /** 親が目で確かめた画像 */
  confirmedImages: string[];
}

/** 承認できない理由。空なら承認できる。画面のボタンの状態にも使う */
export function approvalBlockers(
  work: Work,
  approval: Approval,
  words: FamilyWord[],
): WorkflowErrorCode[] {
  if (work.status !== 'requested') return ['wrong_status'];
  if (!work.check || needsRecheck(work, words)) return ['not_checked'];
  const blockers: WorkflowErrorCode[] = [];
  const { findings } = work.check;
  if (findings.some((f) => !approval.acceptedFindings.includes(f.id)))
    blockers.push('unresolved_findings');
  if (work.images.some((i) => !approval.confirmedImages.includes(i.id)))
    blockers.push('unconfirmed_images');
  if (approval.audience === 'public' && findings.some((f) => f.kind === 'family')) {
    blockers.push('family_word_in_public');
  }
  return blockers;
}

export async function approve(
  work: Work,
  role: Role,
  approval: Approval,
  words: FamilyWord[],
): Promise<Work> {
  if (role !== 'parent') throw new WorkflowError('forbidden');
  const [blocker] = approvalBlockers(work, approval, words);
  if (blocker) throw new WorkflowError(blocker);
  const check = await requireFreshCheck(work);
  return {
    ...work,
    status: 'published',
    wantsRemoval: false,
    published: {
      snapshot: structuredClone(contentOf(work)),
      hash: check.hash,
      audience: approval.audience,
      at: now(),
    },
    updatedAt: now(),
  };
}

export function returnToChild(
  work: Work,
  role: Role,
  message: { stamp: string; text: string },
): Work {
  if (role !== 'parent') throw new WorkflowError('forbidden');
  if (work.status !== 'requested') throw new WorkflowError('wrong_status');
  return { ...work, status: 'draft', check: null, message, updatedAt: now() };
}

export function unpublish(work: Work, role: Role): Work {
  if (role !== 'parent') throw new WorkflowError('forbidden');
  if (work.status !== 'published') throw new WorkflowError('wrong_status');
  return { ...work, status: 'unpublished', published: null, wantsRemoval: false, updatedAt: now() };
}

/** 調べて結果を付ける。直す前に「きく」を選んでいた指摘は、同じものが残っていれば引き継ぐ */
export async function runCheck(
  work: Work,
  words: FamilyWord[],
  passed: Finding[] = [],
): Promise<Work> {
  const target = contentOf(work);
  const checked = await attachCheck(work, checkContent(target, words), target, words);
  const same = (a: Finding, b: Finding): boolean =>
    a.kind === b.kind && a.field === b.field && a.page === b.page && a.text === b.text;
  return (checked.check?.findings ?? [])
    .filter((f) => passed.some((p) => same(f, p)))
    .reduce((acc, f) => passFinding(acc, f.id), checked);
}

export const passedFindings = (work: Work): Finding[] =>
  work.check?.findings.filter((f) => work.check?.childPassed.includes(f.id)) ?? [];

/** 指摘された部分を別の言葉に置き換えた中身を返す。スライド内の文字は画像なので置き換えられない */
export function maskFinding(
  content: Content,
  finding: Finding,
  replacement: string,
): Partial<Content> | null {
  if (finding.field === 'page') return null;
  const text = content[finding.field];
  return { [finding.field]: text.slice(0, finding.start) + replacement + text.slice(finding.end) };
}

/** スライドができる前に保存した作品を、今の形にそろえる。承認の照合の方法が変わったので調べ直す */
export function upgradeWork(saved: Work): Work {
  const old = saved as Omit<Work, 'slides'> & Partial<Pick<Work, 'slides'>>;
  if (old.slides) return saved;
  return {
    ...old,
    slides: AUTO_LAYOUT,
    status: old.status === 'checked' ? 'draft' : old.status,
    check: null,
    published: old.published && {
      ...old.published,
      snapshot: { ...old.published.snapshot, slides: AUTO_LAYOUT },
    },
  };
}
