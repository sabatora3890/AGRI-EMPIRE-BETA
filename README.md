# AGRI EMPIRE オンライン対戦 公開手順

このフォルダ一式は「Node.js 20以上があれば動く」サーバーです(外部ライブラリなし)。
ゲーム画面もこのサーバーが配信するため、公開したURLを友達に送るだけで遊べます。独自ドメインは不要です。

> **有料契約について**: 私(Claude)は有料契約を一切行っていません。以下の有料手順は、あなたが自分で承認・契約する場合のものです。
> **現状**: ここまでの検証はすべて手元の環境(localhost、独立した4つのブラウザ)です。インターネット上に公開し、実際に別々の端末から対戦するまでは「公開完了」ではありません。

## 0. 手元で動作確認(任意・無料)
    node server/server.js        # http://localhost:8080 を開く
    npm test                     # 40項目の通信テスト

## 0.5 サウンドについて
音源(audio/ フォルダ、約6MB)も同じサーバーから配信されます。GitHubへ上げるときは audio フォルダも含めてください(含めなくても遊べますが無音になります)。GitHubのWeb画面は1回にアップロードできるファイルが約100個までなので、`audio` フォルダは別の回(2回目のアップロード)に分けると確実です。音源は必要になったときだけ取得されます。

## 1. ホスティング比較(公式ページ確認日: 2026-12-14〜15)

| サービス | 費用 | 停止(スリープ) | データ保存 | HTTPS | 向き |
|---|---|---|---|---|---|
| **Render Free** | 0円 | 15分アクセスがないと停止。再開に約1分 | **なし**(再起動でランキングと進行中の部屋は消える) | 自動 | まず試す |
| **Fly.io** | 約US$2.2〜2.5/月(shared-cpu-1x 256MB + 1GBボリューム。送信通信は東アジア$0.04/GB) | 止めない設定が可能 | あり(ボリューム) | 自動(*.fly.dev) | 継続して遊ぶ(東京リージョン) |
| **Railway** | 試用$5(1回)、その後Hobby $5/月(利用額込み) | 公式ページに記載なし(要確認) | あり(ボリューム) | 自動 | 代替案 |
| **Koyeb 無料枠** | 0円(クレジットカード登録必須) | 記載なし(要確認)。リージョンはフランクフルト/ワシントンのみ | 無料枠での保存は記載なし | 自動 | 遅延が大きい |
| **Oracle Always Free** | 0円(ARM 12GBなど) | 低使用だと回収される場合あり | あり(200GB) | 自前設定が必要 | 手間が大きい |

価格・制限は変更されることがあります。契約前に各社の公式料金ページで再確認してください。

**おすすめ**: ① まずRender Freeで無料で通信を試す → ② 継続して遊ぶならFly.io(約300〜400円/月)。4人の友達規模なら通信量は月数百MB以下の見込みです(未測定)。

## 2A. Render(無料)で公開する手順
1. https://github.com でアカウントを作成(無料)。
2. 右上の「+」→「New repository」。名前は `agri-empire`、Privateで作成。
3. 作成画面の「uploading an existing file」から、このフォルダ(README.md以外すべて、`src` `server` `dist` と各設定ファイル)をドラッグして Commit。
4. https://render.com でアカウントを作成(「Sign in with GitHub」が簡単)。
5. 「New +」→「Blueprint」→ GitHubを連携して `agri-empire` を選択 → `render.yaml` が読み込まれる → プランが **Free** であることを確認して「Apply」。
6. 数分後、`https://agri-empire-xxxx.onrender.com` のURLが発行される。これを友達に送る。
7. 注意: 15分間誰も触らないと停止します。最初のアクセスは約1分待ちます。**停止・再デプロイでランキングと進行中の部屋は消えます。** 対戦中は定期的に通信があるので途中で止まることはありません。

## 2B. Fly.io(約US$2.4/月・データ保存あり)で公開する手順
1. https://fly.io でアカウントを作成。クレジットカード登録が必要です(**ここで初めて課金が発生します。ご自身で承認してください**)。
2. flyctl をインストール(Macなら `brew install flyctl`、Windowsなら `pwsh -Command "iwr https://fly.io/install.ps1 -useb | iex"`)。
3. ターミナルでこのフォルダに移動し `fly auth login`。
4. `fly.toml` の `app = "agri-empire-yourname"` を世界で一意の名前に変更。
5. `fly apps create <その名前>`
6. `fly volumes create agri_data --region nrt --size 1`
7. `fly deploy`
8. `https://<その名前>.fly.dev` が公開URL。`fly status` で稼働確認、`fly logs` でログ確認。
9. 費用の確認: https://fly.io/dashboard の Billing。止めたいときは `fly apps destroy <名前>`。

## 3. 公開後の動作確認(これが済んで初めて「インターネット対戦OK」)
1. 公開URLをPCとiPhone(Safari)など2〜4台で開く。
2. 1台目:「オンライン対戦」→名前→「部屋を作る」。表示された4文字のコードを他の端末に伝える。
3. 他の端末:「オンライン対戦」→名前→コード入力で参加。全員「準備OK」→ホストが開始。
4. 確認項目: 全員に同じ市場・季が出る/生産物取引・交渉チャットが届く/機内モードで切断→BOTが代行→復帰で席が戻る/3年戦が最後まで終わる。
5. `<公開URL>/health` が {"ok":true,...} を返せば稼働中です。

## 4. 設定(環境変数・任意)
- `PORT` 待受ポート / `AGRI_DATA` 保存先(ランキングと部屋) / `AGRI_TURN_MS` 1季の制限時間(既定150秒) / `AGRI_HB_MS` 切断判定(既定15秒)

## 5. 既知の制限
- 認証はプロフィールID(端末に保存)のみ。パスワード等はありません。ID を失うと戦績を引き継げません。
- ランキングは1プロセスのJSON保存。複数台構成には未対応。
- 生産物の現物取引は在庫のみ(収穫直後は先物契約で取引)。
- iPhone Safari実機は未検証(Chromiumのモバイルエミュレーションのみ検証)。負荷試験は未実施。

---
## V11 追加: 「10億円への挑戦」「自由経営」
- 新API: `GET /api/lrank?mode=challenge|free&div=agri|asset|profit|group&goal=100000&official=1|0`(全国最速ランキング。同じ季数は同順位)、`GET /api/lplayer?name=`(個人ベスト)。
- 達成の判定・記録はすべてサーバーが自分で動かしたエンジンの状態から行います。クライアントから達成を申告する操作はありません。
- 公式記録=人間2人以上の部屋。人間1人+BOTは練習記録。手番の25%超をBOT代行した席は記録されません。
- 自由経営の終了は部屋主のみ(`freeEnd`)。
- 保存データ(`data/`)にランキングが入ります。永続ディスクを必ず付けてください(Render: Disk、Fly: Volume)。
- 検査: `node tests/test_long.js` / `node tests/test_long_online.js`(実HTTP・SSE)。

## V12 追加: 初期地域ガチャ / 音源内蔵の試遊版
- 地域は全モードで試合開始時にエンジンが一度だけ抽選します(4人で重複なし・各席25%、人間もBOTも同じ処理)。オンラインはサーバーが抽選するため引き直し不可。一人用の練習のみ1回引き直せます。
- 検証: `node tools/region_draw.js 10000`(結果は docs/v12_region_draw.txt)、`node tests/test_gacha_ui.js`。
- `node tools/build_play.js` は dist/play.html(音なし・軽量)と dist/play_embedded.html(音源63点を内蔵、約8.5MB、file://でも音が鳴る)を作ります。

## V13 追加: 難易度(EASY/NORMAL)と共通のかんたん操作
- 難易度は EASY と NORMAL の2種類。全4モード(3年戦・5年戦・10億円挑戦・自由経営)で選べます。NORMALは従来(V12)と同じ経済バランス(`tests/classic_hash.js`・`tests/normal_hash.js`で一致を検査)。
- EASYの補正(人間にもBOTにも同じ): 資材費-20%、人件費-20%、農機・施設購入費-10%、収量+10%、災害被害-50%(天候・病害虫・干ばつ/冠水・ハウス被害)、借入金利-30%。係数は `src/engine.js` の `A.EASY`。
- オンライン: 部屋主がロビーで難易度を決め(`POST /api/setdiff`)、対戦開始後は変更できません。行動として難易度を変える手段はありません。
- ランキング: `GET /api/ranking?years=3|5&diff=normal|easy`、`GET /api/lrank?...&diff=normal|easy`。難易度別に完全に分かれます(指定なしはNORMAL)。既存のNORMALの記録はそのまま残ります。
- 共通のかんたん操作(新しい行動): `plantPlan`(4プラン) / `plantMany`(まとめ作付け) / `autoStaff`(自動雇用) / `quickTurn`。いずれも通常の作付け・雇用の組み合わせで、人間もBOTも同じ規則です。
- 検査: `node tests/test_assist.js`、`node tests/test_diff_online.js`、`node tests/test_diff_ui.js`、比較: `node tools/diff_compare.js`、`node tools/novice_compare.js`。
