# SlideMath user guide

[Download for Mac](https://github.com/nken-eccs/SlideMath/releases) · [Quick start](../README.md) · [日本語](guide.ja.md)

## Install on macOS

Use macOS 13 or later on Apple silicon or Intel, and PowerPoint for Mac with PowerPointApi 1.5 and SharedRuntime 1.1. Your organization may restrict [developer add-ins](https://learn.microsoft.com/en-us/office/dev/add-ins/testing/sideload-an-office-add-in-on-mac).

1. Install [Node.js](https://nodejs.org/en/download) 20 or later with npm. The app looks in `/opt/homebrew/bin`, `/usr/local/bin` and `/opt/local/bin`, in that order.
2. Save your presentation and quit PowerPoint and SlideMath Editor.
3. Unzip the download and open **SlideMath Installer**. Review [what changes](#privacy) and click **Install**. The installer downloads locked dependencies from npm and builds the editor locally. macOS may ask you to confirm a keychain change.
4. When **∫** appears in your menu bar, open PowerPoint. After restarting your Mac, launch **SlideMath Editor** in your home folder’s Applications folder first. It runs in the menu bar without opening a window.

The installer and app use ad hoc signatures. They have no Developer ID signature or Apple notarization. If macOS blocks the download, you can [build from source](#build).

## Insert and edit equations

1. Open **Home → SlideMath**. If the button is missing, look for **SlideMath Editor** under **Home → Add-ins → Developer Add-ins**.
2. Pick a **Template** or start a new equation with **+**. In **Visual**, click a numerator, denominator or subscript to edit it. In **TeX**, choose a command with the arrow keys and press Tab to complete it.
3. Click **Insert on slide** or press **⌘ Return**. Move the equation from the center of the slide and save your presentation.
4. Select the equation to restore its TeX and formatting. Make your changes and click **Update equation**. To keep the original too, choose **… → Insert as new equation**.

SlideMath inserts transparent SVG images. Anyone can view them. The original TeX and formatting live in the shape’s tags, so editing requires SlideMath. Images pasted from exported SVG or PNG files lack these tags. Updating replaces the shape, so check links and animations afterward. Ungroup grouped equations before editing.

<a id="text-math"></a>
## Text with inline equations

Choose **Text + math** to combine prose and inline math in one box. The two modes keep separate drafts while you edit.

- **Visual** lets you type text, click **+ Equation**, edit the math and press Return to resume typing. The dollar key also toggles math input.
- **TeX** accepts text such as `A circle of radius $r$ has area $\pi r^2$.` You can also use `\(…\)` for math or `\$` for a literal dollar sign.
- **Lists** start with the toolbar buttons, a dash and a space, or a number followed by a period and a space. Press Return to continue. Return on an empty item ends the list.
- **Fixed** wraps at the specified width. **Auto** fits the longest line up to the maximum width. Height follows the content. If a formula exceeds the width on its own, widen the box or reduce the math scale.
- **Justify** chooses line breaks across the paragraph and keeps the final line left aligned. Return starts a new paragraph.
- **Style** includes separate typefaces, scales and colors for text and math. Each typeface keeps its own scale within the box. Default spacing is 0.25 em. Text boxes support KaTeX and MathJax.

On Mac, click the typeface next to **Text** to search by English or Japanese name, weight or style. SlideMath saves ordinary letters from **Fonts on this Mac** as SVG outlines. Editing requires the original font. Presets and emoji may look different on other devices.

Select a SlideMath box in PowerPoint and keep the pane open. Drag the middle handle on either side. After you release it, the text wraps to the new fixed width, keeping the type size and adjusting the height. Drag a corner proportionally to scale the picture with its existing line breaks.

On Mac, a small spinner appears near the pointer when SlideMath detects a width change. The spinner stays outside the presentation and PDF. Pointer coordinates are never logged or sent to the add-in.

**Reflow on resize** is on by default. Pending edits in the pane pause automatic updates. To reflow manually, choose **Use selection** and then **Update box**. Each update replaces the picture, so links or animations may need to be restored.

<a id="fonts"></a>
## Engines and fonts

| Engine | When to use it |
|---|---|
| **KaTeX** | The default, with live preview and KaTeX’s own fonts. |
| **MathJax** | Choose New Computer Modern, STIX Two Math, Fira Math, TeX Gyre Pagella or TeX Gyre Termes. |
| **XeLaTeX** | Use TeX Live on this Mac. Click **Render** after each change. |

Choosing another font in KaTeX switches to MathJax. **Display** gives operators more space. **Inline** keeps them compact. Both produce separate images on the slide. To fix clipped letters in older images, select each equation and click **Update equation**.

**Advanced** adjusts stroke weight, padding and hex color. Under **… → Appearance & language**, the defaults follow PowerPoint or the browser. The interface uses Japanese for Japanese locales and English elsewhere. The preview shows the actual ink color even in dark mode. The gray backing behind pale letters appears only in the preview.

Local XeLaTeX requires `xelatex` and `dvisvgm` in `/Library/TeX/texbin`. Enter math only. Supported commands depend on the engine. Local rendering restricts file access, macro definitions and shell commands. Render only expressions you trust.

### Special letters

Under **Letters**, pick a style and click a letter. To restyle existing text, select it and choose **Apply to selection**. You can also paste characters such as ℝ, 𝔤 and 𝟙 into the TeX field. New Computer Modern supplies some missing glyphs for KaTeX and Fira Math.

| Style | TeX | Characters |
|---|---|---|
| Blackboard bold | `\mathbb{R}`, `\mathbb{1}` | Uppercase, lowercase and digits |
| Calligraphic | `\mathcal{L}` | Uppercase |
| Script | `\mathscr{F}` | Uppercase and lowercase |
| Fraktur | `\mathfrak{g}` | Uppercase and lowercase |
| Sans serif | `\mathsf{T}` | Uppercase, lowercase and digits |
| Monospace | `\mathtt{x}` | Uppercase, lowercase and digits |

<a id="lines"></a>
## Cases and alignment

Under **Lines**, choose **Cases**, **Aligned** or **Centered**. Fill the cells and click **Use equation**. Click **Update equation** to apply your changes to a slide.

### Align two pairs of equations

Choose **Aligned**, add **2 columns**, and start columns two and four with `=`. Or paste this into **TeX**. Each `&` separates columns and `\\` starts a new row.

```tex
\begin{aligned}
  x &= r\cos\theta & u &= x + y \\
  y &= r\sin\theta & v &= x - y
\end{aligned}
```

Use `&&` for an empty column or start a continuation row with `&=`. The table supports 40 rows and 24 columns. Use TeX directly for nested environments or custom spacing.

### Piecewise function

```tex
f(x) = \begin{cases}
  x^2 & x \ge 0 \\
  -x  & x < 0
\end{cases}
```

<a id="pdf"></a>
## Export a searchable PDF

Apply any pending edits. Choose **… → Export PDF…** in SlideMath, select a format, then click **Choose location…**.

- **Plain math text** makes symbols searchable, as in `α+x²=√(2)`. Expressions that cannot be converted fall back to TeX.
- **TeX source** lets you copy `\alpha + x^2 = \sqrt{2}` into another document. Review comments before sharing.

SlideMath preserves the original appearance and overlays one line of transparent text per tagged equation. Copied text flattens fractions and multiline layouts. PowerPoint’s own PDF export skips this step.

This feature requires the Mac menu bar app. The presentation and PDF must each fit within 200 MB. Check hidden slides and print settings if the page count or proportions differ.

## If selecting an equation doesn’t open the pane

- Check for **∫** in the menu bar. Launch **SlideMath Editor** if needed, then reopen the pane from **Home**.
- In an older presentation, choose **… → Opening the pane → On selection**, enable startup for the file, and save. Updating an equation and saving also enables startup by default. If the shape was already selected, click a blank area first.
- For legacy 1.0 registrations, use **∫ → Enable Startup for Older Files…** to save a separate `-SlideMath.pptx` copy. This supports unsigned .pptx files up to 100 MB compressed or 256 MB expanded.
- **On double-click only** is experimental. It detects double-clicks while PowerPoint is active and records no pointer positions or keystrokes. If it misses clicks, use **On selection**. Choose **From the ribbon only** to open the pane manually.

<a id="privacy"></a>
## Installation details and privacy

- Setup installs `~/Applications/SlideMath Editor.app`, the service in `~/Library/Application Support/SlideMath Editor/`, and the manifest at `~/Library/Containers/com.microsoft.Powerpoint/Data/Documents/wef/SlideMath.xml`.
- The app serves the editor at `https://localhost:47831` on the loopback interface. Setup creates a private key and a 180-day certificate locally. Your login keychain trusts this certificate for localhost SSL only. Never share the private key.
- Math rendering runs locally. PowerPoint may need internet access to load Office.js from Microsoft. Startup checks and PDF export can read the full presentation locally. SlideMath requires no macOS Accessibility or Automation permissions.
- The clock menu lets you clear up to 20 recent equations stored locally. Presentations can contain TeX comments. To avoid an add-in prompt for recipients, disable startup in a copy and save it before sharing.

### Update or uninstall

Quit PowerPoint and SlideMath Editor and reopen **SlideMath Installer**. Choose **Install** to update or renew the certificate. Existing valid certificates are reused. **Uninstall** removes the managed app, add-in, service and certificate. Images on slides remain.

<a id="browser"></a>
## Browser editor

If installed, choose **∫ → Edit in Browser**. To try it without installing the PowerPoint add-in, use Git and Node.js 20 or later with npm.

```sh
git clone https://github.com/nken-eccs/SlideMath.git
cd SlideMath
npm ci --ignore-scripts
npm run build -- --offline
```

Open `SlideMath-Editor.html` in a browser. It works offline with KaTeX and MathJax and exports SVG or PNG. No local certificate is required.

<a id="build"></a>
## Install from source

Install Xcode Command Line Tools, complete the [browser build](#browser), quit both apps and review the [installation changes](#privacy). In the same directory, run the following commands.

```sh
/bin/zsh scripts/build-mac.zsh
/bin/zsh Install.command
```

To uninstall from source, run `/bin/zsh Uninstall.command` and type `YES`.

<a id="development"></a>
## Development

Run `npm run preview` and open [the local editor](http://localhost:47832/). Run `npx playwright install chromium` and `npm test`. For the extended suite, install TeX Live and Poppler, then run `SLIDEMATH_NATIVE=1 SLIDEMATH_PDF=1 SLIDEMATH_OFFLINE=1 npm test`.

To build the release archive and its SHA-256 checksum on macOS, run `/bin/zsh scripts/release.zsh` after installing dependencies. It verifies the extracted app and performs a build without installing anything in PowerPoint or modifying the keychain.

[MIT license](../LICENSE) · [Third-party notices](../THIRD-PARTY.txt)
