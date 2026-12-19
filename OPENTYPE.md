# OpenType MATH for KaTeX

Pass a compiled font profile as `mathFont` on any render call. The renderer still
produces HTML with an optional accessible MathML tree. Each expression has its
own font, including during server-side rendering. Omit the option for the
original KaTeX behavior.

## Compare fonts

Open the [font comparison](https://sxlxc.github.io/KaTeX/) to compare
six OpenType math fonts and the KaTeX default. The first ten examples mix
math with English, simplified and traditional Chinese, Japanese and Korean.
The other ten cover display math, ending with the optimization problem
from [the blog post](https://sxlxc.pages.dev/posts/katexfont/).

- Each column has its own math, English and CJK selectors. Text faces come
  from the device. Switch to **Single** to focus on A. Narrow screens stack
  A and B. Scroll wide equations horizontally. You can link directly to
  [example 06 with default KaTeX and Lete Sans Math](https://sxlxc.github.io/KaTeX/?font-a=KaTeX+default&font-b=Lete+Sans+Math#least-squares).
  An unknown font name leaves its selector at the initial value.
- Use **Settings** to change the shared line height and relative math size.
  Select a listed example to highlight its fallbacks. Gold marks
  KaTeX glyphs or SVG drawings, and pink marks system fonts. This diagnostic
  only records fallbacks chosen by the renderer for OpenType profiles.
- **Edit source** updates both columns. Use `$…$` inline, `$$…$$` for displays
  and blank lines between paragraphs. Edits last until reload.

## Build and edit the static site

Use Node.js 24 and the pnpm version pinned in [package.json](package.json).
Run these commands from the repository root.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm review
python3 -m http.server 8000 --bind 127.0.0.1 --directory build/review
```

Open [the local preview](http://127.0.0.1:8000/). The browser fetches the
selected JSON profiles over HTTP. The six profiles and matching WOFF2 fonts
are checked in, so you can build the site without compiling any fonts.

`pnpm review` builds KaTeX in `dist/`, then [assembles](tools/site.mjs) the
static site in `build/review/`. Publish the entire output directory, including
the licenses. All asset URLs are relative to the site, so it can be served
under a repository path such as `/KaTeX/`.

Edit [examples/review/](examples/review/) for permanent changes. The HTML
template, CSS and controls live in `index.html`, `style.css` and `app.js`.
Edit [reading.js](examples/review/reading.js) for paragraphs and
[display.js](examples/review/display.js) for display equations. Run
`node tools/site.mjs` after editing the page, or `pnpm review` after
changing the renderer. Both commands replace `build/review/`.

### Publish an update

GitHub Pages serves the root of the `gh-pages` branch. Pushing to `main` alone
leaves the live example unchanged. After building and previewing the site,
stage the generated files in a separate checkout of that branch.

```sh
git fetch origin gh-pages
git worktree add --detach build/pages origin/gh-pages
git -C build/pages rm -r .
cp -R build/review/. build/pages/
git -C build/pages add -A
git -C build/pages diff --cached --stat
```

After checking the list of changes, publish with a regular push.

```sh
git -C build/pages commit -m "Update the font comparison example"
git -C build/pages push origin HEAD:gh-pages
git worktree remove build/pages
```

## Try a local font

After installing dependencies, run `pnpm build` if you skipped `pnpm review`.
Compile a font with an OpenType MATH table using Python 3 and FontTools.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install 'fonttools>=4.55'
python3 tools/mathfont.py /path/to/FiraMath-Regular.otf build/math/fira --family "Fira Math"
pnpm review:offline build/math/fira.json
```

Open `build/review.html` directly for an offline comparison. Pass multiple
JSON paths in the desired order with a unique CSS family per font. With no
arguments, `pnpm review:offline` looks in `build/math/` for the six names
listed below. This command embeds the compiled fonts, CSS and renderer in
one local file. Check the font licenses before sharing it.

For a single editable equation across all selected fonts, run
`pnpm specimen build/math/fira.json` and open `build/specimen.html`.

### Refresh the six bundled fonts

Only run this step when replacing the site's font assets. Compile all six
source OTFs listed in the [font notices](examples/review/math/licenses/NOTICE.txt)
into `build/math/` using the stems `fira`, `lete`, `stix`, `latinmodern`,
`libertinus` and `garamond`. Use the family names in the corresponding JSON
profiles as the `--family` values. Run these commands in the active virtual
environment.

```sh
python3 -m pip install brotli
python3 tools/webfonts.py
pnpm review
```

[webfonts.py](tools/webfonts.py) renames the modified fonts internally,
converts them to WOFF2, checks the character maps and layout tables, and
copies their matching profiles into [examples/review/math/](examples/review/math/).
Review the licenses and update the notices when changing source fonts.

## Use it on a page

Copy `dist/katex.mjs`, `dist/katex.min.css` and `dist/fonts/` to the page's
directory, keeping `fonts/` intact for fallbacks. Copy `build/math/` there as
`math/`. The compiler writes a JSON profile, a CSS file and one matching
OTF or TTF file. Keep all three together. For a collection, pass
`--face-index 1` to select the second face. Use fonts whose terms permit
your intended changes and distribution. The compiler sets a CSS alias and
preserves the font's internal names.

```html
<!doctype html>
<meta charset="utf-8">
<link rel="stylesheet" href="katex.min.css">
<link rel="stylesheet" href="math/fira.css">
<div id="formula"></div>
<script type="module">
  import katex from "./katex.mjs";
  const response = await fetch("./math/fira.json");
  if (!response.ok) throw new Error("Missing math font profile");
  const mathFont = await response.json();
  katex.render(String.raw`\sum_{x\in X}\delta_x \ne \sqrt{\frac{a}{b}}`,
    document.querySelector("#formula"), {displayMode: true, mathFont});
</script>
```

Fetch each profile once and reuse it. For static HTML, the browser only needs
the two stylesheets and their font files. The Node renderer can read the JSON
during the site build.

```js
const katex = require(".");
const mathFont = require("./build/math/fira.json");
const markup = katex.renderToString("x_i^2", {mathFont});
```

The CLI accepts the same profile.

```sh
printf '%s' '\int_0^1 x^2\,dx' | node cli.js -d --math-font build/math/fira.json
```

## How the font drives layout

1. [The compiler](tools/mathfont.py) combines the Unicode cmap, outline ink
   bounds, horizontal advances, [OpenType MATH](https://learn.microsoft.com/en-us/typography/opentype/spec/math)
   and simple GSUB `ssty` alternates. It divides lengths by units per em and
   percentages by 100. [The schema](types/mathFont.d.ts) uses actual Unicode
   characters as keys, including supplementary characters.
2. Many sizes and assembly parts exist only as glyph IDs. The compiler adds
   collision-free supplementary private-use mappings for unencoded glyphs
   and standalone aliases for combining marks. This lets HTML address those
   glyphs with ordinary text. The source file stays untouched. Serving the
   original font with the generated JSON can produce missing or incorrect
   symbols.
3. [The font adapter](src/mathFont.ts) resolves math alphabets and letterlike
   exceptions such as italic h and double-struck R. A matching glyph supplies
   its own depth, height, italic correction, accent offset and advance.
   Relations such as `\neq` and `\notin` can use one glyph. Missing glyphs
   retain KaTeX's ordinary fallback, including its overlay macros.
4. [Options](src/Options.ts) carries the profile through style changes.
   The builders apply script percentages, corner kern tables, axis and
   accent anchors, independent fraction and stack clearances, limit
   constraints, bar thicknesses and radical degree spacing. KaTeX retains
   its TeX atom classes, glue and explicit sizing commands.
5. [Stretching](src/mathStretch.ts) selects a sufficient variant or constructs
   a larger glyph from parts. Extenders repeat symmetrically, with overlaps
   limited by each pair of connectors. An assembly is capped at 1,000 parts.
   No browser measurement is required.

## Scope and tests

The profile is a trusted application asset. Pass it through render options,
never through untrusted TeX. HTML and combined output use this layout engine.
For MathML-only output, KaTeX sets the family and the browser performs layout.
Private glyph aliases can appear when copying visual HTML. The MathML tree
retains the TeX annotation.

Font coverage varies. In particular, some Fira Math versions lack script or
Fraktur letters. Individual symbols may therefore use a KaTeX webfont.
When both fonts lack a mathematical alphanumeric character, the HTML
preserves the Unicode character for a system math font. Its dimensions are
estimated from the unstyled character. Final appearance depends on the
reader’s installed fonts.

Unusable horizontal and radical constructions can use KaTeX SVGs. Fences may
stop at the largest available variant. Horizontal stretch targets are estimated
from advances and box structure, so complex nested content deserves visual
inspection. The compiler uses default variation coordinates, omits device
corrections and only resolves single or alternate substitutions in `ssty`.
The parser retains KaTeX's command vocabulary.

Run the tests after `pnpm review`. For `pnpm test:compiler`, activate the
Python environment with FontTools from [Try a local font](#try-a-local-font).

```sh
pnpm test
pnpm test:build
pnpm test:opentype
pnpm test:compiler
node tools/check-fonts.mjs examples/review/math/*.json
```

`pnpm test` runs lint, TypeScript and Jest. `pnpm test:build` checks the
distribution. `pnpm test:opentype` compares default markup with the upstream
release, tests synthetic font geometry and exercises the browser bundle with
jsdom. The compiler tests generate TTF and collection fixtures, then reopen
the compiled font to check its cmap and MATH table.

The last command renders inline and display formulas with the bundled
profiles. It checks positive extents and glyph selection for 997 assigned
characters in the Mathematical Alphanumeric Symbols block. The counts
below describe that block alone. They exclude operators, delimiters,
ordinary text and letterlike symbols in the BMP.

| Bundled face | Native | KaTeX fallback | System fallback |
| --- | ---: | ---: | ---: |
| Fira Math 0.500 | 349 | 369 | 279 |
| Lete Sans Math 0.61 | 947 | 0 | 50 |
| STIX Two Math 2.12 | 996 | 0 | 1 |
| Latin Modern Math 1.959 | 945 | 0 | 52 |
| Libertinus Math 7.051 | 984 | 0 | 13 |
| Garamond-Math 2022-01-03 | 931 | 0 | 66 |

### Independent layout and paint checks

For locally compiled profiles with matching OTF or TTF files, run
`node tools/check-scripts.mjs build/math/*.json` with Typst (tested with
0.15.1). The checker loads each profile's font in isolation. It compares
the offsets serialized in KaTeX HTML with glyph baselines in Typst SVG for
72 combinations of sums, products, integrals and side scripts per font.
It reports differences above 0.0002 em, allowing for CSS rounding. A difference
is a reason to inspect the formula. Engines may apply different layout rules.

In [example 06](https://sxlxc.github.io/KaTeX/#least-squares) the fraction changes the
style of each sum to text style, cramped in the denominator. For Lete Sans
Math 0.61, the sum's top is 0.784 em and the maximum baseline drop is
0.416 em. Their difference, 0.368 em, is less than both prescribed shifts.
The resulting superscript rises are 0.420 and 0.370 em. The smaller letter
has an ink height of 0.516 × 0.70 em. Its top therefore falls slightly below
the top of the sum. See the [OpenType MATH constants](https://learn.microsoft.com/en-us/typography/opentype/spec/math#mathconstants-table)
and [MathML Core script placement](https://www.w3.org/TR/mathml-core/#base-with-superscript).

On macOS, this optional WebKit check paints six marks per OpenType font
from the offline comparison and tests for ink in each cell. It catches missing
accents that have valid DOM nodes and dimensions. It does not check their
precise outlines or positions.

```sh
pnpm review:offline build/math/*.json
clang -fobjc-arc -framework WebKit -framework Cocoa -Wno-deprecated-declarations \
  tools/check-paint.m -o build/check-paint
build/check-paint
```
