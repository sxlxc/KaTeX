import test from "node:test";
import assert from "node:assert/strict";
import {JSDOM} from "jsdom";
import {readFileSync} from "node:fs";
import katex from "../dist/katex.mjs";
import original from "katex-upstream";

const profile = {
    family: "Test Math",
    constants: {
        AxisHeight: 0.24, FractionRuleThickness: 0.05, XHeight: 0.5,
        ScriptPercentScaleDown: 0.8, ScriptScriptPercentScaleDown: 0.48,
        SuperscriptShiftUp: 0.4, SuperscriptBottomMin: 0.1,
        SpaceAfterScript: 0.05,
    },
    glyphs: Object.fromEntries(Array.from(
        "𝑥ℎ𝛼𝜖𝜀𝜙𝜑Γ𝛤𝜶𝐀𝐚ℝ𝕩𝟙ℬℭ𝖠𝚡𝚤∖≠∉≰≔|‖∣∥x12\ue001\ue002",
        ch => [ch, [0.1, 0.6, 0, 0, 0.55]])),
    scriptAlternates: {"𝑥": ["\ue001", "\ue002"]},
    vertical: {}, horizontal: {},
};
const render = (tex, mathFont = profile) =>
    katex.renderToString(tex, {mathFont, output: "html", strict: "error"});
const text = html => html.replace(/<[^>]+>|\u200b/g, "");

test("math alphabets use Unicode, including exceptions and supplementary input", () => {
    assert.equal(text(render(String.raw`xh\alpha\epsilon\varepsilon\phi\varphi\Gamma\varGamma`)),
        "𝑥ℎ𝛼𝜖𝜀𝜙𝜑Γ𝛤");
    assert.equal(text(render(String.raw`\boldsymbol{\alpha}\mathbf{Aa}\mathbb{Rx1}
        \mathcal B\mathfrak C\mathsf A\mathtt x\imath\mathrm{x}`)), "𝜶𝐀𝐚ℝ𝕩𝟙ℬℭ𝖠𝚡𝚤x");
    assert.equal(text(render("ℝ𝕩𝜶𝐀")), "ℝ𝕩𝜶𝐀");
    assert.match(katex.renderToString("ℝ", {mathFont: profile}), /<mi[^>]*>ℝ<\/mi>/);
});

test("precomposed relations, private aliases and fence vs relation characters", () => {
    const html = render(String.raw`\ne\notin\setminus\nleqslant\coloneqq
        \vert\Vert\mid\parallel`);
    assert.equal(text(html), "≠∉∖≰≔|‖∣∥");
    assert.doesNotMatch(html, /llap|rlap/);
    assert.match(render("\\ne", {...profile, glyphs: {}}), /rlap/);
    assert.doesNotMatch(render("\\mathcal A"), /katex-ot/);
});

test("scripts select ssty alternates and scale relative to their enclosing size", () => {
    const html = render("x^{x^x}");
    assert.equal(text(html), "𝑥\ue001\ue002");
    assert.match(html, /font-size:0\.8em/);
    assert.match(html, /font-size:0\.6em/);
    assert.doesNotMatch(html, /NaN|Infinity|undefined/);
    const both = katex.renderToString("x^x", {mathFont: profile});
    assert.doesNotMatch(both.split("</math>")[0], /[\ue001\ue002]/);
    assert.match(both, /application\/x-tex">x\^x/);
});

test("render calls are isolated and reject unsafe CSS aliases", () => {
    const other = {...profile, family: "Another", glyphs: {"𝑥": [0, 0.9, 0, 0, 0.6]}};
    assert.match(render("x", other), /height:0\.9em/);
    assert.match(render("x"), /height:0\.7em/);
    assert.doesNotMatch(render("x"), /Another/);
    assert.throws(() => render("x", {...profile, family: "X';color:red"}), /mathFont/);
    assert.throws(() => render("x", {}), /mathFont/);
    assert.equal(katex.renderToString("x"), original.renderToString("x"));
});

test("browser bundle renders DOM and supports returning to default KaTeX", () => {
    const dom = new JSDOM("<!doctype html><main></main>", {runScripts: "dangerously"});
    const {window} = dom;
    const script = window.document.createElement("script");
    script.textContent = readFileSync("dist/katex.min.js", "utf8");
    window.document.head.appendChild(script);
    const main = window.document.querySelector("main");
    window.katex.render("x^x", main, {mathFont: profile});
    assert.equal(main.querySelector(".katex-ot").style.fontFamily, '"Test Math"');
    assert.equal(main.querySelector(".katex-sizing").style.fontSize, "0.8em");
    assert.equal(main.querySelector("annotation").textContent, "x^x");
    window.katex.render("x", main);
    assert.equal(main.querySelector(".katex-ot"), null);
    window.close();
});

test("default output matches the imported KaTeX release", () => {
    const scripts = ["", "x", "j", "a", "A", "2", "\\frac{q}{2}", "\\sqrt{x^2}", "x^y"];
    for (const displayMode of [false, true]) {
        for (const base of ["x", "Y", "Z", "\\hat x", "f", "\\Gamma", "\\sqrt{y}",
            "\\frac{q}{1}", "\\tfrac{1}{2}", "\\sum", "\\int", "\\int\\limits",
            "\\binom{n}{k}", "\\mathcal{P}", "\\overline{a+b}", "\\underline{X}",
            "\\ne", "\\notin", "\\coloneqq"]) {
            for (const sup of scripts) {
                for (const sub of scripts) {
                    const tex = base + (sup && "^{" + sup + "}") + (sub && "_{" + sub + "}");
                    assert.equal(katex.renderToString(tex, {displayMode}),
                        original.renderToString(tex, {displayMode}), tex);
                }
            }
        }
    }
});

test("missing math alphabets preserve their Unicode and a usable box", () => {
    const sparse = {...profile, glyphs: {
        x: [0.02, 0.51, 0, 0, 0.41],
        "1": [0, 0.65, 0, 0, 0.57],
    }};
    for (const tex of ["𝕩𝟙", "\\mathbb{x1}"]) {
        const html = render(tex, sparse);
        assert.equal(text(html), "𝕩𝟙");
        assert.match(html, /katex-math-fallback/);
        assert.match(html, /height:0\.67em/);
    }
    // The built-in AMS uppercase alphabet still takes precedence over
    // estimated metrics and system fallback.
    assert.match(render("\\mathbb A", sparse), /class="mord mathbb"/);
    assert.doesNotMatch(render("𝕩𝟙"), /katex-math-fallback/);
});

test("italic correction separates slanted letters from upright neighbors", () => {
    const font = {...profile, glyphs: {
        ...profile.glyphs, "𝑥": [0, 0.5, 0.09, 0, 0.5], "𝑦": [0.1, 0.5, 0.06, 0, 0.5],
    }};
    for (const tex of ["xy", "xy^2"]) {
        const html = render(tex, font);
        assert.doesNotMatch(html, /margin-right:0\.09em/);
        assert.match(html, /margin-right:0\.06em/);
    }
    assert.match(render("x\\mathrm{x}", font), /margin-right:0\.09em/);
});

test("operator names select text punctuation before measuring or substituting scripts", () => {
    const font = {...profile, glyphs: {
        ...profile.glyphs, "*": [0, 0.75, 0, 0, 0.4], "∗": [0, 0.4, 0, 0, 0.5],
        "-": [0, 0.35, 0, 0, 0.3], "−": [0, 0.3, 0, 0, 0.6],
    }, scriptAlternates: {"−": ["\ue001"]}};
    assert.match(render("\\operatorname{*}", font), /height:0\.75em/);
    assert.equal(text(render("x^{\\operatorname{-}}", font)), "𝑥-");
});

test("adjacent operators and punctuation retain TeX spacing", () => {
    const font = {...profile, constants: {...profile.constants,
        SubscriptShiftDown: 0.2, SubscriptTopMax: 0.4, SubscriptBaselineDropMin: 0.1},
        glyphs: {...profile.glyphs, "∑": [0.2, 0.68, 0, 0, 1],
            ",": [0.15, 0.1, 0, 0, 0.3]}};
    const pair = render("{\\sum\\sum}_1", font);
    assert.equal((pair.match(/op-symbol/g) || []).length, 2);
    assert.match(pair, /mspace/);
    assert.equal((render("x,,x", font).match(/mspace/g) || []).length, 2);
});
