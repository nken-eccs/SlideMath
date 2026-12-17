# <img src="public/mark.svg" width="36" alt=""> SlideMath

[![バージョン 1.2.1](https://img.shields.io/badge/version-1.2.1-2563eb)](https://github.com/nken-eccs/SlideMath/releases)
![macOS 13 以降](https://img.shields.io/badge/macOS-13%2B-334155)
[![MIT ライセンス](https://img.shields.io/badge/license-MIT-16836b)](LICENSE)

[English](README.md) · **日本語** · [使い方](docs/guide.ja.md) · [不具合を報告](https://github.com/nken-eccs/SlideMath/issues)

PowerPoint のスライドに TeX で数式を挿入できる Mac 用アドインです。挿入した数式をクリックすると、元の TeX を書き換えたり、分数や添字を直接編集したりできます。

**[Mac 版をダウンロード](https://github.com/nken-eccs/SlideMath/releases)** · `SlideMath-macOS.zip`

![TeX で入力したガウス積分と、フォントや文字色を選べる編集画面](docs/editor-ja.png)

## PowerPoint で使う

macOS 13 以降、PowerPoint for Mac、[Node.js](https://nodejs.org/ja/download) 20 以降（npm 付き）が必要です。

1. PowerPoint を終了し、ZIP を展開
2. **SlideMath Installer** を開き、**［インストール］** をクリック
3. メニューバーに **∫** が表示されたら、PowerPoint で **［ホーム］→［SlideMath］** を選択
4. 数式を入力し、**［スライドに挿入］** をクリック

インストール時にライブラリをダウンロードし、`localhost` への接続専用の証明書をキーチェーンに登録します。Apple の公証は受けていません。macOS で開けない場合は[ソースからのインストール手順](docs/guide.ja.md#build)をご覧ください。

[組版とフォント](docs/guide.ja.md#fonts) · [場合分けと複数行の式](docs/guide.ja.md#lines) · [検索できる PDF](docs/guide.ja.md#pdf) · [ブラウザ版](docs/guide.ja.md#browser) · [ライブラリとフォントのライセンス](THIRD-PARTY.txt)
