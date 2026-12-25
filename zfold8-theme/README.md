# STAY LOUD — Galaxy Z Fold8（標準）用ホーム画面テーマ

黒×蛍光イエローの、ゼンレスゾーンゼロ風の着せ替え一式です。絵柄はすべてオリジナルで、公式の素材やロゴは使っていません。

完成イメージ：`preview/`

> 実機では未確認です。画像の寸法とAPKの署名・構造は確認済みですが、Theme ParkとKWGTでの表示は端末で確かめてください。メニュー名はバージョンで変わることがあります。

## 1. 壁紙

| 画面 | ファイル |
|---|---|
| カバー（閉じた状態） | `wallpaper/wallpaper-cover-1248x1972.png` |
| メイン（開いた状態・横長） | `wallpaper/wallpaper-main-2448x1848.png` |
| メイン（縦向きで使う場合） | `wallpaper/wallpaper-main-1848x2448.png` |

閉じた状態でカバー用、開いた状態でメイン用を、それぞれギャラリーから壁紙に設定します。

## 2. アイコン

1. `icons/stay-loud-icons.apk` を端末で開いてインストールする（提供元不明のアプリの許可が必要。「自動ブロッカー」がオンだと入らないので、一時的にオフにし、終わったら戻す）
2. Galaxy Storeから **Good Lock** と **Theme Park** を入れる
3. Theme Park → アイコン → 新規作成 → アイコンパックで **STAY LOUD Icons** を選び、保存して適用する
4. 変わらないアプリは、編集画面右上のメニュー →「アイコンを変更」で個別に選ぶ。**MicNote** は端末ごとに内部名が違うので、必ず個別に選ぶ

このAPKは画像だけで、プログラムも権限も含みません。戻すときはTheme Parkで標準のアイコンを選びます。

## 3. 時計・天気ウィジェット（KWGT）

ホーム画面にKWGTのウィジェットを置き、横縦の比率が2:1に近い大きさに広げ、タップして編集画面を開きます。

### A. KWGT Pro がある場合

`widget/stay-loud.kwgt` を読み込みます。うまく開けないときはBへ。

### B. 無料版の場合

1. 「＋」→ 画像で `widget/widget-frame.png` を追加し、幅をウィジェットいっぱいにする
2. `widget/clipboard.txt` の中身をすべてコピーし、KWGTの編集画面で貼り付ける。5つの文字が入る
3. 貼り付けられないときは、「＋」→ テキストを5つ追加し、下の表のとおりに入力する
4. 文字のフォントに `widget/BarlowCondensed-BlackItalic.ttf` を選ぶ

| 内容 | 数式 | サイズ | 横 | 縦 | 色 |
|---|---|---|---|---|---|
| 時刻 | `$df(HH:mm)$` | 330 | -180 | -30 | `#F3F3EC` |
| 日付 | `$df(MM/dd)$` | 96 | -350 | 165 | `#E4FF1A` |
| 曜日 | `$df(EEE)$` | 84 | -100 | 165 | `#F3F3EC` |
| 気温 | `$wi(temp)$°` | 190 | 390 | -10 | `#E4FF1A` |
| 天気 | `$wi(icon)$` | 80 | 375 | 155 | `#F3F3EC` |

数値は枠の幅を1200としたときの、中央からの距離です。ずれる場合は `widget/widget-sample.png` を見ながら同じ割合で調整してください。天気にはKWGTの位置情報の許可が必要です。

## 作り直す

- `node src/build.js`：画像一式（Playwrightが必要）
- `KS_PASS=… node src/pack.js <作業フォルダ> <keystore>`：APKとKWGTデータ（aapt・zipalign・apksignerが必要）

署名鍵はリポジトリに含めていません。別の鍵で作り直したAPKを入れるときは、先に古いほうをアンインストールします。

フォント：Barlow Condensed（SIL Open Font License、`widget/FONT-LICENSE.txt`）
