/**
 * OpenType MATH constructions run bottom-to-top or left-to-right. Their
 * advances and connector lengths are along that axis, in the current em.
 */
import {makeSpan, makeSymbol, makeVList} from "./buildCommon";
import {hasHtmlDomChildren, SvgNode, SymbolNode} from "./domTree";
import {scriptAlternate} from "./mathFont";
import {makeEm} from "./units";

import type {DomSpan, HtmlDomNode} from "./domTree";
import type {Construction} from "./mathFont";
import type Options from "./Options";

type Part = NonNullable<Construction["parts"]>[number];

export function assembleParts(
    recipe: Part[],
    target: number,
    minimum: number,
): {parts: Part[], overlaps: number[]} | null {
    // Each repeater is used the same number of times, even in braces
    // with multiple arms. Zero repeats is valid for adjoining end caps.
    let fixed = minimum;
    let growth = 0;
    let extenders = 0;
    for (const [, , , advance, repeat] of recipe) {
        if (repeat) {
            growth += advance - minimum;
            extenders++;
        } else {
            fixed += advance - minimum;
        }
    }
    const count = fixed >= target ? (extenders === recipe.length ? 1 : 0) :
        growth > 0 ? Math.ceil((target - fixed) / growth) : Infinity;
    const length = recipe.length + (count - 1) * extenders;
    // A TeX dimension can be arbitrarily large. Never let it cause an
    // unbounded number of DOM nodes or loop on a non-growing assembly.
    if (!Number.isFinite(count) || length < 1 || length > 1000) {
        return null;
    }

    const parts: Part[] = [];
    const slack = [];
    let totalSlack = 0;
    for (const part of recipe) {
        for (let i = part[4] ? count : 1; i > 0; i--) {
            if (parts.length) {
                // Both connectors must cover the overlap at this join.
                const extra = Math.min(parts[parts.length - 1][2], part[1]) - minimum;
                if (extra < 0) {
                    return null;
                }
                slack.push(extra);
                totalSlack += extra;
            }
            parts.push(part);
        }
    }

    // Start at minimum overlap, then shorten each join in proportion to
    // its available slack. Opposing arms of a brace stay symmetric.
    const excess = Math.max(0, fixed + count * growth - target);
    const fraction = totalSlack ? Math.min(excess / totalSlack, 1) : 0;
    return {parts, overlaps: slack.map(extra => minimum + fraction * extra)};
}

const literalGlyph = (char: string, options: Options) =>
    makeSymbol(options.mathFont?.marks?.[char] || char,
        "Main-Regular", "math", options, [], true);

/**
 * Prefer the first variant whose advance covers the requested span.
 * Fences and large operators can use the largest available variant.
 * Radicals and horizontal stretches require full coverage of their body.
 */
export function stretchGlyph(
    char: string,
    target: number,
    direction: "vertical" | "horizontal",
    options: Options,
    requireCoverage = false,
): SymbolNode | DomSpan | null {
    const font = options.mathFont;
    if (!font || !font.glyphs[char]) {
        return null;
    }
    const vertical = direction === "vertical";
    // A script-style operator, radical or fence can have its own natural
    // glyph. Its larger variants usually still belong to the original base.
    const alternate = vertical && scriptAlternate(font, options, char);
    if (alternate && font.glyphs[alternate]) {
        const [depth, height] = font.glyphs[alternate];
        if (height + depth >= target) {
            return literalGlyph(alternate, options);
        }
    }
    const construction = font[direction][char];
    let fallback = char;
    if (!construction || target <= 0) {
        const glyph = literalGlyph(char, options);
        const extent = vertical ? glyph.height + glyph.depth : glyph.width;
        return requireCoverage && extent < target ? null : glyph;
    }
    for (const [variant, advance] of construction.variants) {
        if (advance >= target) {
            const glyph = literalGlyph(variant, options);
            if (!vertical && !glyph.width) {
                // Give a combining variant a real box, aligning its top
                // accent attachment with the middle of the box.
                if (!glyph.skew) {
                    continue;
                }
                glyph.style.position = "relative";
                glyph.style.left = makeEm(advance / 2 - glyph.skew);
                glyph.style.marginRight = makeEm(advance);
                glyph.width = advance;
            }
            return glyph;
        }
        fallback = variant;
    }
    const assembly = construction.parts && assembleParts(
        construction.parts, target, font.constants.MinConnectorOverlap);
    if (!assembly) {
        return requireCoverage ? null : literalGlyph(fallback, options);
    }

    const {parts, overlaps} = assembly;
    const glyphs = parts.map(([part]) => {
        const symbol = literalGlyph(part, options);
        symbol.italic = 0;
        return symbol;
    });
    let span;
    if (vertical) {
        const children = [];
        for (let i = 0; i < glyphs.length; i++) {
            const elem = glyphs[i];
            children.push({type: "elem" as const, elem});
            if (i < overlaps.length) {
                children.push({
                    type: "kern" as const,
                    size: parts[i][3] - elem.height - elem.depth - overlaps[i],
                });
            }
        }
        span = makeVList({positionType: "bottom", positionData: 0, children}, options);
        span.width = Math.max(...glyphs.map(g => g.width));
    } else {
        let width = 0;
        for (let i = 0; i < glyphs.length; i++) {
            // A part's FullAdvance may differ from its hmtx width.
            const advance = parts[i][3] - (overlaps[i] || 0);
            glyphs[i].style.marginRight = makeEm(advance - glyphs[i].width);
            width += advance;
        }
        span = makeSpan([], glyphs, options);
        // All pieces share a baseline, which can lie outside their ink.
        span.height = Math.max(...glyphs.map(g => g.height));
        span.depth = Math.max(...glyphs.map(g => g.depth));
        span.width = width;
    }
    span.classes.push("math-assembly");
    span.italic = construction.italic || 0;
    return span;
}

// KaTeX typically leaves widths to the browser. Estimate the requested
// horizontal stretch from the *rendered* glyph advances, glue and sizing,
// so this also works in renderToString without measuring the browser DOM.
export function estimateWidth(node: HtmlDomNode): number {
    const em = (size?: string) => size?.endsWith("em") ? parseFloat(size) : 0;
    const style = node.style;
    let width = 0;
    if (node instanceof SymbolNode) {
        width = node.width + node.italic;
    } else if (node.hasClass("nulldelimiter")) {
        // The invisible fences around e.g. a fraction reserve space on
        // both sides. See $nulldelimiterspace in styles/katex.scss.
        width = 0.12;
    } else if (node.hasClass("rlap") || node.hasClass("llap") ||
               node.hasClass("clap") ||
               (node.hasClass("accent-body") && !node.hasClass("accent-full"))) {
        // Overlaps (including \vphantom) and isolated accent marks
        // don't contribute their children's advances.
        width = 0;
    } else if ("width" in node && typeof node.width === "number") {
        width = node.width;
    } else if (hasHtmlDomChildren(node)) {
        const stack = node.hasClass("vlist") || node.hasClass("vlist-t");
        for (const child of node.children) {
            // A span can wrap an SVG fallback. Its drawing has no
            // independent HTML advance, and its sibling determines width.
            if (child instanceof SvgNode) {
                continue;
            }
            const advance = estimateWidth(child);
            width = stack ? Math.max(width, advance) : width + advance;
        }
    }
    width = Math.max(em(style.minWidth), em(style.width) || width);
    width += em(style.marginLeft) + em(style.marginRight) + em(style.paddingLeft);
    if (node.hasClass("x-arrow-pad")) {
        width += 1;
    } else if (node.hasClass("cd-arrow-pad")) {
        width += 0.55556 + 0.27778;
    }
    return width * (em(style.fontSize) || 1);
}
