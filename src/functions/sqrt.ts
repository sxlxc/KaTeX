import defineFunction from "../defineFunction";
import {makeLineSpan, makeSpan, makeVList, wrapFragment} from "../buildCommon";
import {stretchGlyph} from "../mathStretch";
import {MathNode} from "../mathMLTree";
import {makeSqrtImage} from "../delimiter";
import Style from "../Style";
import {makeEm} from "../units";

import * as html from "../buildHTML";
import * as mml from "../buildMathML";

import type Options from "../Options";
import type {HtmlDomNode} from "../domTree";
import type {ParseNode} from "../types/nodes";

function mathRadical(
    inner: HtmlDomNode,
    index: ParseNode<"sqrt">["index"],
    options: Options,
) {
    const math = options.mathFont?.constants;
    if (!math) {
        return null;
    }
    const rule = makeLineSpan("katex-hline", options, math.RadicalRuleThickness);
    let gap = options.style.size === Style.DISPLAY.size ?
        math.RadicalDisplayStyleVerticalGap : math.RadicalVerticalGap;
    const target = inner.height + inner.depth + gap + rule.height;
    const surd = stretchGlyph("√", target, "vertical", options, true);
    if (!surd) {
        // A partial MATH font may have only a fixed-size radical.
        return null;
    }

    // Distribute excess ink above and below the radicand. The top edge
    // of the radical joins the top edge of the independently drawn rule.
    const extent = surd.height + surd.depth;
    gap += Math.max(0, extent - target) / 2;
    const top = inner.height + gap + rule.height;
    const sign = makeSpan(["math-radical"], [surd], options, {
        position: "relative",
        top: makeEm(surd.height - top),
    });
    sign.height = top;
    sign.depth = extent - top;
    const body = makeVList({
        positionType: "firstBaseline",
        children: [
            {type: "elem", elem: inner},
            {type: "kern", size: gap},
            {type: "elem", elem: rule},
            {type: "kern", size: math.RadicalExtraAscender},
        ],
    }, options);
    const parts = [sign, body];
    if (index) {
        const degree = html.buildGroup(index,
            options.havingStyle(Style.SCRIPTSCRIPT), options);
        const raise = extent * math.RadicalDegreeBottomRaisePercent - sign.depth;
        const degreeBox = makeVList({
            positionType: "shift",
            positionData: -raise - degree.depth,
            children: [{type: "elem", elem: degree}],
        }, options);
        degreeBox.style.marginLeft = makeEm(math.RadicalKernBeforeDegree);
        degreeBox.style.marginRight = makeEm(math.RadicalKernAfterDegree);
        parts.unshift(degreeBox);
    }
    return makeSpan(["mord", "sqrt"], parts, options);
}

defineFunction({
    type: "sqrt",
    names: ["\\sqrt"],
    numArgs: 1,
    numOptionalArgs: 1,

    handler({parser}, args, optArgs) {
        const index = optArgs[0];
        const body = args[0];
        return {
            type: "sqrt",
            mode: parser.mode,
            body,
            index,
        };
    },

    htmlBuilder(group, options) {
        // Square roots are handled in the TeXbook pg. 443, Rule 11.

        // First, we do the same steps as in overline to build the inner group
        // and line
        let inner = html.buildGroup(group.body, options.havingCrampedStyle());
        if (inner.height === 0) {
            // Render a small surd.
            inner.height = options.fontMetrics().xHeight;
        }

        // Some groups can return document fragments.  Handle those by wrapping
        // them in a span.
        inner = wrapFragment(inner, options);
        const custom = mathRadical(inner, group.index, options);
        if (custom) {
            return custom;
        }

        // Calculate the minimum size for the \surd delimiter
        const metrics = options.fontMetrics();
        const theta = metrics.defaultRuleThickness;

        let phi = theta;
        if (options.style.id < Style.TEXT.id) {
            phi = options.fontMetrics().xHeight;
        }

        // Calculate the clearance between the body and line
        let lineClearance = theta + phi / 4;

        const minDelimiterHeight = (inner.height + inner.depth +
            lineClearance + theta);

        // Create a sqrt SVG of the required minimum size
        const {span: img, ruleWidth, advanceWidth} =
            makeSqrtImage(minDelimiterHeight, options);

        const delimDepth = img.height - ruleWidth;

        // Adjust the clearance based on the delimiter size
        if (delimDepth > inner.height + inner.depth + lineClearance) {
            lineClearance =
                (lineClearance + delimDepth - inner.height - inner.depth) / 2;
        }

        // Shift the sqrt image
        const imgShift = img.height - inner.height - lineClearance - ruleWidth;

        inner.style.paddingLeft = makeEm(advanceWidth);

        // Overlay the image and the argument.
        const body = makeVList({
            positionType: "firstBaseline",
            children: [
                {type: "elem", elem: inner, wrapperClasses: ["svg-align"]},
                {type: "kern", size: -(inner.height + imgShift)},
                {type: "elem", elem: img},
                {type: "kern", size: ruleWidth},
            ],
        }, options);

        if (!group.index) {
            return makeSpan(["mord", "sqrt"], [body], options);
        } else {
            // Handle the optional root index

            // The index is always in scriptscript style
            const newOptions = options.havingStyle(Style.SCRIPTSCRIPT);
            const rootm = html.buildGroup(group.index, newOptions, options);

            // The amount the index is shifted by. This is taken from the TeX
            // source, in the definition of `\r@@t`.
            const toShift = 0.6 * (body.height - body.depth);

            // Build a VList with the superscript shifted up correctly
            const rootVList = makeVList({
                positionType: "shift",
                positionData: -toShift,
                children: [{type: "elem", elem: rootm}],
            }, options);
            // Add a class surrounding it so we can add on the appropriate
            // kerning
            const rootVListWrap = makeSpan(["katex-root"], [rootVList]);

            return makeSpan(["mord", "sqrt"],
                [rootVListWrap, body], options);
        }
    },
    mathmlBuilder(group, options) {
        const {body, index} = group;
        return index ?
            new MathNode(
                "mroot", [
                    mml.buildGroup(body, options),
                    mml.buildGroup(index, options),
                ]) :
            new MathNode(
                "msqrt", [mml.buildGroup(body, options)]);
    },
});
