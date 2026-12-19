import assert from "node:assert/strict";
import test from "node:test";
import katex from "../dist/katex.mjs";

// Deliberately asymmetric constants exercise the individual constraints.
// All expected dimensions are computed in the em of the outer expression.
const mathFont = {
    family: "TestMath",
    constants: {
        AxisHeight: 0.25, XHeight: 0.5, AccentBaseHeight: 0.55,
        ScriptPercentScaleDown: 0.5, ScriptScriptPercentScaleDown: 0.35,
        SuperscriptShiftUp: 0.4, SuperscriptShiftUpCramped: 0.3,
        SuperscriptBottomMin: 0.1, SuperscriptBottomMaxWithSubscript: 0.45,
        SuperscriptBaselineDropMax: 0.3, SubscriptBaselineDropMin: 0.15,
        SubscriptShiftDown: 0.25, SubscriptTopMax: 0.4,
        SubSuperscriptGapMin: 0.2, SpaceAfterScript: 0.07,
        DelimitedSubFormulaMinHeight: 1, FractionRuleThickness: 0.1,
        FractionNumeratorShiftUp: 0.1, FractionDenominatorShiftDown: 0.1,
        FractionNumeratorDisplayStyleShiftUp: 0.1,
        FractionDenominatorDisplayStyleShiftDown: 0.1,
        FractionNumDisplayStyleGapMin: 0.3, FractionDenomDisplayStyleGapMin: 0.16,
        FractionNumeratorGapMin: 0.2, FractionDenominatorGapMin: 0.11,
        StackTopDisplayStyleShiftUp: 0.35, StackBottomDisplayStyleShiftDown: 0.15,
        StackDisplayStyleGapMin: 0.24,
        OverbarVerticalGap: 0.2, OverbarRuleThickness: 0.08, OverbarExtraAscender: 0.04,
        UnderbarVerticalGap: 0.12, UnderbarRuleThickness: 0.06, UnderbarExtraDescender: 0.03,
        DisplayOperatorMinHeight: 1.3,
        UpperLimitGapMin: 0.1, UpperLimitBaselineRiseMin: 0.22,
        LowerLimitGapMin: 0.2, LowerLimitBaselineDropMin: 0.42,
    },
    glyphs: {
        "1": [0.1, 0.8, 0.08, 0.03, 0.5],
        "2": [0.1, 0.6, 0, 0, 0.5],
        "∑": [0.4, 0.9, 0, 0, 1],
        "∫": [0.4, 0.9, 0.4, 0, 1],
        "𝚤": [0, 0.5, 0.03, 0.033, 0.236],
        "\ue000": [-0.65, 0.85, 0, -0.2, 0],
    },
    marks: {"\u0302": "\ue000"},
    vertical: {}, horizontal: {},
    kern: {
        "1": {
            TopRight: [[0.5], [0.07, 0.13]],
            BottomRight: [[0], [-0.07, -0.04]],
        },
        "2": {
            BottomLeft: [[0.2], [0.02, -0.18]],
            TopLeft: [[0.4], [0.12, 0.01]],
        },
    },
};

const tree = tex => katex.__renderToHTMLTree(tex, {mathFont});
function dimensions(tex, height, depth) {
    const result = tree(tex);
    assert.ok(Math.abs(result.height - height) < 1e-8, tex + " height " + result.height);
    assert.ok(Math.abs(result.depth - depth) < 1e-8, tex + " depth " + result.depth);
}

test("fractions protect both gaps independently, while stacks split extra space", () => {
    dimensions("\\dfrac{1}{2}", 1.5, 0.66);
    dimensions("\\tfrac{1}{2}", 0.95, 0.26);
    dimensions("\\displaystyle{1\\atop 2}", 1.37, 0.47);
    // Explicit display style inside a half-size exponent resets the fraction
    // to full size, then clears the superscript floor by 0.1em.
    dimensions("1^{\\dfrac{1}{2}}", 2.26, 0.1);
});

test("script kern compares both edge heights in each glyph's own em", () => {
    const html = tree("1_{2}^{2}").toMarkup();
    // Upper correction = min(.07 + .5*.02, .13 - .5*.18) = .04.
    assert.match(html, /margin-left:0\.04em;margin-right:0\.07em/);
    // Lower correction = min(-.07 + .5*.12, -.04 + .5*.01) minus italic.
    assert.match(html, /margin-left:-0\.115em;margin-right:0\.07em/);
    // Tall scripts exhaust the superscript rise before pushing down the subscript.
    dimensions("1^{\\displaystyle 1}_{\\displaystyle 1}", 1.35, 0.65);
});

test("limits satisfy the stricter of the gap and baseline constraints", () => {
    dimensions("\\displaystyle\\sum_2^2", 1.42, 0.95);
});

test("integrals position scripts without adding the slant to their advance", () => {
    const side = tree("\\int_2^2").toMarkup();
    // Subtract the .4em correction, then add the script kern .5 * .01.
    assert.match(side, /margin-left:-0\.395em;/);
    assert.doesNotMatch(side, /margin-right:0\.4em;/);
    const limits = tree("\\int\\limits_2^2").toMarkup();
    assert.match(limits, /margin-left:-0\.4em;/);
    assert.match(limits, /margin-left:0\.4em;/);
    assert.doesNotMatch(limits, /margin-right:0\.4em;/);
    assert.doesNotThrow(() => tree("{\\int\\int}_2"));
});

test("explicit sizes convert both glyphs' kern and ink measurements once", () => {
    // The bottom-right kern and italic correction are in the large
    // glyph's em. The top-left kern is in the script's em.
    // 2.488 * (-.07 - .08) + .5 * .01 = -.3682.
    assert.match(tree("{\\Huge 1}_2").toMarkup(), /margin-left:-0\.3682em;/);
    const font = {...mathFont, kern: {"1": {TopRight: [[0.25], [-0.1, 0.15]]}}};
    // A display-style exponent has an ink depth of .1em, so its bottom
    // edge is .4 - .1 = .3em, above the .25em transition.
    const result = katex.renderToString("1^{\\displaystyle 2}", {mathFont: font});
    assert.match(result, /margin-left:0\.15em;/);
});

test("overbars and underbars have independent rule, gap and padding values", () => {
    dimensions("\\overline{1}", 1.12, 0.1);
    dimensions("\\underline{1}", 0.8, 0.31);
});

test("accents align attachment points and rise over tall bases", () => {
    dimensions("\\hat{1}", 1.1, 0.1);
    // Base anchor offset .03 minus half the italic correction minus mark anchor.
    assert.match(tree("\\hat{1}").toMarkup(), /class="accent-body" style="left:0\.19em;/);
    // Dotless i resolves through KaTeX's HTML/MathML macro wrapper.
    assert.match(tree("\\hat{\\imath}").toMarkup(), /class="accent-body" style="left:0\.218em;/);
    assert.match(tree("\\hat{\\Huge 1}").toMarkup(), /class="accent-body" style="left:0\.1751em;/);
});

test("sums inside display fractions use normal and cramped side scripts", () => {
    // Geometry of the Lete Sans Math 0.61 sum and italic n in example 06.
    // .784 - .416 = .368, below both of the font's superscript shifts.
    const profile = {
        ...mathFont,
        constants: {...mathFont.constants,
            AxisHeight: .28, ScriptPercentScaleDown: .7,
            SuperscriptShiftUp: .42, SuperscriptShiftUpCramped: .37,
            SuperscriptBaselineDropMax: .416, SubscriptBaselineDropMin: .2},
        glyphs: {...mathFont.glyphs,
            "∑": [.224, .784, 0, 0, .879], "𝑛": [0, .516, .046, .056, .516]},
        extended: {"∑": true},
    };
    const html = katex.renderToString("\\frac{\\sum_1^n}{\\sum_1^n}",
        {mathFont: profile, displayMode: true, output: "html"});
    assert.doesNotMatch(html, /op-limits/);
    // The 2.7em positioning strut is shared. Denominator is emitted first.
    assert.match(html, /top:-3\.07em;.*top:-3\.12em;/);
    assert.equal(html.match(/top:-2\.276em;/g).length, 2);
});

test("standalone zero-advance accents get a paintable box with no net advance", () => {
    assert.match(tree("\\hat{1}").toMarkup(), /padding-left:1px;margin-left:-1px;/);
    assert.doesNotMatch(tree("1").toMarkup(), /padding-left:1px/);
});
