# doxygen-to-mdx — CLI Usage Guide

---

## Prerequisites

You need a directory of Doxygen XML output. This is produced by running Doxygen with `GENERATE_XML = YES` on your C/C++ project. The tool does not run Doxygen itself.

Example for LVGL:

```bash
cd /path/to/lvgl/docs
(cat Doxyfile; echo "GENERATE_XML = YES"; echo "GENERATE_HTML = NO") | doxygen -
```

This produces a directory (typically `xml/` or `doxygen-xml/`) containing `index.xml` and hundreds of compound XML files.

---

## Basic Usage

### Minimum viable command

```bash
npx tsx src/cli.ts --input ./doxygen-xml --output ./docs/api
```

This reads all XML, parses it, and writes one `.md` file per header, class, namespace, group, or documentation page into `./docs/api/`, organized by directory structure.

### With symbol index

```bash
npx tsx src/cli.ts \
  --input ./doxygen-xml \
  --output ./docs/api \
  --index ./api-index.json
```

Produces the same markdown files plus an `api-index.json` mapping every symbol name to its page path and anchor.

### With Fumadocs preset

```bash
npx tsx src/cli.ts \
  --input ./doxygen-xml \
  --output ./docs/api \
  --index ./api-index.json \
  --preset fumadocs
```

Output changes:
- Files get `.mdx` extension instead of `.md`
- Each file starts with YAML frontmatter (`title`, `description`)
- Anchors use `{#id}` syntax instead of `<a id="id"></a>`
- Symbol references render as `<ApiLink name="..." />` components

---

## All Flags

| Flag | Short | Argument | Required | Default | Description |
|------|-------|----------|----------|---------|-------------|
| `--input` | `-i` | `<dir>` | Yes | — | Path to the Doxygen XML output directory. Must contain `index.xml`. |
| `--output` | `-o` | `<dir>` | No* | — | Directory to write rendered markdown/MDX files. Created if it doesn't exist. |
| `--index` | — | `<file>` | No | — | Path to write the `api-index.json` symbol lookup file. |
| `--preset` | — | `<name>` | No | `markdown` | Template preset. Options: `markdown`, `fumadocs`. |
| `--url-prefix` | — | `<string>` | No | `""` | URL prefix stored in render context. Available to templates but not applied to default output. |
| `--dump-ir` | — | `<file>` | No | — | Dump the full parsed intermediate representation to a JSON file. Useful for debugging or building custom tools. |
| `--validate` | — | — | No | `false` | After parsing, report all `SymbolRef` instances that could not be resolved to a path. Prints each unresolved ref with its name and refid, plus a total count. |
| `--verbose` | `-v` | — | No | `false` | Print progress messages: input path, file/symbol counts, preset name, each file written. Also prints each parse warning prefixed with `[warn]`. |
| `--dry-run` | — | — | No | `false` | Print what would be written without creating any files. Each output path is printed with a `[dry-run]` prefix. |
| `--generate-templates` | — | `<dir>` | No | — | Write a skeleton TypeScript template file to the given directory for customization reference. |
| `--help` | `-h` | — | No | — | Print usage information and exit. |

*At least one of `--output`, `--dump-ir`, or `--generate-templates` is required alongside `--input`.

---

## Flag Combinations and Use Cases

### Generate markdown for a documentation site

```bash
npx tsx src/cli.ts \
  --input ./xml \
  --output ./content/api \
  --index ./public/api-index.json \
  --preset fumadocs \
  --verbose
```

The most common production use case. Produces MDX files for Fumadocs with a symbol index for `<ApiLink>` components.

### Preview without writing

```bash
npx tsx src/cli.ts \
  --input ./xml \
  --output ./docs/api \
  --dry-run
```

Shows what files would be created. Useful for verifying directory structure before committing to a write.

### Debug parsing issues

```bash
npx tsx src/cli.ts \
  --input ./xml \
  --dump-ir ./debug/ir.json
```

Dumps the entire parsed IR as JSON. You can inspect function signatures, enum values, cross-references, and descriptions. The JSON is indented with 2-space formatting. No rendering occurs unless `--output` is also specified.

### Check cross-reference coverage

```bash
npx tsx src/cli.ts \
  --input ./xml \
  --output ./docs/api \
  --validate
```

After parsing, walks all TypeRef objects across all compound types (files, classes, namespaces, groups) and reports any SymbolRef where `path` is undefined (meaning the referenced symbol was not found in the index). Also reports the parse warning count. Example output:

```
Unresolved ref: some_external_type (refid: external_8h_1a...)
Unresolved ref: another_type (refid: other_8h_1b...)

2 unresolved references found
```

If all references resolve:

```
All cross-references resolved successfully
```

### Generate both markdown and Fumadocs output

Run the command twice with different presets and output directories:

```bash
npx tsx src/cli.ts --input ./xml --output ./docs/md --preset markdown
npx tsx src/cli.ts --input ./xml --output ./docs/mdx --preset fumadocs
```

The `--index` flag can be shared — the symbol index is preset-independent.

### Get a template skeleton for customization

```bash
npx tsx src/cli.ts \
  --input ./xml \
  --generate-templates ./my-templates
```

Writes `./my-templates/templates.ts` containing a commented-out `Partial<TemplateSet>` with all overridable methods listed. This is a reference file — custom template loading from file is not yet wired into the CLI.

---

## Output File Structure

Given an input XML directory from a C/C++ project, the tool produces output organized by compound type:

```
{output}/
  core/lv_obj_h.md            (file compound — from lv_obj.h)
  misc/lv_anim_h.md           (file compound — from lv_anim.h)
  widgets/button/lv_btn_h.md  (file compound — from lv_btn.h)
  myclass_h.md                (class compound — from MyClass)
  mylib.md                    (namespace compound — from mylib)
  mygroup.md                  (group compound — from \defgroup mygroup)
  mypage.md                   (page compound — from \page mypage)
```

Path derivation:
- **File compounds:** The source file path is extracted from the Doxygen XML `<location>` element. Dots are replaced with underscores: `lv_obj.h` → `lv_obj_h`.
- **Class compounds:** Derived from the `<location @_file>` attribute, or from the class name with `::` replaced by `/`.
- **Namespace compounds:** Namespace name with `::` replaced by `/`.
- **Group compounds:** Sanitized group name.
- **Page compounds:** Sanitized page name.
- The template extension is appended: `.md` or `.mdx`

Directories are created automatically. Empty compounds (no extractable members) are skipped.

---

## Symbol Index Format

The `--index` flag produces a JSON file with this structure:

```json
{
  "meta": {
    "generator": "doxygen-to-mdx",
    "version": "1.0.0",
    "generatedAt": "2026-02-19T15:35:19.760Z",
    "symbolCount": 5100
  },
  "symbols": {
    "lv_obj_create": {
      "path": "core/lv_obj_h",
      "anchor": "lv_obj_create",
      "kind": "function"
    },
    "lv_obj_t": {
      "path": "core/lv_obj_h",
      "anchor": "lv_obj_t",
      "kind": "struct"
    },
    "LV_OBJ_FLAG_HIDDEN": {
      "path": "core/lv_obj_h",
      "anchor": "lv_obj_flag_t",
      "kind": "enumvalue"
    },
    "LV_COLOR_DEPTH": {
      "path": "misc/lv_color_h",
      "anchor": "LV_COLOR_DEPTH",
      "kind": "macro"
    }
  }
}
```

**Paths are relative.** To construct a full URL, a consumer applies: `urlPrefix + "/" + path + "#" + anchor`. For example, with `urlPrefix = "/api"`:

```
/api/core/lv_obj_h#lv_obj_create
```

**Symbol kinds:** `function`, `enum`, `enumvalue`, `struct`, `typedef`, `macro`, `variable`, `friend`.

Enum values are indexed separately. Their anchor points to the parent enum, not the individual value — so clicking an enum value link scrolls to the enum definition.

Class and namespace symbols use qualified names: `MyClass::methodName`, `mylib::init`.

---

## Programmatic API

For use in build scripts or custom tooling:

```ts
import { parse, render, markdownTemplates, fumadocsPreset } from "doxygen-to-mdx";
import type {
  ParseResult, TemplateSet, DoxygenFile,
  DoxygenCompound, DoxygenClassCompound, DoxygenNamespaceCompound,
  DoxygenGroupCompound, DoxygenPageCompound, WarningCollector
} from "doxygen-to-mdx";

// Parse
const result: ParseResult = await parse("./doxygen-xml");
console.log(`Parsed ${result.compounds.length} compounds, ${Object.keys(result.index).length} symbols`);

// Check warnings
if (result.warnings.length > 0) {
  console.log(`${result.warnings.length} warnings during parsing`);
  for (const w of result.warnings) console.log(`[warn] ${w}`);
}

// Inspect all compound types
for (const compound of result.compounds) {
  if (compound.kind === "file") {
    console.log(`File ${compound.name}: ${compound.functions.length} functions`);
  } else if (compound.kind === "class") {
    console.log(`Class ${compound.name}: ${compound.accessSections.length} access sections`);
  } else if (compound.kind === "namespace") {
    console.log(`Namespace ${compound.name}: ${compound.functions.length} functions`);
  } else if (compound.kind === "group") {
    console.log(`Group ${compound.title}: ${compound.functions.length} functions`);
  } else if (compound.kind === "page") {
    console.log(`Page ${compound.title}`);
  }
}

// Backwards-compatible: result.files still works (filtered to file compounds)
for (const file of result.files) {
  console.log(`${file.name}: ${file.functions.length} functions, ${file.enums.length} enums`);
}

// Render with default templates
const output = render(result, markdownTemplates, { urlPrefix: "/api" });
for (const file of output.files) {
  console.log(`${file.path}: ${file.content.length} chars`);
}

// Render with Fumadocs preset
const mdxOutput = render(result, fumadocsPreset, { urlPrefix: "/api" });

// Access the symbol index directly
const entry = result.index["lv_obj_create"];
if (entry) {
  console.log(`lv_obj_create → /${entry.path}#${entry.anchor} (${entry.kind})`);
}
```

The `parse()` function returns the full IR. The `render()` function is stateless — you can call it multiple times with different templates on the same parse result.

---

## Verbose Output Example

With `--verbose`, the tool prints:

```
Parsing Doxygen XML from: ./doxygen-xml
Parsed 230 compounds (200 files, 10 classes, 6 namespaces, 8 groups, 6 pages), 5100 symbols
2 warnings during parsing
[warn] Unknown description element: <customtag>
[warn] Skipping language-specific member kind: slot (Qt/C#/IDL)
Using preset: fumadocs
Rendering 230 compounds
Wrote: ./docs/api/core/lv_obj_h.mdx
Wrote: ./docs/api/core/lv_obj_class_h.mdx
Wrote: ./docs/api/mylib.mdx
...
Wrote 216 files to ./docs/api
Wrote api-index.json with 5100 symbols to ./api-index.json
```

Without `--verbose`, only the summary lines and warning count are printed. Individual warnings require `--verbose`.

---

## Error Handling

| Condition | Behavior |
|-----------|----------|
| `--input` not provided | Prints error, shows help, exits with code 1 |
| Input directory doesn't exist | Prints error, exits with code 1 |
| No output flag specified | Prints error, exits with code 1 |
| A compound XML file is missing | Silently skipped (the index.xml may reference files not present in a partial fixture set) |
| A compound XML file fails to parse | Warning emitted, compound skipped |
| A struct referenced by `<innerclass>` doesn't have a corresponding XML file | Warning emitted, struct skipped |
| Unknown compound kind in index | Warning emitted (e.g., `exception`, `type`, `interface`). `dir` compounds silently skipped. |
| Unknown member kind in compound | Warning emitted |
| Unknown description element | Warning emitted, element skipped |
| Unknown `--preset` value | Falls back to `markdown` |
| Unknown CLI flag | Prints error, exits with code 1 |
