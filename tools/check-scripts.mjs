// Optional check against Typst's independent OpenType layout, using the same
// font file on both sides. Run after building KaTeX and compiling the profiles.
import {execFileSync} from "node:child_process";
import {copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {JSDOM} from "jsdom";
import katex from "../dist/katex.mjs";

const profiles = process.argv.slice(2);
if (!profiles.length) {
    throw new Error("Usage: node tools/check-scripts.mjs build/math/*.json");
}

const cases = [];
for (const [tex, typ] of [["sum", "sum"], ["prod", "product"], ["int", "integral"]]) {
    for (const sup of ["n", "k", "2", "g"]) {
        for (const sub of ["i=1", "1", ""]) {
            cases.push({
                tex: `\\${tex}${sub && `_{${sub}}`}^${sup}`,
                typ: `${typ}${sub && `_(${sub})`}^${sup}`,
                glyphs: 2 + sub.length,
            });
        }
    }
}

function reference(path) {
    const fonts = [".otf", ".ttf"].map(ext => path.replace(/\.json$/, ext)).filter(existsSync);
    if (fonts.length !== 1) {throw new Error(`Expected one sibling OTF or TTF for ${path}`);}
    const dir = mkdtempSync(join(tmpdir(), "katex-scripts-"));
    try {
        copyFileSync(fonts[0], join(dir, "face" + fonts[0].slice(-4)));
        const flags = ["--ignore-system-fonts", "--ignore-embedded-fonts", "--font-path", dir];
        // The CSS alias in the profile need not be the font's internal family.
        const family = execFileSync("typst", ["fonts", ...flags], {encoding: "utf8"}).trim();
        if (!family || family.includes("\n")) {throw new Error(`Expected one family for ${path}`);}
        const input = [
            "#set page(width: auto, height: auto)",
            `#show math.equation: set text(font: ${JSON.stringify(family)}, size: 100pt)`,
            ...cases.map(({typ}) => `$ frac(${typ}, ${typ}) $`),
        ].join("\n");
        const svg = execFileSync("typst", ["compile", ...flags, "--format", "svg", "-", "-"],
            {input, encoding: "utf8", cwd: dir});
        // Typst emits one inverted-Y glyph group per character, in the order
        // base, superscript, then subscript. The translation is its baseline.
        const ys = Array.from(svg.matchAll(/transform="matrix\(1 0 0 -1 [\d.-]+ ([\d.-]+)\)"/g),
            match => Number(match[1]) / 100);
        if (ys.length !== cases.reduce((n, c) => n + 2 * c.glyphs, 0)) {
            throw new Error(`Unexpected Typst SVG glyph count for ${path}`);
        }
        return ys;
    } finally {
        rmSync(dir, {recursive: true, force: true});
    }
}

function measure(tex, mathFont) {
    const html = katex.renderToString(`\\frac{${tex}}{${tex}}`,
        {mathFont, displayMode: true, output: "html", strict: "error"});
    // KaTeX's vlist emits the denominator before the numerator.
    const pairs = [...JSDOM.fragment(html).querySelectorAll(".msupsub")].reverse();
    if (pairs.length !== 2) {throw new Error(`Missing KaTeX script pair for ${tex}`);}
    return pairs.map(pair => {
        const baseShift = parseFloat(pair.previousElementSibling.style.top || "0");
        const rows = pair.querySelectorAll(".vlist > span[style*=top]");
        // Measure from the operator glyph baseline, including its axis shift.
        const offset = row => parseFloat(row.style.top) +
            parseFloat(row.querySelector(".pstrut").style.height) - baseShift;
        return [-offset(rows[rows.length - 1]), rows.length > 1 ? offset(rows[0]) : 0];
    });
}

// KaTeX rounds each serialized CSS offset to four decimal places.
const tolerance = 0.0002;
const format = values => values.map(x => x.toFixed(5)).join("/");
let total = 0;
let errors = 0;
for (const path of profiles) {
    const font = JSON.parse(readFileSync(path, "utf8"));
    const y = reference(path);
    let index = 0;
    for (const {tex, glyphs} of cases) {
        const actual = measure(tex, font);
        if (tex === "\\sum_{i=1}^n") {
            console.log(`${font.family}: n rise (numerator/denominator)`,
                format(actual.map(p => p[0])), "em");
        }
        actual.forEach((pair, i) => {
            const expected = [y[index] - y[index + 1], glyphs > 2 ? y[index + 2] - y[index] : 0];
            index += glyphs;
            total++;
            if (!pair.every((value, j) => Math.abs(value - expected[j]) <= tolerance)) {
                errors++;
                console.error(`${font.family} ${tex} ${i ? "denominator" : "numerator"}`,
                    `rise/drop (em) KaTeX ${format(pair)} vs Typst ${format(expected)}`);
            }
        });
    }
}
console.log(`${total - errors}/${total} script placements match Typst`,
    `across ${profiles.length} font${profiles.length === 1 ? "" : "s"}.`);
if (errors) {process.exitCode = 1;}
