<p align="center">
  <img src="./icons/icon-192.png" width="72" height="72" alt="">
</p>

<h1 align="center">TENSION TRACKER</h1>
<p align="center">ヴィクトリーロードの対戦中に、相手のテンションを手元で追う。</p>
<p align="center"><strong><a href="https://mawaa.github.io/tension-tracker/">▶ アプリを開く</a></strong></p>

『イナズマイレブン 英雄たちのヴィクトリーロード』向けの対戦補助ツール。見えない相手のテンションを、獲得と消費に合わせてタップしながら推定します。

## 使い方

| 操作 | 動き |
| --- | --- |
| **＋ 獲得** | 把握した獲得量を足す |
| **− 消費** | シュート技などの消費量を引く。標準ボタンは **40 / 50 / 60 / 70 / 80 / 100** |
| **← / →** | 直前の入力を取り消す／やり直す |
| **直接入力** | 推定値を手動で補正する |
| **Reset** | 試合の累計を区切り、設定した初期値に戻す |

標準の範囲は **0〜300**。試合開始時のテンションは **設定 → 初期値** から変更できます。よく使う獲得量・消費量は、ボタンの並びごとプリセットに保存し、JSONで持ち運べます。

## iPhoneを対戦用のサブ画面に

Safariで[アプリ](https://mawaa.github.io/tension-tracker/)を開き、**共有 → ホーム画面に追加**。追加したアイコンから一度オンラインで起動し、読み込みが済めばオフラインでも使えます。履歴と設定は使ったブラウザに保存されます。

<details>
<summary>ローカル起動とテスト</summary>

Node.jsを使い、`index.html` と `package.json` があるフォルダで実行します。

```powershell
npm.cmd start
```

ブラウザで [http://127.0.0.1:4173/](http://127.0.0.1:4173/) を開きます。自動テストは `npm.cmd test` で実行できます。

HTML・CSS・Vanilla JavaScriptで動作します。アプリ本体を更新する場合は `sw.js` のキャッシュバージョンも更新してください。

</details>

---

非公式のファンツールです。シュート消費量の出典は [れぺぱんのシュート必殺技一覧](https://www.price-shopping.com/entry/post-50956/) です。
