// Pack the renderer and selected local profiles into an offline proof sheet.
import {mkdirSync, existsSync, readFileSync, writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {readProfile} from "./profileAssets.mjs";

const read = path => readFileSync(path, "utf8");
const source = name => read("examples/review/" + name);

export function defaultProfiles() {
    const names = ["fira", "lete", "stix", "latinmodern", "libertinus", "garamond"];
    return names.map(name => "build/math/" + name + ".json").filter(existsSync);
}

export function reviewHtml(paths) {
    const fonts = paths.map(readProfile);
    const profiles = fonts.map(font => font.profile);
    if (new Set(profiles.map(p => p.family)).size !== profiles.length) {
        throw new Error("Use a different --family name for each math font");
    }

    // Include KaTeX's fallback faces even when both columns use MATH fonts.
    const katexCss = read("dist/katex.min.css").replace(
        /src:url\((fonts\/[^)]+\.woff2)\)[^}]+/g,
        (_, file) => 'src:url("data:font/woff2;base64,' +
            readFileSync("dist/" + file).toString("base64") + '") format("woff2")');
    const styles = [katexCss, ...fonts.map(font => font.css), source("style.css")];
    const scripts = [read("dist/katex.min.js"),
        "const profiles = " + JSON.stringify(profiles).replaceAll("<", "\\u003c") + ";",
        source("reading.js"), source("display.js"), source("app.js")];
    return source("index.html")
        .replace("<!-- STYLES -->", () => "<style>\n" + styles.join("\n") + "\n</style>")
        .replace("<!-- SCRIPTS -->", () => scripts.map(js =>
            "<script>\n" + js.replace(/<\/script/gi, "<\\/script") + "\n</script>").join("\n"));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const paths = process.argv.length > 2 ? process.argv.slice(2) : defaultProfiles();
    if (!paths.length) {
        console.warn("Only KaTeX default is available. See OPENTYPE.md to compile more fonts.");
    }
    mkdirSync("build", {recursive: true});
    writeFileSync("build/review.html", reviewHtml(paths));
    console.log("Open build/review.html with", paths.length + 1, "math font choices.");
}
