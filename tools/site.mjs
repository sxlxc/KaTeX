// Make a static site with paths relative to its own index.html, including
// when GitHub Pages serves it at /KaTeX/ rather than the domain root.
import {copyFileSync, cpSync, mkdirSync, readFileSync, readdirSync,
    rmSync, writeFileSync} from "node:fs";

const src = "examples/review/";
const out = "build/review/";
const read = path => readFileSync(path, "utf8");
const write = (file, data) => writeFileSync(out + file, data);
const names = ["fira", "lete", "stix", "latinmodern", "libertinus", "garamond"];
const profiles = names.map(key => {
    const url = "math/" + key + ".json";
    const {family} = JSON.parse(read(src + url));
    if (!/^[A-Za-z][A-Za-z0-9 _-]*$/.test(family)) {throw Error("Invalid family in " + url);}
    return {family, url};
});
const styles = ["katex.min.css", "math.css", "style.css"];
const scripts = ["katex.min.js", "profiles.js", "reading.js", "display.js", "app.js"];

rmSync(out, {recursive: true, force: true});
mkdirSync(out + "fonts", {recursive: true});
mkdirSync(out + "math");
for (const file of ["reading.js", "display.js", "app.js", "style.css"]) {
    copyFileSync(src + file, out + file);
}
for (const key of names) {
    for (const ext of [".woff2", ".json"]) {
        const file = "math/" + key + ext;
        copyFileSync(src + file, out + file);
    }
}
for (const folder of ["licenses", "math/licenses"]) {
    cpSync(src + folder, out + folder, {recursive: true, filter: p => !p.endsWith(".DS_Store")});
}
copyFileSync("dist/katex.min.js", out + "katex.min.js");
for (const face of readdirSync("dist/fonts").filter(file => file.endsWith(".woff2"))) {
    copyFileSync("dist/fonts/" + face, out + "fonts/" + face);
}
const css = read("dist/katex.min.css").replace(
    /src:url\(([^)]*\.woff2)\)[^}]+/g, 'src:url($1) format("woff2")');
write("katex.min.css", css);
write("math.css", profiles.map(({family}, i) =>
    '@font-face{font-family:"' + family + '";src:url("math/' + names[i] +
    '.woff2") format("woff2");font-display:swap}').join("\n") + "\n");
write("profiles.js", "const profiles = " + JSON.stringify(profiles, null, 2) + ";\n");
write("index.html", read(src + "index.html")
    .replace("<!-- STYLES -->", styles.map(file =>
        '<link rel="stylesheet" href="./' + file + '">').join("\n  "))
    .replace("<!-- SCRIPTS -->", scripts.map(file =>
        '<script src="./' + file + '"></script>').join("\n  "))
    .replace("<!-- NOTICES -->",
        '<p class="hint"><a href="./licenses/katex.txt">KaTeX license</a> · ' +
        '<a href="./math/licenses/NOTICE.txt">Math font sources and licenses</a></p>'));
write(".nojekyll", "");
console.log("Built " + out + "index.html");
