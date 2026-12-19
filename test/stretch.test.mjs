import assert from "node:assert/strict";
import test from "node:test";
import katex from "../dist/katex.mjs";

// Letters stand for otherwise unencoded variants and pieces. Distinct
// advances and bounding boxes catch accidental use of hmtx in place of
// MathVariants.FullAdvance, or of CM metrics in place of ink bounds.
const mathFont = {
    family: "StretchMath",
    constants: {
        AxisHeight: 0.25, XHeight: 0.5, AccentBaseHeight: 0.5,
        ScriptPercentScaleDown: 0.7, ScriptScriptPercentScaleDown: 0.5,
        DisplayOperatorMinHeight: 1.4, FractionRuleThickness: 0.06,
        MinConnectorOverlap: 0.1, StretchStackGapAboveMin: 0.15,
        RadicalRuleThickness: 0.08, RadicalExtraAscender: 0.05,
        RadicalVerticalGap: 0.1, RadicalDisplayStyleVerticalGap: 0.22,
        RadicalKernBeforeDegree: 0.2, RadicalKernAfterDegree: -0.32,
        RadicalDegreeBottomRaisePercent: 0.6,
    },
    glyphs: {
        "∑": [0.2, 0.8, 0, 0, 1], S: [0.4, 1, 0, 0, 1],
        "(": [0.2, 0.8, 0, 0, 0.4], B: [0.35, 0.85, 0, 0, 0.5],
        L: [0, 0.9, 0, 0, 0.5], M: [0, 0.4, 0, 0, 0.5],
        E: [0, 0.5, 0, 0, 0.5], R: [0, 0.9, 0, 0, 0.5],
        "√": [0.2, 0.7, 0, 0, 0.7], V: [0.3, 0.9, 0, 0, 0.8],
        "1": [0.1, 0.6, 0, 0, 0.6],
        "⏞": [-0.6, 0.8, 0, 0, 0.5], u: [-0.6, 0.8, 0, 0, 0.56],
        v: [-0.6, 0.8, 0, 0, 0.5], w: [-0.6, 0.8, 0, 0, 0.5],
    },
    vertical: {
        "∑": {variants: [["∑", 1], ["S", 1.4]]},
        "√": {variants: [["√", 0.9], ["V", 1.2]]},
        "(": {variants: [["(", 1], ["B", 1.2]], parts: [
            ["L", 0, 0.3, 0.9, false], ["E", 0.3, 0.3, 0.5, true],
            ["M", 0.3, 0.3, 0.4, false], ["E", 0.3, 0.3, 0.5, true],
            ["R", 0.3, 0, 0.9, false],
        ]},
    },
    horizontal: {
        "⏞": {variants: [], parts: [
            ["u", 0, 0.3, 0.5, false], ["v", 0.3, 0.3, 0.5, true],
            ["w", 0.3, 0, 0.5, false],
        ]},
    },
};

const tree = (tex, displayMode = false) =>
    katex.__renderToHTMLTree(tex, {mathFont, displayMode});
const text = node => node.toMarkup().replace(/<[^>]+>/g, "").replace(/\u200b/g, "");
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8,
    actual + " != " + expected);

test("display operators and fixed delimiters accept exact-size variants", () => {
    assert.equal(text(tree("\\sum")), "∑");
    const sum = tree("\\sum", true);
    assert.equal(text(sum), "S");
    close(sum.height, 0.95);
    close(sum.depth, 0.45);
    assert.equal(text(tree("\\bigl(")), "B");
});

test("stretching balances all repeaters and distributes connector overlap", () => {
    assert.equal(text(tree("\\Bigl(")), "LMR");  // zero extenders
    const assembly = tree("\\Biggl(");
    assert.equal(text(assembly), "LEEMEER");
    // Fixed parts total 2.2, four extenders add 2.0, and six joins
    // consume 0.2 each. Center the resulting 3em box on the axis.
    close(assembly.height, 1.75);
    close(assembly.depth, 1.25);
    const huge = tree("\\left(\\rule{1em}{1000000em}\\right.");
    assert.doesNotMatch(huge.toMarkup(), /math-assembly|Infinity|NaN/);
    assert.equal(text(huge), "B");
});

test("an impossible connector overlap falls back to the last variant", () => {
    for (const minimum of [0.31, 0.5]) {  // too short, then zero net growth
        const profile = {
            ...mathFont,
            constants: {...mathFont.constants, MinConnectorOverlap: minimum},
        };
        const result = katex.__renderToHTMLTree("\\Biggl(", {mathFont: profile});
        assert.equal(text(result), "B");
    }
});

test("horizontal parts span their base using the MATH advances", () => {
    const brace = tree("\\overbrace{111}");
    assert.equal(text(brace), "111uvvvw");
    // First piece ink advance .56, FullAdvance .5, overlap .175.
    assert.match(brace.toMarkup(), /margin-right:-0\.235em/);
    close(brace.height, 0.95);
});

test("radical variant, rule, clearance and degree come from MATH", () => {
    const root = tree("\\sqrt[1]{1}");
    assert.equal(text(root), "1√1");
    assert.match(root.toMarkup(), /margin-left:0\.2em;margin-right:-0\.32em/);
    assert.match(root.toMarkup(), /border-bottom-width:0\.08em/);
    close(root.height, 0.84);
    close(root.depth, 0.11);
    assert.equal(text(tree("\\sqrt{1}", true)), "V1");
});

test("a nested SVG fallback does not change the width of a math assembly", () => {
    const nested = tree("\\overbrace{\\widehat{111}}");
    assert.match(nested.toMarkup(), /<svg/);
    assert.match(nested.toMarkup(), /math-assembly/);
    assert.doesNotMatch(nested.toMarkup(), /undefined|NaN|Infinity/);
});

test("fixed MATH fences are centered even with an off-axis slash variant", () => {
    const profile = {
        ...mathFont,
        glyphs: {...mathFont.glyphs, "/": [0.2, 0.8, 0, 0, 0.5],
            F: [0.4, 2.8, 0, 0, 0.9]},
        vertical: {"/": {variants: [["/", 1], ["F", 3.2]]}},
    };
    const result = katex.__renderToHTMLTree("\\Biggl/", {mathFont: profile});
    assert.equal(text(result), "F");
    close(result.height, 1.85);
    close(result.depth, 1.35);
    assert.match(result.toMarkup(), /top:0\.95em/);
});

test("brace width counts empty fraction fences and excludes overlap content", () => {
    const profile = {
        ...mathFont,
        constants: {...mathFont.constants, FractionNumeratorDisplayStyleShiftUp: 0.6,
            FractionDenominatorDisplayStyleShiftDown: 0.6,
            FractionNumDisplayStyleGapMin: 0.15, FractionDenomDisplayStyleGapMin: 0.15,
            DelimitedSubFormulaMinHeight: 1.2},
        horizontal: {"⏞": {variants: [["u", 0.7], ["w", 0.9]]}},
    };
    const render = tex => text(katex.__renderToHTMLTree(tex, {mathFont: profile}));
    // The 0.6em fraction has 0.12em of extra space on each side.
    assert.equal(render("\\overbrace{\\frac11}"), "11w");
    assert.equal(render("\\overbrace{1\\vphantom{111}}"), "1111u");
    assert.equal(render("\\overbrace{1\\mathclap{11}}"), "111u");
});

test("underleftrightarrow uses the font's combining arrow below", () => {
    const profile = {
        ...mathFont,
        glyphs: {...mathFont.glyphs, "\u034d": [0.3, -0.1, 0, -0.3, 0],
            a: [0.3, -0.1, 0, 0, 0.8]},
        horizontal: {"\u034d": {variants: [["a", 0.8]]}},
    };
    const result = katex.__renderToHTMLTree("\\underleftrightarrow{1}", {mathFont: profile});
    assert.equal(text(result), "a1");
    close(result.depth, 0.4);
});

test("assembly marks use the standalone alias just like variants", () => {
    const font = {...mathFont, marks: {v: "\ue020"},
        glyphs: {...mathFont.glyphs, "\ue020": mathFont.glyphs.v}};
    const result = katex.__renderToHTMLTree("\\overbrace{111}", {mathFont: font});
    assert.equal(text(result), "111u\ue020\ue020\ue020w");
});

test("natural operators and radicals use ssty without losing larger constructions", () => {
    const font = {
        ...mathFont,
        scriptAlternates: {"∑": ["a", "b"], "√": ["r"], "V": ["b"]},
        glyphs: {...mathFont.glyphs,
            a: [.25, .75, 0, 0, .8], b: [.26, .76, 0, 0, .9],
            r: [.2, .7, 0, 0, .75], "2": [.1, .85, 0, 0, .6]},
    };
    const render = tex => text(katex.__renderToHTMLTree(tex, {mathFont: font}));
    assert.equal(render("\\sum"), "∑");
    assert.equal(render("\\scriptstyle\\sum"), "a");
    assert.equal(render("\\scriptscriptstyle\\sum"), "b");
    assert.equal(render("\\scriptstyle\\sqrt1"), "r1");
    // The larger radical is already resolved, so do not apply ssty again.
    assert.equal(render("\\scriptstyle\\sqrt{2}"), "V2");
});
