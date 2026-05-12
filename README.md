# AI改善レポート β版

税理士事務所・中小企業の営業先で**その場で見せる**ためのデモ用Webアプリです。
Claude API を直接呼び出して、業務改善レポートを生成します。

## 同梱ファイル

```
ai-improvement-report/
├── index.html   ← ブラウザで開くファイル
├── style.css    ← スタイル
├── script.js    ← ロジック / API キーを書き込む場所
└── README.md    ← この説明書
```

---

## 1. APIキーの入れ方

`script.js` を**メモ帳・VSCode・テキストエディット**などで開いてください。
ファイルの冒頭、**13行目**(`const API_KEY = ...` の行)を書き換えます。

```javascript
const API_KEY = "YOUR_API_KEY";
```

この `YOUR_API_KEY` を、ご自身の Anthropic APIキー(`sk-ant-` から始まる長い文字列)で書き換えて保存してください。
例:

```javascript
const API_KEY = "sk-ant-api03-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";
```

> **ヒント**: ダブルクォーテーション `" "` は消さないでください。
> 文字列としてキー全体を囲む必要があります。

保存したら、ブラウザでページを再読み込み(`Cmd+R` / `Ctrl+R`)してください。

---

## 2. 起動方法

**`index.html` をダブルクリックするだけ**で動きます。
ローカルサーバーは不要です。

- macOS の場合: Finder で `index.html` をダブルクリック → 既定のブラウザ(Safari / Chrome)で開きます。
- Windows の場合: エクスプローラーで `index.html` をダブルクリック → 既定のブラウザで開きます。

> 既定のブラウザを変えたい場合は、`index.html` を右クリック →「プログラムから開く」で Chrome や Edge を選んでください。

### うまく動かないとき

- **ヘッダー直下に赤いバナー**が出たら、APIキーまたは通信のエラーです。バナーのメッセージに従ってください。
  - 「APIキーが無効です…」→ `script.js` の `API_KEY` を再確認。先頭の `sk-ant-` から末尾まで全部入っているか、前後にスペースが入っていないか確認してください。
  - 「リクエスト上限に達しました…」→ 数分待ってから再度「AI分析開始」を押してください。
  - 「通信エラーが発生しました」→ インターネット接続を確認してください。社内ネットワークの場合、企業プロキシで `api.anthropic.com` がブロックされていないかご確認ください。
- **何も起きない**: ブラウザの開発者ツール(F12)→ Console タブにエラーが出ていないか確認してください。

---

## 3. Claude APIキーの取得手順

1. ブラウザで [https://console.anthropic.com](https://console.anthropic.com) にアクセス。
2. アカウントを作成(またはログイン)します。
3. 左メニューの **「API Keys」** をクリック。
4. **「Create Key」** ボタンを押し、キーに任意の名前(例: `tax-demo`)を付けて生成。
5. 表示されたキー(`sk-ant-...` で始まる文字列)を**その場でコピー**してください。
   - **注意**: このキーは生成画面を閉じると二度と表示されません。すぐにコピーして安全な場所に保管してください。
6. Anthropic アカウントに**支払い情報**を登録し、クレジットを追加してください(Settings → Billing)。
   - クレジットが無いと API リクエストが失敗します。
   - 1回の分析で使用されるトークン量は概ね数円〜十数円程度です(モデル料金は変動します。最新情報は console.anthropic.com の Pricing をご確認ください)。

---

## 4. 営業デモのコツ

- ページを開くと**最初からサンプル入力が入っている**ので、そのまま「AI分析開始」を押せばデモが始まります。
- お客様の前で実際の業務状況を聞きながら入力したい場合は、上の「**クリア**」ボタンで空欄に戻し、ヒアリングしながら入力してください。
- 入力をやり直したいときは「**サンプル入力を読み込む**」でいつでも復元できます。
- 各カード右上の「**コピー**」ボタンで、結果をクリップボードにコピーできます。後でメール添付やレポート化する際に使ってください。

---

## 5. ⚠️ 重要な注意事項

### APIキーをフロントエンドに置く危険性

このデモは**ローカルPCで起動して、目の前のお客様に見せる**ことだけを想定しています。
`script.js` にAPIキーを書き込む方式は、以下のリスクがあるため**本番運用には絶対に使わないで**ください。

- ファイルを誰かに渡すと、その人があなたのAPIキーを取得できてしまいます。
- インターネット上に公開した場合、第三者から大量にAPIを叩かれ、**高額請求**が発生する可能性があります。
- キーが流出した疑いがある場合は、すぐに [console.anthropic.com](https://console.anthropic.com) の API Keys 画面から該当キーを **Revoke(無効化)** してください。

### デモを第三者に渡す際は

- このフォルダ一式をUSBやメールで誰かに渡す場合、**必ず先に `script.js` の `API_KEY` を `"YOUR_API_KEY"` に戻して**ください。
- 配布先には「ご自分のAPIキーを入れて使ってください」とご案内ください。

### 本番運用するなら

将来的に多くのお客様に使ってもらう/Webで公開する場合は、必ず以下のいずれかに切り替えてください。

- 自社サーバー(またはCloudflare Workers/AWS Lambdaなど)でAPIキーを保持し、フロントエンドはそのサーバー経由で Claude API を呼び出す形にする。
- Anthropic 公式の [Amazon Bedrock](https://aws.amazon.com/bedrock/claude/) / [Vertex AI](https://cloud.google.com/vertex-ai) 経由など、認証情報を安全に管理できる仕組みを使う。

---

## 6. 技術仕様(エンジニア向けメモ)

- フレームワーク無し: HTML / CSS / Vanilla JavaScript のみ。ビルド不要。
- Claude API: `POST https://api.anthropic.com/v1/messages`
  - モデル: `claude-sonnet-4-6`
  - ヘッダー: `anthropic-version: 2023-06-01`, `anthropic-dangerous-direct-browser-access: true`
  - ストリーミング: `stream: true` の Server-Sent Events を逐次パース
- system プロンプトで JSON スキーマを厳密指定 → クライアントで `JSON.parse`
- レスポンシブ: モバイルファースト、ブレークポイント `768px` / `1024px`
- 依存外部リソース: Google Fonts(Inter / Noto Sans JP)のみ。オフライン時はシステムフォントにフォールバックします。

---

© 2026 AI改善レポート β版 — Demo build
