import type { Work, WorkKind } from '../lib/types';
import { isEditable } from '../lib/workflow';

export type Step = 'title' | 'body' | 'photos' | 'sources' | 'look';

/** 作り方ごとの画面の順番。1 画面でやることは 1 つ */
export const STEPS: Record<WorkKind, Step[]> = {
  article: ['title', 'body', 'photos', 'sources', 'look'],
  slides: ['photos', 'title', 'sources', 'look'],
  paper: ['photos', 'title', 'look'],
};

export const firstStep = (kind: WorkKind): Step => STEPS[kind][0] as Step;

/** スライドを見る画面。直せるのは文章のある作品だけなので、ほかはそのまま発表の画面にする */
export const slidesPath = (work: Work): string =>
  work.kind === 'article' && isEditable(work) ? `/slides/${work.id}` : `/show/${work.id}`;
