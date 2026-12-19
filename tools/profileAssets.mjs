// A file:// page cannot reliably fetch sibling JSON or font files.
import {readFileSync} from "node:fs";

export function readProfile(path) {
    const profile = JSON.parse(readFileSync(path));
    const stem = path.replace(/\.json$/, "");
    const css = readFileSync(stem + ".css", "utf8");
    const ext = css.match(/\.(otf|ttf)"\)/)[1];
    const src = readFileSync(stem + "." + ext).toString("base64");
    return {profile, css: css.replace(/url\("[^"]+"\)/,
        'url("data:font/' + ext + ';base64,' + src + '")')};
}
