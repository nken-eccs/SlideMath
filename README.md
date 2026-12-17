# <img src="public/mark.svg" width="36" alt=""> SlideMath

[![Version 1.2.1](https://img.shields.io/badge/version-1.2.1-2563eb)](https://github.com/nken-eccs/SlideMath/releases)
![macOS 13 or later](https://img.shields.io/badge/macOS-13%2B-334155)
[![MIT License](https://img.shields.io/badge/license-MIT-16836b)](LICENSE)

**English** · [日本語](README.ja.md) · [User guide](docs/guide.md) · [Report an issue](https://github.com/nken-eccs/SlideMath/issues)

Create equations in PowerPoint for Mac and click them to edit later. Write TeX directly or edit fractions and subscripts in place.

**[Download for Mac](https://github.com/nken-eccs/SlideMath/releases)** · `SlideMath-macOS.zip`

![A Gaussian integral, its TeX source, and the font and color controls](docs/editor-en.png)

## Get started

You’ll need macOS 13 or later, PowerPoint for Mac, and [Node.js](https://nodejs.org/en/download) 20 or later with npm.

1. Quit PowerPoint. Unzip **SlideMath-macOS.zip** from the release assets and open **SlideMath Installer**.
2. Click **Install**. Setup downloads the required libraries and configures your login keychain to trust a certificate for `localhost` connections only.
3. When **∫** appears in the menu bar, open **Home → SlideMath** in PowerPoint. Enter an equation and click **Insert on slide**.

The installer hasn’t been notarized by Apple. If macOS blocks it, [build from source](docs/guide.md#build).

[Engines and fonts](docs/guide.md#fonts) · [Cases and alignment](docs/guide.md#lines) · [Searchable PDF](docs/guide.md#pdf) · [Browser editor](docs/guide.md#browser) · [Third-party licenses](THIRD-PARTY.txt)
