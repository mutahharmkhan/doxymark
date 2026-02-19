# Plan Comparison & Research Findings

## 1. Comparison: Our Architecture vs. LVGL Planning Docs

### Full Alignment (no changes needed)

- **Core pipeline is identical**: C headers → Doxygen XML → TypeScript CLI → .md/.mdx + api-index.json
- **All 6 member types covered**: functions, enums, structs, macros, typedefs, variables (LVGL plan missed variables — we have more)
- **All 3 "tricky parts" addressed**: param cross-referencing, mixed-content type refs, struct inlining via `<innerclass>`
- **Description-to-markdown covers all ~20 XML element types**
- **api-index.json supports all use cases**: ApiLink resolution, guide page cross-refs, symbol deletion detection (consumer-side)
- **One runtime dependency**: `fast-xml-parser`
- **One page per header file**
- **Open-source strategy matches**: Phases 1+2 = npm package, Phase 3 = preset

### Where Our Architecture Is Strictly Better

1. **TemplateSet interface** — LVGL plan said "configurable later." We make it configurable from day one.
2. **Cross-references stored as structured objects**, not pre-formatted strings. Same IR works for plain markdown, `<ApiLink>`, Docusaurus links, etc.
3. **`--dump-ir` flag** — enables debugging and external tooling. Not in LVGL plan.
4. **`--dry-run` flag** — safe CI testing.
5. **Richer api-index.json** — includes `kind`, `meta` block, separated `path`/`anchor`. Enables filtering by type, staleness detection.
6. **`DoxygenVariable` as first-class member** — LVGL plan omitted global variables.
7. **Granular function metadata** — `notes`, `warnings`, `since`, `deprecated`, `seeAlso` as separate IR fields, not buried in description text.

### One Minor Conflict: api-index.json Format

LVGL plan uses flat pre-computed URLs:
```json
{ "lv_obj_create": "/api/core/lv_obj_h#lv_obj_create" }
```
Our plan uses structured relative paths:
```json
{ "symbols": { "lv_obj_create": { "path": "core/lv_obj_h", "anchor": "lv_obj_create", "kind": "function" } } }
```
**Our format is better** (framework-agnostic, filterable by kind), but the `<ApiLink>` component needs to construct URLs from parts + a configured prefix rather than using pre-computed paths. Trivial consumer-side change.

### Gaps (intentional — out of scope for this tool)

These are LVGL project tasks, not `doxygen-to-mdx` tool tasks:

| Gap | What It Is | Where It Lives |
|-----|-----------|---------------|
| Guide page conversion (Pipeline 2) | ~400 RST→MDX pages via turndown | Separate conversion script |
| WASM examples (`<LvglExample>`) | Iframe component for live demos | Fumadocs app |
| Sidebar generation (`meta.json`) | Page ordering for Fumadocs | Conversion script output |
| CI/CD workflow | GitHub Actions for auto-rebuild | `.github/workflows/` |
| Version strategy | Old versions on Sphinx, new on Fumadocs | Fumadocs app routing |
| Link validation | Crawl pages, check broken links | Separate CI step |

### Effort Estimate Adjustment

LVGL plan estimated tool at ~10-11 days. Our plan estimates ~16-17 days. The +6 days are from:
- IR type definition (0.5d)
- TemplateSet interface design (0.5d)
- Fumadocs preset as separate phase (2d)
- More realistic parser testing time

Full LVGL project rebaselined: ~17d tool + ~7d guide conversion + ~6d integration = ~30 working days.

---

## 2. Lessons from Moxygen (262 stars, effectively dead since 2022)

### What it is
Node.js Doxygen XML → Markdown converter. ~700 lines of code. Uses `xml2js` for parsing and Handlebars for templates.

### Architecture mistakes we must avoid

1. **Pre-rendered Markdown in the data model.** Moxygen stores `member.proto` and `member.briefdescription` as Markdown strings computed during parsing. This kills format flexibility — you can't output JSON, or use a different template style, because the data is already opinionated.

2. **Parsing and rendering coupled in one function.** `parser.js` contains a ~200-line `toMarkdown()` switch statement that does XML parsing AND Markdown generation. Impossible to extend cleanly.

3. **Hardcoded language.** Code blocks are always `cpp`. Only one template directory `templates/cpp/`. No language detection.

4. **Missing `simplesect` kinds.** Only `attention`, `return`, `see` are handled. `note`, `warning`, `deprecated`, `since`, `author`, `version`, `remark`, `todo` all hit `console.assert('not supported')`. This is exactly what real projects need.

5. **OOM on large codebases.** `xml2js` loads entire XML documents into memory. LVGL has ~574 compound files — this matters.

6. **No test suite.** Zero unit tests. Only an example build as "testing."

7. **Synchronous file I/O** inside the parser. Blocks the event loop.

### What we should adopt

1. **Two-pass approach**: Read `index.xml` first to discover compounds, then parse individual files. Sound and simple.

2. **Placeholder-based cross-reference resolution**: Insert `{#ref refid #}` during parsing, resolve to actual URLs during output. Decouples parsing from output path decisions. (Our IR does this with `SymbolRef` objects — same idea, better typed.)

3. **`--templates <dir>` override**: Good UX for custom templates.

---

## 3. Lessons from Doxybook2 (189 stars, archived Oct 2022)

### What it is
C++ Doxygen XML → Markdown converter. Much more sophisticated than Moxygen. Supports Hugo, MkDocs, VuePress, GitBook, Docsify, Docusaurus.

### Architecture things to adopt

1. **Rich, structured data model.** Doxybook2's `Node` class has typed fields for every Doxygen concept: params, templateParams, baseClasses, derivedClasses, location, all simplesect kinds (note, warning, deprecated, since, author, version, remark, todo, bug, test, pre, post, copyright, invariant, attention, par). **Our IR should be this complete.**

2. **Intermediate AST for text content.** Doxybook2's `XmlTextParser` builds a proper tree of ~50 typed node types before printing. This allows multiple output formats from the same parse. **We do this with `SymbolRef` objects in descriptions — same principle.**

3. **JSON passed to templates.** Doxybook2 converts its data model to JSON via `JsonConverter` before passing to Inja templates. Templates receive fully structured data, not pre-rendered strings. **Our TemplateSet functions receive typed IR objects — equivalent approach.**

4. **`--generate-templates` command.** Dumps default templates for user customization. Excellent UX — we should add this.

5. **30+ config options.** `baseUrl`, `linkSuffix`, `linkLowercase`, `fileExt`, formula delimiters, per-generator configs. Shows the configuration surface area needed for multi-target support.

### Why it died

The author said: "I am archiving this repository because I want to focus on other things in my life, and my free time has been occupied by other events. Moreover, I have started to have a burnout programming."

Contributing factors:
- **C++ codebase** — massive barrier to contribution. Required vcpkg + CMake + C++17.
- **Solo maintainer** — one person did virtually all work.
- **Scope creep** — supporting 6 different doc frameworks is a huge surface area.
- **Started as a toy** — author "never expected it to become popular."

### Key takeaway for us

TypeScript > C++ for this domain. Lower barrier to contribution. And: **don't try to support every framework at once**. Ship a good default, let users customize via templates.

---

## 4. LVGL Current CI Workflow (`compile_docs.yml`)

**Current pipeline** (what we're replacing for new versions):

```
trigger: push to master or release/* branches
    │
    ├── Setup: Python 3.12, Doxygen, LaTeX, Emscripten v2.0.4
    ├── Install: docs/requirements.txt (Sphinx, Breathe, etc.)
    ├── Build WASM examples: scripts/build_html_examples.sh
    ├── Build docs: docs/build.py html (runs Sphinx)
    ├── Deploy to lvgl/docs repo (gh-pages branch):
    │   ├── master → target-folder: master
    │   └── release/* → target-folder: <version>
    └── Uses LVGL_BOT_TOKEN for cross-repo push
```

**Key details for our new pipeline:**
- Runs on `ubuntu-24.04`
- Doxygen is already installed as a step (`sudo apt-get install doxygen`)
- Cross-repo deployment uses `JamesIves/github-pages-deploy-action@v4.8.0`
- Bot credentials: `lvgl-bot` / `LVGL_BOT_TOKEN`
- Version detection: `scripts/find_version.sh`
- Concurrency: cancels in-progress builds for same ref
- WASM build is cached and takes significant time (Emscripten + ccache)

**What our new workflow replaces:**
The `docs/build.py html` step (Sphinx build) gets replaced by `npx doxygen-to-mdx`. The Doxygen install step stays. The WASM build step stays (for examples). The deployment target changes from `lvgl/docs` to the content repo that the Fumadocs app reads.

---

## 5. Recommendations for Architecture Updates

Based on all findings, minor additions to our plan:

1. **Add `--generate-templates` CLI command** (from Doxybook2) — dumps default templates for customization.
2. **Ensure IR covers all simplesect kinds** — our current IR has `notes`, `warnings`, `since`, `deprecated`, `seeAlso`. Should also consider: `author`, `version`, `remark`, `todo`, `bug`, `pre`, `post`, `attention`, `par`. Can be a generic `additionalSections` bag for rare ones.
3. **Use `fast-xml-parser` not `xml2js`** — already in our plan, confirmed as the right choice (xml2js caused OOM in Moxygen).
4. **Add snapshot tests from day one** — both Moxygen and Doxybook2 lacked proper test suites. We should snapshot test against real LVGL XML fixtures.
5. **Consider `--validate` flag** — checks that all `<ref>` elements resolve to known symbols. Catches Doxygen XML inconsistencies early.
