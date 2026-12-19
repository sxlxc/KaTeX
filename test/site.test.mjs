import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {setImmediate} from "node:timers/promises";
import {JSDOM, requestInterceptor, VirtualConsole} from "jsdom";

const base = "https://example.github.io/KaTeX/";
function asset(url) {
    assert.ok(url.startsWith(base), url);
    return readFileSync(new URL("../build/review/" + url.slice(base.length), import.meta.url));
}

test("Pages loads selected math profiles and ignores superseded requests", async t => {
    const errors = [];
    const virtualConsole = new VirtualConsole();
    virtualConsole.on("jsdomError", error => errors.push(error.message));
    const requests = [];
    const slow = Promise.withResolvers();
    const outlines = Promise.withResolvers();
    const {window} = new JSDOM(asset(base + "index.html"), {
        url: base + "#random-cut",
        runScripts: "dangerously",
        virtualConsole,
        resources: {interceptors: [requestInterceptor(({url}) => {
            const type = url.endsWith(".css") ? "text/css" : "text/javascript";
            return new Response(asset(url), {headers: {"Content-Type": type}});
        })]},
        beforeParse(window) {
            Object.defineProperty(window.document, "fonts", {value: {
                ready: Promise.resolve(),
                load: async font => font.includes("Libertinus") ? outlines.promise : [{}],
            }});
            window.fetch = async path => {
                const url = new URL(path, window.location).href;
                requests.push(url.slice(base.length));
                if (url.endsWith("/stix.json")) {await slow.promise;}
                if (url.endsWith("/garamond.json")) {return new Response(null, {status: 404});}
                return new Response(asset(url));
            };
        },
    });
    t.after(() => window.close());
    await new Promise(resolve => window.addEventListener("load", resolve, {once: true}));
    await setImmediate();
    assert.deepEqual(errors, []);
    assert.deepEqual(requests.sort(), ["math/fira.json", "math/lete.json"]);
    const $ = selector => window.document.querySelector(selector);
    assert.equal($("#index").value, "random-cut");
    const a = $("#font-a");
    function select(name) {
        a.value = name;
        a.dispatchEvent(new window.Event("change"));
    }
    const family = () => $(".paper:first-child .katex-ot").style.fontFamily;
    assert.match(family(), /Fira Math/);
    select("STIX Two Math");
    select("Lete Sans Math");
    await setImmediate();
    assert.match(family(), /Lete Sans Math/);
    slow.resolve();
    await setImmediate();
    assert.match(family(), /Lete Sans Math/);
    assert.deepEqual(requests, ["math/fira.json", "math/lete.json", "math/stix.json"]);

    select("Libertinus Math");
    await setImmediate();
    assert.equal(a.getAttribute("aria-busy"), "true");
    assert.match(family(), /Lete Sans Math/);
    outlines.resolve([{}]);
    await setImmediate();
    assert.equal(a.hasAttribute("aria-busy"), false);
    assert.match(family(), /Libertinus Math/);

    select("Garamond Math");
    await setImmediate();
    assert.equal(a.value, "KaTeX default");
    assert.match($(".face .warning").textContent, /Could not load Garamond Math/);
    assert.equal($(".paper:first-child .katex-ot"), null);
    assert.ok($(".paper:last-child .katex-ot"));
    assert.deepEqual(errors, []);
});
