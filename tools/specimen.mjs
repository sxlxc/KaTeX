// Embed JSON as a local script instead of asking file:// pages to fetch it.
import {writeFileSync, copyFileSync} from "node:fs";
import {basename} from "node:path";
import {readProfile} from "./profileAssets.mjs";
const paths = process.argv.slice(2);
if (!paths.length) {throw new Error("Pass one or more paths to compiled .json profiles");}
const profiles = paths.map(readProfile);
copyFileSync("examples/specimen.html", "build/specimen.html");
writeFileSync("build/profiles.js",
    "const profiles = " + JSON.stringify(profiles.map(p => p.profile)) +
    ";\ndocument.head.appendChild(document.createElement('style')).textContent = " +
    JSON.stringify(profiles.map(p => p.css).join("\n")) + ";\n");
console.log("Open build/specimen.html to compare", paths.map(p => basename(p)).join(", "));
