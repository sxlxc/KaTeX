// Exercise the actual compiled profiles, including sparse or supplemental faces.
// This checks geometry and glyph selection, not final browser rasterization.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import katex from "../dist/katex.mjs";

const paths = process.argv.slice(2);
if (!paths.length) {throw new Error("Pass one or more paths to compiled .json profiles");}
const samples = [
    String.raw`\int_0^\infty e^{-x^2}\,dx=\frac{\sqrt\pi}{2}`,
    String.raw`\sum_{n=1}^\infty\frac{1}{n^2}=\frac{\pi^2}{6}`,
    String.raw`\left\{\begin{matrix}a&b\\c&d\\e&f\\g&h\end{matrix}\right\}`,
    String.raw`\alpha\in\mathbb R^p \ne \mathcal B\setminus\mathfrak g`,
    String.raw`\sqrt[3]{\dfrac{1+x^2}{1-y^2}}+\binom{n}{k}`,
    String.raw`\hat x_i^2+\bar y_j^{k_0}+\vec v\cdot\vec w`,
    String.raw`\underbrace{\widehat{ABC}}_f \xrightarrow{f\circ g} \overline{a+b}`,
    String.raw`\left\|\sum_{x\in X}v_x\right\|^2\le\sum_x\delta_x`,
    String.raw`{\int\int}_D+{\sum\sum}^{\infty}_A+\int\limits_{-1}^1`,
    String.raw`\overbrace{\frac{1}{2}}+\underleftrightarrow{abc}\Bigg/\Bigg\backslash`,
    String.raw`\mathbb{x1} + 𝕩𝟙 + \mathscr{x} + \boldsymbol{\alpha} \ne \mathcal B`,
    String.raw`xy^2+f_{\operatorname{arg-min}}^{\hat{\imath}}+{\Huge x}_{\tiny y}`,
    String.raw`\left(\rule{0pt}{8em}\right) + \sqrt{\rule{0pt}{6em}}`,
    String.raw`\begin{aligned}\min\quad &\sum_x \delta_x\\
        \text{s.t.}\quad &(1-\delta_x-\delta_y)d^2(x,y)\leq \|v_x-v_y\|^2\\
        &\delta_x\in [0,1],\quad v_x\in\mathbb R^p &&\forall x\in X\end{aligned}`,
];

// Iterate assigned Mathematical Alphanumeric Symbols, excluding holes
// reserved for the earlier BMP encodings.
const letters = Array.from({length: 1024}, (_, i) => String.fromCodePoint(0x1d400 + i))
    .filter(ch => ch.normalize("NFKD") !== ch);
function checkLetters(font, path) {
    let native = 0; let system = 0;
    for (const ch of letters) {
        const node = katex.__renderToHTMLTree(ch, {mathFont: font, strict: "error"});
        const markup = node.toMarkup();
        assert.ok(node.height + node.depth > 0, path + " zero extent for " + ch);
        if (font.glyphs[ch]) {
            assert.ok(markup.includes("katex-ot") && markup.includes(ch), path + " " + ch);
            native++;
        } else if (markup.includes("katex-math-fallback")) {
            assert.ok(markup.includes(ch), path + " lost character " + ch);
            system++;
        }
    }
    console.log(path, {native, katex: letters.length - native - system, system});
}

function checkNode(node, font, msg) {
    for (const field of ["height", "depth", "width", "italic", "skew"]) {
        if (node[field] != null) {assert.ok(Number.isFinite(node[field]), msg + " " + field);}
    }
    if (node instanceof katex.__domTree.SymbolNode && node.hasClass("katex-ot")) {
        for (const ch of node.text) {
            assert.ok(font.glyphs[ch], msg + " unencoded " + ch);
        }
    }
    for (const child of node.children || []) {checkNode(child, font, msg);}
}

let total = 0;
for (const path of paths) {
    const font = JSON.parse(readFileSync(path));
    checkLetters(font, path);
    for (const displayMode of [false, true]) {
        for (const tex of samples) {
            const tree = katex.__renderToDomTree(tex, {mathFont: font, displayMode});
            const msg = path + " " + tex;
            assert.ok(tree.height > 0 && tree.height + tree.depth < 30, msg);
            assert.doesNotMatch(tree.toMarkup(), /NaN|Infinity|undefined/, msg);
            checkNode(tree, font, msg);
            total++;
        }
    }
}
console.log(`Checked ${total} formula renders and ${letters.length * paths.length} letters across ${paths.length} profiles`);
