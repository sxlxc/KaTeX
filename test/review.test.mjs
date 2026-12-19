import assert from "node:assert/strict";
import test from "node:test";
import {JSDOM, VirtualConsole} from "jsdom";
import {defaultProfiles, reviewHtml} from "../tools/review.mjs";

test("offline proof sheet renders all examples and updates just the selected face", t => {
    const errors = [];
    const virtualConsole = new VirtualConsole();
    virtualConsole.on("jsdomError", error => errors.push(error.message));
    const paths = defaultProfiles();
    const {window} = new JSDOM(reviewHtml(paths), {runScripts: "dangerously", virtualConsole});
    t.after(() => window.close());
    const {document} = window;
    const $ = s => document.querySelector(s);
    const count = s => document.querySelectorAll(s).length;
    const change = (node, event = "input") =>
        node.dispatchEvent(new window.Event(event, {bubbles: true}));
    assert.deepEqual(errors, []);
    assert.equal(count('script[src], link[href]:not([href^="data:"])'), 0);
    const css = $("style").textContent;
    assert.ok(!/url\(["']?(?!data:)[^"')\s][^)]*\.(woff2?|otf|ttf)/.test(css));
    assert.equal(css.match(/data:font\/woff2;/g).length, 20);
    assert.equal(count("article"), 20);
    assert.equal(count("#reading option"), 10);
    assert.equal(count("#display option"), 10);
    for (const option of $("#index").options) {
        assert.ok($("#" + option.value + " .katex"));
    }
    for (const language of ["en", "zh-Hans", "zh-Hant", "ja", "ko"]) {
        assert.ok($('.paper[lang="' + language + '"] .katex'));
    }
    // The inline fraction on the last line of example 02 extends beyond
    // its line box in Firefox and WebKit. Only the page should scroll vertically.
    const fraction = $("#random-cut .paper p:first-child .mfrac");
    assert.equal(window.getComputedStyle(fraction.closest("p")).overflowY, "visible");
    const display = window.getComputedStyle($("#random-cut .paper .display"));
    assert.equal(display.overflowX, "auto");
    assert.equal(display.overflowY, "hidden");
    const a = $("#font-a");
    const b = $("#font-b");
    const other = $(".paper:last-child .katex");
    const style = $("#proofs").style;
    const initialEnglish = style.getPropertyValue("--english-a");
    const initialCJK = style.getPropertyValue("--cjk-b");
    $("#english-b").value = "sans";
    change($("#english-b"), "change");
    $("#cjk-a").value = "hanSerif";
    change($("#cjk-a"), "change");
    assert.match(style.getPropertyValue("--english-b"), /system-ui/);
    assert.match(style.getPropertyValue("--cjk-a"), /Source Han Serif/);
    assert.equal(style.getPropertyValue("--english-a"), initialEnglish);
    assert.equal(style.getPropertyValue("--cjk-b"), initialCJK);
    assert.equal($(".paper:last-child .katex"), other);
    assert.equal(a.length, paths.length + 1);
    assert.equal(count(".paper:first-child .katex"), 92);
    assert.equal(count(".paper:last-child .katex"), 92);
    $("#customize").click();
    if ($("[data-fallback]")) {
        $("#matches button").click();
        assert.equal($("#inspect").checked, true);
        assert.ok($("#" + $("#index").value + " [data-fallback]"));
        $("#inspect").click();
    } else {
        assert.equal(count("#matches button"), 0);
        $("#customize").click();
    }
    for (const option of a.options) {
        a.value = option.value;
        change(a, "change");
        assert.equal($(".paper:last-child .katex"), other);
        assert.equal(count(".katex-error"), 0);
        assert.equal(count(".paper:first-child .katex"), 92);
        assert.ok($(".paper").getAttribute("aria-label").endsWith(a.value));
        if (a.value === "KaTeX default") {
            assert.equal(count(".paper:first-child .katex-ot"), 0);
        } else {
            assert.ok($(".paper:first-child .katex-ot").style.fontFamily.includes(a.value));
        }
    }
    b.selectedIndex = 0;
    change(b, "change");
    assert.notEqual($(".paper:last-child .katex"), other);
    $("#single").click();
    assert.ok(document.body.classList.contains("single"));
    $("#compare").click();
    assert.equal($("#compare").getAttribute("aria-pressed"), "true");
    $("#larger").click();
    assert.equal($("#size").value, "19 px");
    $("#customize").click();
    $("#scale").value = 125;
    change($("#scale"));
    assert.equal($("#proofs").style.getPropertyValue("--math-size"), "125%");
    $("#inspect").click();
    assert.ok($("#proofs").classList.contains("inspect"));
    $("#reset").click();
    assert.equal(style.getPropertyValue("--english-b"), initialEnglish);
    assert.equal(style.getPropertyValue("--cjk-a"), initialCJK);
    assert.equal($("#size").value, "18 px");
    assert.equal($("#inspect").checked, false);

    $(".edit").click();
    const input = $("textarea");
    const original = input.value;
    assert.equal($(".editor").hidden, false);
    input.value = "<img src=x> and $x+1$ cost \\$5.\n\n$$y^2$$";
    change(input);
    assert.equal(count("article:first-child img"), 0);
    assert.equal(count("article:first-child .katex"), 4);
    assert.equal(count("article:first-child .katex-display"), 2);
    assert.match($(".paper p").textContent, /cost \$5/);
    input.value = "$x^{$";
    change(input);
    assert.equal(count(".katex-error"), 2);
    $(".restore").click();
    assert.equal(input.value, original);
    assert.equal(count(".katex"), 184);
    assert.deepEqual(errors, []);
});

test("a comparison link opens the requested pair and example", t => {
    const paths = defaultProfiles().slice(0, 1);
    const {window} = new JSDOM(reviewHtml(paths), {
        runScripts: "dangerously",
        url: "https://example.test/katex?font-a=KaTeX+default&font-b=unavailable#least-squares",
    });
    t.after(() => window.close());
    const {document} = window;
    assert.equal(document.querySelector("#index").value, "least-squares");
    assert.equal(document.querySelector("#font-a").value, "KaTeX default");
    assert.equal(document.querySelector("#font-b").selectedIndex, paths.length);
    assert.equal(document.querySelector("#least-squares .paper:first-child .katex-ot"), null);
});
