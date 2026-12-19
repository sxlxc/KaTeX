/** The adapter between OpenType MATH and KaTeX's TeX-oriented builders. */
import type {OpenTypeMathFont} from "../types/mathFont";
import type {FontName, FontMetrics} from "./types/fonts";
import type Options from "./Options";

export type {Construction, OpenTypeMathFont} from "../types/mathFont";

// Font files and profiles are trusted application resources, never taken
// from the TeX input. Restrict the alias because it appears in inline CSS.
export function checkMathFont(font: OpenTypeMathFont): OpenTypeMathFont {
    const c = font?.constants;
    if (typeof font?.family !== "string" ||
        !/^[A-Za-z][A-Za-z0-9 _-]*$/.test(font.family) ||
        !font.glyphs || !font.vertical || !font.horizontal || !c ||
        !Number.isFinite(c.AxisHeight) || !Number.isFinite(c.FractionRuleThickness) ||
        !(c.ScriptPercentScaleDown > 0) || !(c.ScriptScriptPercentScaleDown > 0)) {
        throw new TypeError("Expected a mathFont profile from tools/mathfont.py");
    }
    return font;
}

// TeX-only quantities (ptPerEm, fboxsep, etc.) retain their KaTeX defaults.
// Never mutate the cached CM metrics, even for a single expression.
export function mathMetrics(font: OpenTypeMathFont, tex: FontMetrics): FontMetrics {
    const c = font.constants;
    return Object.assign({}, tex, {
        quad: 1,
        cssEmPerMu: 1 / 18,
        xHeight: c.XHeight,
        axisHeight: c.AxisHeight,
        defaultRuleThickness: c.FractionRuleThickness,
        sqrtRuleThickness: c.RadicalRuleThickness,
        arrayRuleWidth: c.FractionRuleThickness,
        fboxrule: c.FractionRuleThickness,
        delim1: c.DelimitedSubFormulaMinHeight,
        delim2: 1,
        bigOpSpacing1: c.UpperLimitGapMin,
        bigOpSpacing2: c.LowerLimitGapMin,
        bigOpSpacing3: c.UpperLimitBaselineRiseMin,
        bigOpSpacing4: c.LowerLimitBaselineDropMin,
        bigOpSpacing5: 0,
    });
}

// The Unicode Mathematical Alphanumeric Symbols block leaves holes for
// letters already encoded as Letterlike Symbols in the BMP.
const exceptions: Record<number, string> = {
    0x1d455: "ℎ",
    0x1d49d: "ℬ", 0x1d4a0: "ℰ", 0x1d4a1: "ℱ", 0x1d4a3: "ℋ",
    0x1d4a4: "ℐ", 0x1d4a7: "ℒ", 0x1d4a8: "ℳ", 0x1d4ad: "ℛ",
    0x1d4ba: "ℯ", 0x1d4bc: "ℊ", 0x1d4c4: "ℴ",
    0x1d506: "ℭ", 0x1d50b: "ℌ", 0x1d50c: "ℑ", 0x1d515: "ℜ",
    0x1d51d: "ℨ", 0x1d53a: "ℂ", 0x1d53f: "ℍ", 0x1d545: "ℕ",
    0x1d547: "ℙ", 0x1d548: "ℚ", 0x1d549: "ℝ", 0x1d551: "ℤ",
};

const latin = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const greek = "ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡϴΣΤΥΦΧΨΩ∇αβγδεζηθικλμνξοπρςστυφχψω∂ϵϑϰϕϱϖ";
const ranges = [latin, greek, "0123456789"];
type Alphabet = [latin: number, greek?: number, digits?: number];
const alphabets: Partial<Record<FontName, Alphabet>> = {
    "Math-Italic": [0x1d434, 0x1d6e2],
    "Main-Italic": [0x1d434, 0x1d6e2],
    "Math-BoldItalic": [0x1d468, 0x1d71c],
    "Main-BoldItalic": [0x1d468, 0x1d71c],
    "Main-Bold": [0x1d400, 0x1d6a8, 0x1d7ce],
    "Caligraphic-Regular": [0x1d49c],
    "Script-Regular": [0x1d49c],
    "Fraktur-Regular": [0x1d504],
    "SansSerif-Regular": [0x1d5a0, undefined, 0x1d7e2],
    "SansSerif-Bold": [0x1d5d4, 0x1d756, 0x1d7ec],
    "SansSerif-Italic": [0x1d608],
    "Typewriter-Regular": [0x1d670, undefined, 0x1d7f6],
};
// KaTeX uses dividing and parallel relations for both fences and operators.
const fences: Record<string, string> = {
    "|": "|", "\\vert": "|", "\\lvert": "|", "\\rvert": "|",
    "\\|": "‖", "\\Vert": "‖", "\\lVert": "‖", "\\rVert": "‖",
};
const doubleStruck: Alphabet = [0x1d538, undefined, 0x1d7d8];

function styledLetter(ch: string, alphabet: Alphabet): string {
    for (const [i, chars] of ranges.entries()) {
        const index = chars.indexOf(ch);
        const start = alphabet[i];
        if (start && index >= 0) {
            const cp = start + index;
            return exceptions[cp] || String.fromCodePoint(cp);
        }
    }
    return ch;
}

// KaTeX's private AMS alphabet has no relationship to a different font's
// private use area. Use the same semantic equivalents as KaTeX's MathML.
const privateSymbols: Record<string, string> = {
    "\ue131": "𝚤", "\ue237": "𝚥",
    "\ue006": "∤", "\ue007": "∦", "\ue00c": "≨", "\ue00d": "≩",
    "\ue00e": "≱", "\ue00f": "≱", "\ue010": "≰", "\ue011": "≰",
    "\ue016": "⊈", "\ue017": "⫋", "\ue018": "⊉", "\ue019": "⫌",
    "\ue01a": "⊊", "\ue01b": "⊋",
};

// Some mathematical letters, including script lowercase and double-struck
// digits, are absent from KaTeX's built-in fonts as well as many MATH faces.
export function isMathLetter(ch: string): boolean {
    return /^[\ud835][\udc00-\udfff]$/.test(ch) &&
        ch.normalize("NFKD") !== ch;
}

// Apply ssty once, before choosing any larger glyphs or assembly parts.
export function scriptAlternate(font: OpenTypeMathFont, options: Options, ch: string) {
    const alternates = options.style.isTight() && font.scriptAlternates?.[ch];
    if (alternates && alternates.length) {
        return alternates[options.style.size - 2] || alternates[0];
    }
}

// A literal is an already resolved variant/assembly part from this profile.
export function mathCharacter(font: OpenTypeMathFont, options: Options,
    name: FontName, source: string, replacement: string, literal: boolean) {
    let ch = replacement;
    if (literal) {
        return source;
    } else if (name.startsWith("Size")) {
        return;
    } else if (fences[source] && font.glyphs[fences[source]]) {
        ch = fences[source];
    } else if (/^[\u2100-\u214f\ud835]/.test(source)) {
        ch = source;
    } else if (/^[\ue000-\uf8ff]/.test(ch)) {
        ch = privateSymbols[ch];
    } else {
        const alphabet = name === "AMS-Regular" && options.font === "mathbb"
            ? doubleStruck : alphabets[name];
        if (alphabet && ch.length === 1) {
            ch = styledLetter(ch, alphabet);
        }
    }
    return scriptAlternate(font, options, ch) || ch;
}
