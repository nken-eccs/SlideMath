# <img src="public/mark.svg" width="36" alt=""> SlideMath

[![Version 1.2.1](https://img.shields.io/badge/version-1.2.1-2563eb)](https://github.com/nken-eccs/SlideMath/releases)
![macOS 13 or later](https://img.shields.io/badge/macOS-13%2B-334155)
[![MIT License](https://img.shields.io/badge/license-MIT-16836b)](LICENSE)

**English** · [日本語](README.ja.md) · [User guide](docs/guide.md) · [Report an issue](https://github.com/nken-eccs/SlideMath/issues)

Write TeX in PowerPoint for Mac, then switch to the visual editor to change a numerator, denominator, or exponent. Click an equation on the slide to edit it again.

**[Download for Mac](https://github.com/nken-eccs/SlideMath/releases)** · `SlideMath-macOS.zip`

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/editor-en.png">
  <img src="docs/editor-en.gif" alt="In the SlideMath browser editor, TeX autocomplete inserts a fraction. The visual editor adds the next term, then the equation changes color.">
</picture>

**[Text and inline math](docs/guide.md#text-math)** · [Development build only](docs/guide.md#build)

Insert text and equations in a single box. With the pane open, drag either side handle to reflow the paragraph without changing the font size.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/reflow-en.png">
  <img src="docs/reflow-en.gif" alt="In PowerPoint, a paragraph with the Pythagorean formula is inserted. Dragging the right handle widens the box, and the justified text reflows from four lines to three.">
</picture>

## Get started

You’ll need macOS 13 or later, PowerPoint for Mac, and [Node.js](https://nodejs.org/en/download) 20 or later with npm.

1. Quit PowerPoint. Unzip **SlideMath-macOS.zip** from the release assets and open **SlideMath Installer**.
2. Click **Install**. Setup downloads the required libraries and configures your login keychain to trust a certificate for `localhost` connections only.
3. When **∫** appears in the menu bar, open **Home → SlideMath** in PowerPoint. Enter an equation and click **Insert on slide**.

The installer hasn’t been notarized by Apple. If macOS blocks it, [build from source](docs/guide.md#build).

[Engines and fonts](docs/guide.md#fonts) · [Cases and alignment](docs/guide.md#lines) · [Searchable PDF](docs/guide.md#pdf) · [Browser editor](docs/guide.md#browser) · [Third-party licenses](THIRD-PARTY.txt)
