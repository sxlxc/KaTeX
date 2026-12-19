// All math is rendered by the local fork. Text and editable input stay local.
(() => {
    const $ = selector => document.querySelector(selector);
    const languages = {
        en: "English", "zh-Hans": "简体中文", "zh-Hant": "繁體中文", ja: "日本語", ko: "한국어",
    };
    const faces = {
        fira: '"Fira Sans", FiraGO, sans-serif',
        lato: 'Lato, sans-serif',
        georgia: "Georgia, serif",
        times: '"Times New Roman", Times, serif',
        palatino: 'Palatino, "Palatino Linotype", serif',
        serif: "serif",
        sans: "system-ui, sans-serif",
        hanSerif: '"Source Han Serif", "Source Han Serif SC", "Noto Serif CJK SC", serif',
        hanSans: '"Source Han Sans", "Source Han Sans SC", "Noto Sans CJK SC", sans-serif',
    };
    const scroller = $("#scroll");
    const samples = [...readingSamples, ...displaySamples];
    const index = $("#index");
    const initialFonts = new URLSearchParams(location.search);
    const picks = ["a", "b"].map(id => {
        const face = $("#column").content.firstElementChild.cloneNode(true);
        const letter = id.toUpperCase();
        face.setAttribute("aria-label", "Column " + letter);
        for (const select of face.querySelectorAll("select")) {
            select.id = select.name + "-" + id;
            const title = select.parentElement.querySelector("span");
            select.setAttribute("aria-label", title.textContent + " font " + letter);
            if (select.name === "font") {title.textContent = letter + " · Math";}
        }
        $("#columns").append(face);
        $("#metrics").append(document.createElement("p"));
        return face.querySelector('[name="font"]');
    });
    const textPicks = document.querySelectorAll(".face select:not([name=font])");
    const nameOf = font => font?.family ?? "KaTeX default";
    const current = [];
    const selected = col => current[col];
    const loading = new Map();
    const number = index => String(index + 1).padStart(2, "0");
    const label = col => (col === 0 ? "A" : "B") + " · " + nameOf(selected(col));
    let size = 18;
    let active;

    // The offline sheet embeds whole profiles. The site only fetches the
    // requested pairs, sharing a request if both columns choose the same face.
    async function loadProfile(entry) {
        // Keep the current comparison in place until the new outlines and
        // metrics are both ready. Otherwise a slow font can show fallback
        // glyphs laid out with the new font's dimensions.
        const [response, faces] = await Promise.all([
            fetch(entry.url),
            document.fonts?.load('24px "' + entry.family + '"'),
        ]);
        if (!response.ok || faces?.length === 0) {throw Error("Missing font assets");}
        const profile = await response.json();
        if (profile.family !== entry.family || !profile.constants) {
            throw Error("Invalid profile");
        }
        return profile;
    }

    function selectFont(pick, col) {
        const entry = profiles[pick.selectedIndex];
        const warning = pick.closest(".face").querySelector(".warning");
        function apply(font) {
            current[col] = font;
            pick.removeAttribute("aria-busy");
            showMetrics(pick, col);
            if (active) {
                keepPlace(() => rows.forEach(row => draw(row, col)));
                if (!$("#typography").hidden) {findFallbacks();}
            }
        }
        if (!entry?.url) {
            apply(entry);
            return;
        }
        pick.setAttribute("aria-busy", "true");
        warning.textContent = "Loading " + entry.family + "…";
        if (!loading.has(entry)) {
            loading.set(entry, loadProfile(entry).catch(error => {
                loading.delete(entry);
                throw error;
            }));
        }
        const stillSelected = () => profiles[pick.selectedIndex] === entry;
        return loading.get(entry).then(font => {
            if (stillSelected()) {apply(font);}
        }, () => {
            if (!stillSelected()) {return;}
            pick.selectedIndex = profiles.length;
            apply(undefined);
            warning.textContent = "Could not load " + entry.family + ". Using KaTeX default.";
        });
    }

    function showMetrics(pick, col) {
        const font = selected(col);
        const warning = pick.closest(".face").querySelector(".warning");
        warning.textContent = "";
        const note = $("#metrics").children[col];
        note.textContent = label(col) + " · ";
        if (!font) {
            note.textContent += "Computer Modern";
            return;
        }
        const c = font.constants;
        note.textContent += "Axis " + c.AxisHeight + " em  ·  Rule " +
            c.FractionRuleThickness + " em  ·  Scripts " +
            Math.round(100 * c.ScriptPercentScaleDown) + "% / " +
            Math.round(100 * c.ScriptScriptPercentScaleDown) + "%";
        if (document.fonts && !profiles[pick.selectedIndex].url) {
            const warn = () => {
                if (font !== selected(col) || pick.hasAttribute("aria-busy")) {return;}
                warning.textContent = "Font failed to load. Check this comparison.";
            };
            document.fonts.load('24px "' + font.family + '"').then(loaded => {
                if (!loaded.length) {warn();}
            }, warn);
        }
    }

    // Restrict the diagnostic to the visual tree. Keep the parallel MathML intact.
    function markFallbacks(output) {
        for (const el of output.querySelectorAll(".katex-html span, .katex-html svg")) {
            if (el.matches(".katex-ot, .vlist-s")) {continue;}
            if (el.matches("svg")) {
                el.dataset.fallback = "SVG";
            } else if (!el.childElementCount && el.textContent.replaceAll("\u200b", "").trim()) {
                el.dataset.fallback = el.matches(".katex-math-fallback") ? "System" : "KaTeX";
            }
        }
    }

    function math(tex, displayMode, mathFont) {
        const node = document.createElement(displayMode ? "div" : "span");
        if (displayMode) {node.className = "display";}
        katex.render(tex, node, {
            mathFont, displayMode, throwOnError: false, trust: false, maxSize: 20,
        });
        return node;
    }

    // A blank line starts a paragraph. Preserve line breaks inside display math.
    function draw(row, col) {
        const paper = row.papers[col];
        const font = selected(col);
        const blocks = document.createDocumentFragment();
        const parts = row.input.value.split(/(\$\$[\s\S]*?\$\$)/);
        for (const [i, part] of parts.entries()) {
            if (i % 2) {
                blocks.append(math(part.slice(2, -2).trim(), true, font));
                continue;
            }
            for (const text of part.trim().split(/\n\s*\n/)) {
                if (!text) {continue;}
                const p = document.createElement("p");
                let start = 0;
                for (const match of text.matchAll(/\\\$|\$((?:\\.|[^$\\\n])+)\$/g)) {
                    p.append(text.slice(start, match.index),
                        match[1] ? math(match[1], false, font) : "$");
                    start = match.index + match[0].length;
                }
                p.append(text.slice(start));
                blocks.append(p);
            }
        }
        paper.style.setProperty("--blocks", Math.max(1, blocks.childElementCount));
        paper.setAttribute("aria-label", label(col));
        paper.replaceChildren(blocks);
        if (font) {markFallbacks(paper);}
    }

    function makeRow(sample, i) {
        const article = $("#example").content.firstElementChild.cloneNode(true);
        const find = selector => article.querySelector(selector);
        const reading = i < readingSamples.length;
        article.id = sample.id;
        find("h2").textContent = sample.title;
        find(".number").textContent = number(i);
        find(".language").textContent = reading ? languages[sample.lang] : "Display math";
        find(".language").lang = sample.lang;
        $(reading ? "#reading" : "#display").append(
            new Option(number(i) + "   " + sample.title, sample.id));

        const input = find("textarea");
        const editor = find(".editor");
        const edit = find(".edit");
        input.value = sample.source;
        input.lang = sample.lang;
        input.setAttribute("aria-label", sample.title + " source");
        editor.id = sample.id + "-editor";
        edit.setAttribute("aria-controls", editor.id);
        const papers = [...article.querySelectorAll(".paper")];
        const row = {article, input, papers, sample};
        const update = () => papers.forEach((_, col) => draw(row, col));
        papers.forEach(paper => {
            paper.lang = sample.lang;
            paper.setAttribute("role", "group");
        });
        input.addEventListener("input", update);
        find(".restore").onclick = () => {
            input.value = sample.source;
            update();
            input.focus();
        };
        function toggleEditor() {
            editor.hidden = !editor.hidden;
            const action = editor.hidden ? "Edit source" : "Done";
            edit.setAttribute("aria-expanded", String(!editor.hidden));
            edit.setAttribute("aria-label", action + " · " + sample.title);
            edit.querySelector("span").textContent = action;
            (editor.hidden ? edit : input).focus({preventScroll: true});
        }
        edit.setAttribute("aria-label", "Edit source · " + sample.title);
        edit.onclick = toggleEditor;
        input.onkeydown = event => {
            if (event.key === "Escape") {toggleEditor();}
        };
        update();
        $("#proofs").append(article);
        return row;
    }

    function activate(row) {
        if (active === row) {return;}
        active = row;
        index.value = row.article.id;
    }
    index.onchange = () => jump(rows[index.selectedIndex]);

    const offset = row =>
        row.article.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    function jump(row) {
        scroller.scrollTop += offset(row);
        activate(row);
    }
    function track() {
        if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2 &&
            scroller.scrollTop > 0) {
            activate(rows[rows.length - 1]);
            return;
        }
        activate(rows.find(row => offset(row) + row.article.offsetHeight > 55) || rows[0]);
    }

    // Hold the active heading in place even when the preceding pages reflow.
    function keepPlace(change) {
        if (!active) {return change();}
        const top = offset(active);
        change();
        scroller.scrollTop += offset(active) - top;
    }
    function setMode(single) {
        keepPlace(() => document.body.classList.toggle("single", single));
        $("#single").setAttribute("aria-pressed", String(single));
        $("#compare").setAttribute("aria-pressed", String(!single));
    }
    $("#single").onclick = () => setMode(true);
    $("#compare").onclick = () => setMode(false);

    // Count affected specimens, since a single span may contain several glyphs.
    function findFallbacks() {
        const matches = $("#matches");
        matches.replaceChildren();
        const columns = document.body.classList.contains("single") ? [0] : [0, 1];
        for (const row of rows) {
            const found = columns.filter(col => row.papers[col].querySelector("[data-fallback]"));
            if (!found.length) {continue;}
            const button = document.createElement("button");
            const letters = document.createElement("span");
            letters.textContent = found.map(col => col === 0 ? "A" : "B").join(" + ");
            button.append(row.sample.title, letters);
            button.title = "Highlight fallbacks in " + row.sample.title;
            button.onclick = () => {
                $("#inspect").checked = true;
                setType();
                setPanel(false);
                jump(row);
                scroller.focus({preventScroll: true});
            };
            matches.append(button);
        }
        if (!matches.childElementCount) {
            matches.textContent = columns.some(selected) ?
                "No marked fallbacks in these specimens." :
                "Choose an OpenType math font to inspect fallbacks.";
        }
    }
    function setPanel(open) {
        if (open) {findFallbacks();}
        $("#typography").hidden = !open;
        $("#customize").setAttribute("aria-expanded", String(open));
    }
    $("#customize").onclick = () => {
        setPanel($("#typography").hidden);
    };
    document.addEventListener("pointerdown", event => {
        if (!event.target.closest(".settings")) {setPanel(false);}
    });
    document.addEventListener("focusin", event => {
        if (!event.target.closest(".settings")) {setPanel(false);}
    });
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") {return;}
        if (!$("#typography").hidden) {
            setPanel(false);
            $("#customize").focus();
        }
    });

    function setTextFaces() {
        const style = $("#proofs").style;
        for (const select of textPicks) {
            style.setProperty("--" + select.id, faces[select.value]);
        }
    }

    function setType() {
        const style = $("#proofs").style;
        style.setProperty("--size", size + "px");
        style.setProperty("--leading", $("#leading").value);
        style.setProperty("--math-size", $("#scale").value + "%");
        $("#size").value = size + " px";
        $("#smaller").disabled = size <= 12;
        $("#larger").disabled = size >= 36;
        $('output[for="leading"]').value = Number($("#leading").value).toFixed(2);
        $('output[for="scale"]').value = $("#scale").value + "%";
        $("#proofs").classList.toggle("inspect", $("#inspect").checked);
    }
    $("#smaller").onclick = () => { size--; keepPlace(setType); };
    $("#larger").onclick = () => { size++; keepPlace(setType); };
    $("#typography").oninput = () => keepPlace(setType);
    $("#reset").onclick = () => {
        size = 18;
        for (const select of textPicks) {
            select.selectedIndex = 0;
        }
        for (const range of document.querySelectorAll('input[type="range"]')) {
            range.value = range.defaultValue;
        }
        $("#inspect").checked = false;
        keepPlace(() => { setTextFaces(); setType(); });
    };

    for (const pick of textPicks) {
        pick.onchange = () => keepPlace(setTextFaces);
    }
    setTextFaces();
    const rows = [];
    const pending = picks.map((pick, col) => {
        for (const font of [...profiles, undefined]) {
            pick.add(new Option(nameOf(font), nameOf(font)));
        }
        pick.selectedIndex = Math.min(col, profiles.length);
        // Links to a specimen may select a particular pair of bundled faces.
        const requested = initialFonts.get(pick.id);
        if (requested && [...pick.options].some(option => option.value === requested)) {
            pick.value = requested;
        }
        pick.onchange = () => selectFont(pick, col);
        return selectFont(pick, col);
    });
    setType();
    function mount() {
        rows.push(...samples.map(makeRow));
        activate(rows[0]);
        scroller.addEventListener("scroll", track, {passive: true});
        const initial = rows.find(row => "#" + row.article.id === location.hash);
        if (initial) {
            jump(initial);
            document.fonts?.ready.then(() => {
                if (active === initial) {jump(initial);}
            });
        }
        if (!profiles.length) {setMode(true);}
    }
    if (pending.some(Boolean)) {
        Promise.all(pending).then(mount);
    } else {
        mount();
    }
})();
