# doxygen-to-mdx — System Capabilities

This document describes what the system can do as of its initial implementation. It does not cover architecture decisions (see `planning/architecture.md`) or prior research (see `planning/comparison-and-research.md`). It covers facts about the current state of the tool: what it parses, what it outputs, what it skips, and what its known limitations are.

---

## What It Is

A TypeScript CLI tool and programmatic library that reads Doxygen XML output and produces:

1. **Markdown or MDX files** — one per C/C++ header file, documenting all public API members
2. **A symbol index** (`api-index.json`) — a JSON lookup table mapping every symbol name to its page path and anchor

The tool has one runtime dependency (`fast-xml-parser`) and requires no Doxygen installation. It operates entirely on pre-generated XML.

---

## Parsing Capabilities

### Compound Kinds Parsed

The parser reads `index.xml` and processes compounds of these kinds:

| Kind | How It's Used |
|------|---------------|
| `file` | Primary unit — one output page per header file. All members extracted. |
| `struct` | Parsed when referenced as `<innerclass>` from a file compound. Inlined into the parent file's struct list. |
| `union` | Treated identically to struct. |

Compounds of other kinds (`namespace`, `class`, `group`, `dir`, `page`) are ignored.

### Member Kinds Extracted

From each file compound's `<sectiondef>` blocks, these `<memberdef>` kinds are extracted:

| Kind | IR Type | What's Captured |
|------|---------|-----------------|
| `function` | `DoxygenFunction` | Name, return type, parameters (name, type, description, default value), brief, detailed description, return description, notes, warnings, since, deprecated, seeAlso, static flag, additional sections |
| `enum` | `DoxygenEnum` | Name, brief, description, values (each with name, description, initializer) |
| `typedef` | `DoxygenTypedef` | Name, aliased type, brief, description |
| `define` | `DoxygenMacro` | Name, parameters (for function-like macros), initializer/body, brief, description |
| `variable` | `DoxygenVariable` | Name, type, brief, description |

Other memberdef kinds are silently skipped. Struct members are limited to variables (no method extraction from struct compounds).

### Description Elements Handled

The description parser walks `<detaileddescription>` and `<briefdescription>` XML DOMs and handles these elements:

| XML Element | Output |
|-------------|--------|
| `<para>` | Paragraph with double-newline separator |
| `<ref>` | Symbol name as plain text (extracted as `SymbolRef` for later resolution) |
| `<emphasis>` | `*italic*` |
| `<bold>` | `**bold**` |
| `<computeroutput>` | `` `code` `` |
| `<programlisting>` | Fenced code block with language auto-detected from `@_filename` |
| `<orderedlist>` | Numbered markdown list (`1.`, `2.`, etc.) |
| `<itemizedlist>` | Bullet markdown list (`-`) |
| `<simplesect>` | Extracted to structured fields by `@_kind` — see below |
| `<parameterlist>` | Cross-referenced to function params by `<parametername>` |
| `<ulink>` | `[text](url)` |
| `<table>` / `<row>` / `<entry>` | GFM-style markdown table with auto-separator after header row |
| `<linebreak>` | `<br/>` |
| `<formula>` | LaTeX math: `$inline$` or `$$display$$` |
| `<heading>` | Markdown heading at specified level |

### simplesect Extraction

`<simplesect>` elements are not rendered inline. They are extracted to dedicated IR fields:

| `@_kind` | Destination |
|-----------|-------------|
| `return` | `returnDescription` (string) |
| `note` | `notes` (string array) |
| `warning` | `warnings` (string array) |
| `since` | `since` (optional string) |
| `deprecated` | `deprecated` (optional string) |
| `see` | `seeAlso` (string array) |
| `author`, `version`, `remark`, `todo`, `attention` | `additionalSections` (Record<string, string[]>) |

Unknown simplesect kinds fall through to the main description markdown.

### Type Reference Parsing

Mixed-content type elements like `<type>const <ref refid="x">lv_obj_t</ref> *</type>` are reconstructed into:

```
TypeRef {
  text: "const lv_obj_t *",
  refs: [{ name: "lv_obj_t", refid: "x" }]
}
```

The parser handles: leading refs (`<ref>T</ref> *`), middle refs (`const <ref>T</ref> *`), trailing refs, multiple refs, and no-ref types. It reconstructs the full text by detecting gaps in the merged text node from fast-xml-parser.

### Cross-Reference Resolution

After all compounds are parsed:

1. A symbol index is built mapping every symbol name to `{path, anchor, kind}`
2. All `SymbolRef` objects in TypeRefs (return types, parameter types, struct member types, typedef types) are resolved — their `path` field is set to `"pagePath#anchor"`

Unresolved references (symbols not found in the index) retain `path: undefined`.

---

## Rendering Capabilities

### Template System

Output is controlled by a `TemplateSet` interface with methods for each member type. Two presets ship with the tool:

**Markdown (default):**
- Extension: `.md`
- Page: `# filename.h` heading, brief + description, then sections
- Anchors: `<a id="symbolName"></a>`
- Symbol refs: `[name](path)` when resolved, `` `name` `` when unresolved
- Sections ordered: Functions, Enums, Structs, Typedefs, Macros, Variables
- Each member gets a `### name` heading, code block with signature, parameter table, return description, notes/warnings as blockquotes, horizontal rule separator

**Fumadocs:**
- Extension: `.mdx`
- Page: YAML frontmatter (`title`, `description`) instead of `# heading`
- Anchors: `{#symbolName}` (MDX anchor syntax)
- Symbol refs: `<ApiLink name="symbolName" />` (React component)
- Everything else inherited from markdown templates

### Output Structure

Files are written to the output directory preserving the source directory hierarchy:

```
--output ./docs/api produces:
  docs/api/core/lv_obj_h.md
  docs/api/misc/lv_anim_h.md
  docs/api/widgets/button/lv_btn_h.md
```

Path derivation: the source file path (e.g., `core/lv_obj.h`) has dots replaced with underscores → `core/lv_obj_h`, then the template extension is appended.

Empty files (no extractable members) are skipped.

### Symbol Index Output

`api-index.json` contains:

```json
{
  "meta": {
    "generator": "doxygen-to-mdx",
    "version": "1.0.0",
    "generatedAt": "ISO-8601 timestamp",
    "symbolCount": 5100
  },
  "symbols": {
    "lv_obj_create": { "path": "core/lv_obj_h", "anchor": "lv_obj_create", "kind": "function" },
    "lv_obj_t": { "path": "core/lv_obj_h", "anchor": "lv_obj_t", "kind": "struct" },
    "LV_OBJ_FLAG_HIDDEN": { "path": "core/lv_obj_h", "anchor": "lv_obj_flag_t", "kind": "enumvalue" }
  }
}
```

Paths are relative. Consumers apply a URL prefix: `urlPrefix + "/" + path + "#" + anchor`.

Enum values are indexed separately — they point to the parent enum's anchor, not their own.

---

## Programmatic API

The tool exports a programmatic API alongside the CLI:

```ts
import { parse, render, markdownTemplates, fumadocsPreset } from "doxygen-to-mdx";

const result = await parse("./doxygen-xml");
// result.files — DoxygenFile[]
// result.index — SymbolIndex (Record<string, SymbolIndexEntry>)

const output = render(result, markdownTemplates, { urlPrefix: "/api" });
// output.files — { path: string, content: string }[]
```

All IR types are exported for consumers who want to build custom renderers or process the parsed data programmatically.

---

## Validated Scale

The tool has been tested against the full LVGL Doxygen XML output:

- **216 files** rendered (from ~769 XML compounds, after filtering to file kind and skipping empties)
- **5,100 symbols** indexed
- Parse + render completes in seconds on a single machine
- No crashes or unhandled exceptions on the full dataset

---

## Known Limitations

1. **No namespace/class compound support** — Only `file`, `struct`, and `union` compounds are parsed. C++ namespaces and classes are not handled.

2. **Description refs are not auto-linked in markdown** — Symbol references found inside description text (`<ref>` elements in `<detaileddescription>`) are extracted as `SymbolRef` objects but rendered as plain text in the description markdown. Only TypeRef refs (in signatures and type fields) are resolved against the symbol index.

3. **Struct members are variables only** — If a Doxygen struct compound contains function members (e.g., function pointer fields parsed as functions), they are skipped. Only `kind="variable"` members are extracted.

4. **Code listing language detection is filename-based** — The `<programlisting>` handler detects language from the `@_filename` attribute. If absent, it defaults to `c`. It does not inspect content.

5. **Single-pass reference resolution** — Cross-references are resolved once after all compounds are parsed. There is no iterative resolution for transitive references.

6. **No custom template loading from file** — The `--templates` flag is accepted by the argument parser but not wired to load external template files. Only built-in presets (`markdown`, `fumadocs`) are functional. `--generate-templates` dumps a skeleton file for future use.

7. **Duplicate symbol names** — If two headers define the same symbol name, the later one overwrites the earlier in the index. No warning is emitted.

8. **Anonymous enums/structs** — Anonymous (unnamed) enums and structs are indexed under their Doxygen-generated name, which may not be meaningful.

9. **No incremental builds** — The tool parses and renders everything on each run. There is no caching or diffing.

10. **additionalSections not rendered** — The `additionalSections` field (author, version, remark, todo, attention) is populated in the IR but neither the markdown nor Fumadocs templates render it.
