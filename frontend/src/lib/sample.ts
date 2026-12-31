import type { Work } from './types';
import { createWork } from './workflow';

/** 査読を試すための例文。人名・学校名・番号・場所はすべて架空 */
export function createSample(): Work {
  return {
    ...createWork('article'),
    title: 'カブトムシの ひみつ',
    body: [
      'ぼくは 青空小学校の 3年2組です。なつやすみに カブトムシを しらべました。',
      'カブトムシは よるに なると、木の じゅえきを のみに きます。オスの つのは、てきを なげとばす ために あります。',
      'きのう たろうくんと、みどり町3丁目の こうえんで 5ひき みつけました。',
      'しつもんが ある人は 090-0000-0000 に でんわしてね。',
    ].join('\n'),
    sources: 'こんちゅうの ずかん（としょしつの 本）',
  };
}
