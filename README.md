# kantan-publish（かんたん しゅっぱん）

小学生が作った調べ物・記事・スライドを、安全に Web で見せるためのツールです。

- 子どもがするのは「つくる → しらべてもらう → おねがいする」の 3 つだけ
- 電話番号・学校名・名前などを自動で見つけて、直し方を子どもに教える
- 公開するのは必ず保護者。子どもの操作だけでは何も外に出ない
- 書いた記事は、自動でスライドになる。テレビでの発表や印刷に使える

今は**プロトタイプ**の段階です。作品はブラウザの中だけに保存され、インターネットには公開されません。

## 動かす

Node.js 24 以上が必要です。

```
cd frontend
npm ci
npm run dev
```

`http://localhost:5180` を開きます。最初の画面の下にある「れいの きじで ためす」を押すと、書き終わった記事で流れを試せます。例の記事には個人情報を入れていないので、査読が見つける様子を見たいときは、架空の学校名や電話番号を自分で書き足してください。「おうちの人は こちら」から保護者の画面に入れます。

5180 番で別のアプリが表示されるときは、以前のアプリの Service Worker が残っています。ブラウザの開発者ツールの Application → Service workers で登録を解除してください。

## 確認する

```
npm run lint
npm run typecheck
npm test
npm run build
```

## 文書

| 場所 | 内容 |
|---|---|
| [requirements.md](.kiro/specs/safe-publishing/requirements.md) | 何を作るか。守ること P1〜P5 |
| [design.md](.kiro/specs/safe-publishing/design.md) | どう作るか。人間が決めたこと D1〜D6、**公開を始める前に満たすこと**、査読の仕組み、媒体の候補、費用 |
| [tasks.md](.kiro/specs/safe-publishing/tasks.md) | 進み具合と次にやること |
| [rules.md](.kiro/steering/rules.md) | このプロジェクトで変えてはいけないこと |

## Claude Code のクラウドセッションで続ける

1. セッションを始めるときに、このリポジトリと、共通ルールの `kiro` リポジトリの 2 つを選ぶ
2. 「tasks.md を読んで続きを進めて」と伝える

手元の PC との受け渡しは Git で行います。作業を終えるときにブランチを push し、`tasks.md` の「いまの状態」を更新してください。
