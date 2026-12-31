import type { Work } from './types';
import { createWork } from './workflow';

/** 子どもが見る例の記事。書き方のお手本になるので、架空のものでも個人情報を入れない */
export function createSample(): Work {
  return {
    ...createWork('article'),
    title: 'カブトムシの ひみつ',
    body: [
      'なつやすみに カブトムシを しらべました。',
      'カブトムシは よるに なると、木の じゅえきを のみに きます。オスの つのは、てきを なげとばす ために あります。',
      'ともだちと いっしょに さがして、5ひき みつけました。',
      'もっと しりたい 人は、としょかんで ずかんを よんでみてね。',
    ].join('\n'),
    sources: 'こんちゅうの ずかん（としょしつの 本）',
  };
}
