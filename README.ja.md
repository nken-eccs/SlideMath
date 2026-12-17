# <img src="public/mark.svg" width="36" alt=""> SlideMath

[![バージョン 1.2.1](https://img.shields.io/badge/version-1.2.1-2563eb)](https://github.com/nken-eccs/SlideMath/releases)
![macOS 13 以降](https://img.shields.io/badge/macOS-13%2B-334155)
[![MIT ライセンス](https://img.shields.io/badge/license-MIT-16836b)](LICENSE)

[English](README.md) · **日本語** · [使い方](docs/guide.ja.md) · [不具合を報告](https://github.com/nken-eccs/SlideMath/issues)

PowerPoint for Mac で、TeX 入力とビジュアル編集を切り替えながら数式を作成できます。挿入した数式をクリックすると、元の TeX を書き換えたり、分子や分母、添字を直接編集したりできます。

**[Mac 版をダウンロード](https://github.com/nken-eccs/SlideMath/releases)** · `SlideMath-macOS.zip`

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/editor-ja.png">
  <img src="docs/editor-ja.gif" alt="SlideMath のブラウザ版で、TeX の補完を使って分数を入力し、ビジュアル編集で次の項を加えてから数式の色を変更する様子">
</picture>

**[文章と数式の自動組版](docs/guide.ja.md#text-math)** · [開発版のみ](docs/guide.ja.md#build)

文章と数式をひとつのボックスに挿入できます。パネルを開いた状態で左右どちらかのハンドルをドラッグすると、文字サイズを保ったまま、幅に合わせて改行位置が変わります。

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/reflow-ja.png">
  <img src="docs/reflow-ja.gif" alt="PowerPointで三平方の定理の説明と数式を挿入し、右のハンドルをドラッグして幅を広げると、両端揃えの本文が4行から3行に変わる様子">
</picture>

## PowerPoint で使う

macOS 13 以降、PowerPoint for Mac、[Node.js](https://nodejs.org/ja/download) 20 以降（npm 付き）が必要です。

1. PowerPoint を終了し、ZIP を展開
2. **SlideMath Installer** を開き、**［インストール］** をクリック
3. メニューバーに **∫** が表示されたら、PowerPoint で **［ホーム］→［SlideMath］** を選択
4. 数式を入力し、**［スライドに挿入］** をクリック

インストール時にライブラリをダウンロードし、`localhost` への接続専用の証明書をキーチェーンに登録します。Apple の公証は受けていません。macOS で開けない場合は[ソースからのインストール手順](docs/guide.ja.md#build)をご覧ください。

[組版とフォント](docs/guide.ja.md#fonts) · [場合分けと複数行の式](docs/guide.ja.md#lines) · [検索できる PDF](docs/guide.ja.md#pdf) · [ブラウザ版](docs/guide.ja.md#browser) · [ライブラリとフォントのライセンス](THIRD-PARTY.txt)
