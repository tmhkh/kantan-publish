import type { FindingKind } from './types';

interface FindingText {
  /** 子ども向け。何があったか */
  child: string;
  /** 子ども向け。なぜ気をつけるか */
  why: string;
  /** 親向けの種類名 */
  parent: string;
  /** 「かくす」を押したときに入れる言葉 */
  replacement: string;
}

export const FINDING_TEXT: Record<FindingKind, FindingText> = {
  family: {
    child: 'おうちの ひみつの ことばが あるよ',
    why: 'おうちの人が「ださないでね」と きめた ことばだよ。',
    parent: '家族の登録ワード',
    replacement: '（ひみつ）',
  },
  secret: {
    child: 'ひみつの あいことばが あるよ',
    why: 'しられると、かってに つかわれちゃうかも。',
    parent: 'パスワード・合言葉',
    replacement: '（ひみつ）',
  },
  phone: {
    child: 'でんわばんごうが あるよ',
    why: 'しらない人から でんわが くるかも。',
    parent: '電話番号',
    replacement: '（でんわばんごうは ひみつ）',
  },
  email: {
    child: 'メールの あてさきが あるよ',
    why: 'しらない人から メールが くるかも。',
    parent: 'メールアドレス',
    replacement: '（メールは ひみつ）',
  },
  address: {
    child: 'おうちや ばしょの ばんごうが あるよ',
    why: 'しらない人が おうちに きちゃうかも。',
    parent: '住所・郵便番号',
    replacement: 'ある ばしょ',
  },
  school: {
    child: 'がっこうの なまえが あるよ',
    why: 'どこに かよっているか、しらない人に わかっちゃうよ。',
    parent: '学校・園の名前',
    replacement: 'ある がっこう',
  },
  class: {
    child: 'なん年 なん組かが かいてあるよ',
    why: 'だれが かいたか、わかっちゃうよ。',
    parent: '学年と組',
    replacement: 'ある クラス',
  },
  name: {
    child: 'ほんとうの なまえかも',
    why: 'インターネットでは、ニックネームを つかおう。',
    parent: '名前',
    replacement: '（ひみつ）',
  },
  account: {
    child: 'ゲームや アプリの IDかも',
    why: 'しらない人が ともだちに なろうと してくるかも。',
    parent: 'SNS・ゲームの ID',
    replacement: '（IDは ひみつ）',
  },
  number: {
    child: 'ながい ばんごうが あるよ',
    why: 'カードなどの だいじな ばんごうかも しれないよ。',
    parent: '長い番号（カード・マイナンバーなど）',
    replacement: '（ばんごうは ひみつ）',
  },
  url: {
    child: 'ほかの ページの ばしょが あるよ',
    why: 'その ページが あんぜんか、おうちの人に みてもらおう。',
    parent: 'ほかのサイトへのリンク',
    replacement: '（ページの ばしょ）',
  },
  friend: {
    child: 'だれかの なまえかも',
    why: 'ともだちの なまえを だすときは、ともだちにも きこうね。',
    parent: 'ほかの人の名前',
    replacement: 'ともだち',
  },
  birthday: {
    child: 'たんじょうびが あるよ',
    why: 'たんじょうびは、だいじな じょうほうだよ。',
    parent: '誕生日',
    replacement: 'たんじょうび',
  },
  away: {
    child: 'おうちに いない日が わかるかも',
    why: 'るすの ときを しらない人に しられると あぶないよ。',
    parent: '留守にする予定',
    replacement: '（よていは ひみつ）',
  },
  placeNow: {
    child: 'いま いる ばしょが わかるかも',
    why: 'しらない人が あいに きちゃうかも。かえってから かこう。',
    parent: '今いる場所',
    replacement: '（いまの ばしょは ひみつ）',
  },
  routine: {
    child: 'いつも いる ばしょが わかるかも',
    why: 'まちぶせ されると こわいよね。',
    parent: 'いつもの行動・場所',
    replacement: '（いつもの ばしょ）',
  },
  live: {
    child: 'すんでいる ところが わかるかも',
    why: 'おうちの ばしょは ひみつに しよう。',
    parent: '住んでいる場所の手がかり',
    replacement: '（ばしょは ひみつ）',
  },
  unkind: {
    child: 'よんだ人が かなしくなるかも',
    why: 'ほかの いいかたが ないか、かんがえてみよう。',
    parent: '相手を傷つける言葉',
    replacement: '（べつの ことば）',
  },
};
