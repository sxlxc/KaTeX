import {hasHtmlDomChildren, SymbolNode} from "../../domTree";
import type {HtmlDomNode} from "../../domTree";
import type {OpenTypeMathFont} from "../../mathFont";

// Keep the glyph visible through font, color, grouping and sizing wrappers.
export const getBaseSymbol = (group: HtmlDomNode): SymbolNode | undefined => {
    if (group instanceof SymbolNode) {
        return group;
    }
    if (hasHtmlDomChildren(group) && group.children.length === 1) {
        return getBaseSymbol(group.children[0]);
    }
};

const kernAt = (table: [number[], number[]] | undefined, height: number) => {
    if (!table) {
        return 0;
    }
    const [heights, values] = table;
    let i = 0;
    while (i < heights.length && heights[i] <= height) {
        i++;
    }
    return values[i];
};

// OpenType MATH § MathKernInfo. The two corners are evaluated at both
// facing ink edges. Convert coordinates into each glyph's own em units,
// then return the smaller combined correction in base em.
export const scriptKern = (
    font: OpenTypeMathFont,
    base: SymbolNode,
    script: HtmlDomNode,
    sizeMultiplier: number,
    shiftUp: number,
    isSup: boolean,
): number => {
    const glyph = getBaseSymbol(script);
    if (!glyph?.hasClass("katex-ot") || !base.hasClass("katex-ot") || !font.kern) {
        return 0;
    }
    // Size declarations can change *either* glyph. Use the original ink
    // bounds because sizingGroup may already have rescaled the DOM node.
    const baseMetrics = font.glyphs[base.text];
    const scriptMetrics = font.glyphs[glyph.text];
    if (!baseMetrics || !scriptMetrics) {
        return 0; // A combined run has no single-glyph correction table.
    }
    const baseScale = base.maxFontSize / sizeMultiplier;
    const scale = glyph.maxFontSize / sizeMultiplier;
    const right = font.kern[base.text]?.[isSup ? "TopRight" : "BottomRight"];
    const left = font.kern[glyph.text]?.[isSup ? "BottomLeft" : "TopLeft"];
    const kern = (height: number) =>
        baseScale * kernAt(right, height / baseScale) +
        scale * kernAt(left, (height - shiftUp) / scale);

    const baseEdge = baseScale * (isSup ? baseMetrics[1] : -baseMetrics[0]);
    const scriptEdge = isSup ? -scriptMetrics[0] : scriptMetrics[1];
    return Math.min(kern(baseEdge), kern(shiftUp + scale * scriptEdge));
};
