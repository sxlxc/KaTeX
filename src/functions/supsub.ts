import {defineFunctionBuilders} from "../defineFunction";
import {makeSpan, makeVList} from "../buildCommon";
import {Span, SymbolNode, type HtmlDomNode} from "../domTree";
import {getBaseSymbol, scriptKern} from "./utils/mathKern";
import {isCharacterBox} from "../utils";
import {MathNode} from "../mathMLTree";
import {makeEm} from "../units";
import Style from "../Style";

import * as html from "../buildHTML";
import * as mml from "../buildMathML";
import * as accent from "./accent";
import * as horizBrace from "./horizBrace";
import * as op from "./op";
import * as operatorname from "./operatorname";

import type Options from "../Options";
import type {ParseNode} from "../types/nodes";
import type {HtmlBuilder} from "../defineFunction";
import type {MathNodeType} from "../mathMLTree";

/**
 * Sometimes, groups perform special rules when they have superscripts or
 * subscripts attached to them. This function lets the `supsub` group know that
 * Sometimes, groups perform special rules when they have superscripts or
 * its inner element should handle the superscripts and subscripts instead of
 * handling them itself.
 */
const htmlBuilderDelegate = function(
    group: ParseNode<"supsub">,
    options: Options,
// eslint-disable-next-line @typescript-eslint/no-explicit-any
): HtmlBuilder<any> | null | undefined {
    const base = group.base;
    if (!base) {
        return null;
    } else if (base.type === "op") {
        // Operators handle supsubs differently when they have limits
        // (e.g. `\displaystyle\sum_2^3`)
        const delegate = base.limits &&
            (options.style.size === Style.DISPLAY.size ||
            base.alwaysHandleSupSub);
        return delegate ? op.htmlBuilder : null;
    } else if (base.type === "operatorname") {
        const delegate = base.alwaysHandleSupSub &&
            (options.style.size === Style.DISPLAY.size || base.limits);
        return delegate ? operatorname.htmlBuilder : null;
    } else if (base.type === "accent") {
        return isCharacterBox(base.base) ? accent.htmlBuilder : null;
    } else if (base.type === "horizBrace") {
        const isSup = !group.sub;
        return isSup === base.isOver ? horizBrace.htmlBuilder : null;
    } else {
        return null;
    }
};

// Super scripts and subscripts, whose precise placement can depend on other
// functions that precede them.
defineFunctionBuilders({
    type: "supsub",
    htmlBuilder(group, options) {
        // Superscript and subscripts are handled in the TeXbook on page
        // 445-446, rules 18(a-f).

        // Here is where we defer to the inner group if it should handle
        // superscripts and subscripts itself.
        const builderDelegate = htmlBuilderDelegate(group, options);
        if (builderDelegate) {
            return builderDelegate(group, options);
        }

        const {base: valueBase, sup: valueSup, sub: valueSub} = group;
        const base = html.buildGroup(valueBase, options);
        let supm;
        let subm;

        const metrics = options.fontMetrics();
        const font = options.mathFont;
        const math = font?.constants;
        const glyph = font && getBaseSymbol(base);

        // Rule 18a. Extended shapes use the ink edge like a box. OpenType
        // specifies both baseline drops in the em of the base, while TeX
        // takes them from the smaller script font.
        const isCharBox = valueBase && isCharacterBox(valueBase) &&
            !(glyph && font?.extended?.[glyph.text]);
        let supShift = 0;
        let subShift = 0;
        if (valueSup) {
            const newOptions = options.havingStyle(options.style.sup());
            supm = html.buildGroup(valueSup, newOptions, options);
            if (!isCharBox) {
                supShift = base.height - (math?.SuperscriptBaselineDropMax ??
                    newOptions.fontMetrics().supDrop *
                    newOptions.sizeMultiplier / options.sizeMultiplier);
            }
        }

        if (valueSub) {
            const newOptions = options.havingStyle(options.style.sub());
            subm = html.buildGroup(valueSub, newOptions, options);
            if (!isCharBox) {
                subShift = base.depth + (math?.SubscriptBaselineDropMin ??
                    newOptions.fontMetrics().subDrop *
                    newOptions.sizeMultiplier / options.sizeMultiplier);
            }
        }

        if (supm) {
            // Rule 18c, d
            const minShift = math
                ? (options.style.cramped ? math.SuperscriptShiftUpCramped
                    : math.SuperscriptShiftUp)
                : (options.style === Style.DISPLAY ? metrics.sup1
                    : options.style.cramped ? metrics.sup3 : metrics.sup2);
            supShift = Math.max(supShift, minShift,
                supm.depth + (math?.SuperscriptBottomMin ?? 0.25 * metrics.xHeight));
        }

        if (subm) {
            // Rule 18b
            if (math || !supm) {
                subShift = Math.max(subShift, math?.SubscriptShiftDown ?? metrics.sub1,
                    subm.height - (math?.SubscriptTopMax ?? 0.8 * metrics.xHeight));
            } else {
                subShift = Math.max(subShift, metrics.sub2);
            }
        }

        if (supm && subm) {
            // Rule 18e. For MATH, raise the superscript up to the prescribed
            // maximum, then lower the subscript by any remaining shortfall.
            const gap = (supShift - supm.depth) - (subm.height - subShift);
            const minGap = math?.SubSuperscriptGapMin ?? 4 * metrics.defaultRuleThickness;
            if (gap < minGap) {
                const bottom = math?.SuperscriptBottomMaxWithSubscript ??
                    0.8 * metrics.xHeight;
                let rise = Math.max(0, bottom - (supShift - supm.depth));
                if (math) {
                    rise = Math.min(rise, minGap - gap);
                }
                subShift = minGap - (supShift - supm.depth) + subm.height - rise;
                supShift += rise;
            }
        }

        const multiplier = options.sizeMultiplier;
        const marginRight = makeEm(math?.SpaceAfterScript ??
            (0.5 / metrics.ptPerEm) / multiplier);
        let subMargin = null;
        let supMargin = null;
        if (subm) {
            // Undo the italic correction for subscripts. An oval integral
            // carries its italic correction on a wrapper instead of a symbol.
            const isOiint = valueBase && valueBase.type === "op" &&
                (valueBase.name === "\\oiint" || valueBase.name === "\\oiiint");
            if (glyph || base instanceof SymbolNode || isOiint ||
                (font && base.hasClass("op-symbol"))) {
                let correction = (base as SymbolNode | Span<HtmlDomNode>).italic ?? 0;
                if (font && glyph) {
                    // Large operators keep their correction in the font:
                    // unlike letters, their advance already includes it.
                    const italic = glyph.hasClass("op-symbol") && glyph.hasClass("katex-ot")
                        ? font.glyphs[glyph.text]?.[2] ?? 0 : glyph.italic;
                    correction = italic * glyph.maxFontSize / multiplier;
                }
                const kern = font?.kern && glyph
                    ? scriptKern(font, glyph, subm, multiplier, -subShift, false) : 0;
                subMargin = makeEm(kern - correction);
            }
        }
        if (supm && font?.kern && glyph) {
            const kern = scriptKern(font, glyph, supm, multiplier, supShift, true);
            if (kern) {
                supMargin = makeEm(kern);
            }
        }

        if (!supm && !subm) {
            throw new Error("supsub must have either sup or sub.");
        }
        const children = [];
        if (subm) {
            children.push({type: "elem" as const, elem: subm, shift: subShift,
                marginLeft: subMargin, marginRight});
        }
        if (supm) {
            children.push({type: "elem" as const, elem: supm, shift: -supShift,
                marginLeft: supMargin, marginRight});
        }
        const supsub = makeVList({positionType: "individualShift", children}, options);

        // Wrap the supsub vlist in a span.msupsub to reset text-align.
        const mclass = html.getTypeOfDomTree(base, "right") || "mord";
        return makeSpan([mclass],
            [base, makeSpan(["msupsub"], [supsub])],
            options);
    },
    mathmlBuilder(group, options) {
        // Is the inner group a relevant horizontal brace?
        let isBrace = false;
        let isOver;
        let isSup;

        if (group.base && group.base.type === "horizBrace") {
            isSup = !!group.sup;
            if (isSup === group.base.isOver) {
                isBrace = true;
                isOver = group.base.isOver;
            }
        }

        if (group.base &&
            (group.base.type === "op" || group.base.type === "operatorname")) {
            group.base.parentIsSupSub = true;
        }

        const children = [mml.buildGroup(group.base, options)];

        if (group.sub) {
            children.push(mml.buildGroup(group.sub, options));
        }

        if (group.sup) {
            children.push(mml.buildGroup(group.sup, options));
        }

        let nodeType: MathNodeType;
        if (isBrace) {
            nodeType = (isOver ? "mover" : "munder");
        } else if (!group.sub) {
            const base = group.base;
            if (base && base.type === "op" && base.limits &&
                (options.style === Style.DISPLAY || base.alwaysHandleSupSub)) {
                nodeType = "mover";
            } else if (base && base.type === "operatorname" &&
                base.alwaysHandleSupSub &&
                (base.limits || options.style === Style.DISPLAY)) {
                nodeType = "mover";
            } else {
                nodeType = "msup";
            }
        } else if (!group.sup) {
            const base = group.base;
            if (base && base.type === "op" && base.limits &&
                (options.style === Style.DISPLAY || base.alwaysHandleSupSub)) {
                nodeType = "munder";
            } else if (base && base.type === "operatorname" &&
                base.alwaysHandleSupSub &&
                (base.limits || options.style === Style.DISPLAY)) {
                nodeType = "munder";
            } else {
                nodeType = "msub";
            }
        } else {
            const base = group.base;
            if (base && base.type === "op" && base.limits &&
                options.style === Style.DISPLAY) {
                nodeType = "munderover";
            } else if (base && base.type === "operatorname" &&
                base.alwaysHandleSupSub &&
                (options.style === Style.DISPLAY || base.limits)) {
                nodeType = "munderover";
            } else {
                nodeType = "msubsup";
            }
        }

        return new MathNode(nodeType, children);
    },
});
