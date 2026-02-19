# doxygen-to-mdx — System Capabilities

This document describes what the system can do as of its initial implementation. It does not cover architecture decisions (see `planning/architecture.md`) or prior research (see `planning/comparison-and-research.md`). It covers facts about the current state of the tool: what it parses, what it outputs, what it skips, and what its known limitations are.

---

## What It Is

A TypeScript CLI tool and programmatic library that reads Doxygen XML output and produces:

1. **Markdown or MDX files** — one per C/C++ header file, class, namespace, module group, or documentation page, documenting all public API members
2. **A symbol index** (`api-index.json`) — a JSON lookup table mapping every symbol name to its page path and anchor

The tool has one runtime dependency (`fast-xml-parser`) and requires no Doxygen installation. It operates entirely on pre-generated XML.

---

## Parsing Capabilities

### Compound Kinds Parsed

The parser reads `index.xml` and processes compounds of these kinds:

| Kind | How It's Used |
|------|---------------|
| `file` | Primary unit — one output page per header file. All members extracted. |
| `class` | One output page per class. Members organized by access level (public/protected/private). Template params, base classes, derived classes, and friends extracted. |
| `namespace` | One output page per namespace. Members extracted like file compounds. Nested namespace references captured. |
| `struct` | Parsed when referenced as `<innerclass>` from a file or class compound. Inlined into the parent's struct list. Both variable members and function members extracted. |
| `union` | Treated identically to struct. |
| `group` | One output page per module group. Functions, enums, structs, typedefs, macros, variables, and inner group references extracted. |
| `page` | One output page per documentation page. Title, brief, and description extracted. |
| `example` | Treated identically to page. |

Compounds of other kinds (`dir`, `concept`, `module`) are silently skipped or produce a warning. Kinds `exception` and `type` produce a warning. Language-specific compound kinds (`interface`, `protocol`, `category`, `service`, `singleton`) emit a warning indicating they are not supported.

### Member Kinds Extracted

From each file compound's `<sectiondef>` blocks, these `<memberdef>` kinds are extracted:

| Kind | IR Type | What's Captured |
|------|---------|-----------------|
| `function` | `DoxygenFunction` | Name, return type, parameters (name, type, description, default value, direction), brief, detailed description, inbody description, return description, retval descriptions, exception descriptions, notes, warnings, since, deprecated, seeAlso, static flag, additional sections, C++ attributes (const, constexpr, noexcept, volatile, inline, explicit, virtual kind, final, nodiscard), protection level, template params, argsstring, definition |
| `enum` | `DoxygenEnum` | Name, brief, description, values (each with name, description, initializer), additional sections |
| `typedef` | `DoxygenTypedef` | Name, aliased type, brief, description, additional sections |
| `define` | `DoxygenMacro` | Name, parameters (for function-like macros), initializer/body, brief, description, additional sections |
| `variable` | `DoxygenVariable` | Name, type, brief, description, additional sections |
| `friend` | `DoxygenFriend` | Name, type, brief, description |

Unknown member kinds emit a warning instead of being silently skipped. Language-specific member kinds (`signal`, `slot`, `property`, `event`, `dcop`, `prototype`) emit a specific warning. Struct compounds extract both variable members and function members (methods). Unknown `sectiondef` kinds also emit a warning.

### Description Elements Handled

The description parser walks `<detaileddescription>` and `<briefdescription>` XML DOMs and handles these elements:

| XML Element | Output |
|-------------|--------|
| `<para>` | Paragraph with double-newline separator |
| `<ref>` | Markdown link with marker token `[name]({{dxref:refid}})`, resolved to `[name](path#anchor)` after symbol index is built |
| `<emphasis>` | `*italic*` |
| `<bold>` | `**bold**` |
| `<computeroutput>` | `` `code` `` |
| `<programlisting>` | Fenced code block with language auto-detected from `@_filename` |
| `<orderedlist>` | Numbered markdown list (`1.`, `2.`, etc.) |
| `<itemizedlist>` | Bullet markdown list (`-`) |
| `<simplesect>` | Extracted to structured fields by `@_kind` — see below |
| `<parameterlist>` | Cross-referenced to function params by `<parametername>` — see below |
| `<ulink>` | `[text](url)` |
| `<table>` / `<row>` / `<entry>` | GFM-style markdown table with auto-separator after header row |
| `<linebreak>` | `<br/>` |
| `<formula>` | LaTeX math: `$inline$` or `$$display$$` |
| `<heading>` | Markdown heading at specified level |
| `<sect1>` through `<sect6>` | Markdown headings (`##` through `#######`), with `<title>` child as heading text |
| `<xrefsect>` | Blockquote with title: `> **Todo:** description` |
| `<blockquote>` | Markdown blockquote (each line prefixed with `> `) |
| `<variablelist>` | Definition list: `**term**\n: definition` |
| `<verbatim>` | Fenced code block with no language |
| `<preformatted>` | Fenced code block with no language |
| `<image>` | `![alt](name)` (HTML type only; latex/rtf skipped) |
| `<anchor>` | `<a id="..."></a>` |
| `<hruler>` | `---` |
| `<details>` | HTML `<details><summary>...</summary>` pass-through |
| `<parblock>` | Child `<para>` elements walked normally |
| `<dot>` | Fenced code block with `dot` language |
| `<msc>` | Fenced code block with `msc` language |
| `<plantuml>` | Fenced code block with `plantuml` language |
| `<s>` / `<strike>` / `<del>` | `~~strikethrough~~` |
| `<underline>` | `<u>text</u>` |
| `<subscript>` | `<sub>text</sub>` |
| `<superscript>` | `<sup>text</sup>` |
| `<nonbreakablespace>` | `\u00A0` (non-breaking space) |
| `<emoji>` | Unicode character from `@_unicode` attribute, fallback to `:name:` |
| ~220 entity elements | Unicode characters (Latin, Greek, math, arrows, punctuation, currency, special). See `src/parser/entities.ts`. |

Unknown description elements emit a warning via the warning collector rather than being silently dropped.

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
| `pre`, `post`, `invariant`, `important`, `date`, `copyright`, `authors`, `rcs` | `additionalSections` (Record<string, string[]>) |
| `par` | `additionalSections` — uses `<title>` child as the section key |

Unknown simplesect kinds emit a warning and fall through to the main description markdown.

### parameterlist Kinds

`<parameterlist>` elements are dispatched by their `@_kind` attribute:

| `@_kind` | Destination |
|-----------|-------------|
| `param` | Cross-referenced to function params by `<parametername>`. Param direction (`in`, `out`, `inout`) extracted from `@_direction` attribute. |
| `retval` | `retvalDescriptions` map on `DoxygenFunction` — rendered as a return value table |
| `exception` | `exceptions` map on `DoxygenFunction` — rendered as an exceptions table |
| `templateparam` | `templateParamDescriptions` map — descriptions for template parameters |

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
2. A parallel `refidMap` is built mapping every member's Doxygen refid to `"pagePath#anchor"`
3. All `SymbolRef` objects in TypeRefs (return types, parameter types, struct member types, typedef types) are resolved — their `path` field is set to `"pagePath#anchor"`
4. All description text (brief, description, inbody description, param descriptions, return descriptions, notes, warnings, seeAlso, additional sections, etc.) is scanned for `{{dxref:refid}}` marker tokens emitted by the `<ref>` handler. Markers are replaced with resolved paths, producing clickable `[name](path#anchor)` links in the output. Unresolved markers fall back to plain text.

Unresolved TypeRef references (symbols not found in the index) retain `path: undefined`.

---

## Rendering Capabilities

### Template System

Output is controlled by a `TemplateSet` interface with methods for each compound and member type. Two presets ship with the tool:

**Markdown (default):**
- Extension: `.md`
- File pages: `# filename.h` heading, brief + description, then sections ordered: Functions, Enums, Structs, Typedefs, Macros, Variables
- Class pages: `# ClassName` heading, template params code block, inheritance chain (`**Inherits from:**` with links when resolved), derived classes (`**Derived classes:**` with links when resolved), then access-level sections (Public Methods, Public Typedefs, Protected Methods, Private Members, Friends)
- Namespace pages: `# namespace name` heading, nested namespaces list, then sections (Functions, Enums, Structs, Typedefs, Variables)
- Group pages: `# Group Title` heading, brief + description, subgroups list, then sections (Functions, Enums, Structs, Typedefs, Macros, Variables)
- Documentation pages: `# Page Title` heading, brief + description
- Anchors: `<a id="symbolName"></a>`
- Symbol refs: `[name](path)` when resolved, `` `name` `` when unresolved
- Type refs in parameter tables and return types are linked when resolved (using `formatTypeRef()`)
- Function signatures use `fn.definition + fn.argsstring` when available (preserving C++ qualifiers like const, noexcept, constexpr), with template params shown as a `template <...>` prefix. Code fence language is `cpp` when C++ attributes are present, `c` otherwise.
- Each member gets a `### name` heading, code block with signature, parameter table (with direction: `[in]`, `[out]`, `[inout]`), template parameter table (when applicable), return description, retval table, exceptions table, inbody description, additional sections, notes/warnings as blockquotes, horizontal rule separator
- Struct rendering includes both variable members table and function methods (rendered as full function entries)

**Fumadocs:**
- Extension: `.mdx`
- File/class/namespace/group/page pages: YAML frontmatter (`title`, `description`) instead of `# heading`
- Class pages include template params, base/derived class links, additional sections (parity with markdown)
- Namespace pages include nested namespaces, additional sections (parity with markdown)
- Anchors: `{#symbolName}` (MDX anchor syntax)
- Symbol refs: `<ApiLink name="symbolName" />` (React component)
- Everything else inherited from markdown templates

### Output Structure

Compounds are written to the output directory preserving hierarchy:

```
--output ./docs/api produces:
  docs/api/core/lv_obj_h.md          (file compound)
  docs/api/misc/lv_anim_h.md         (file compound)
  docs/api/widgets/button/lv_btn_h.md (file compound)
  docs/api/myclass_h.md              (class compound)
  docs/api/mylib.md                  (namespace compound)
  docs/api/mygroup.md                (group compound)
  docs/api/mypage.md                 (page compound)
```

Path derivation:
- **File compounds:** source file path (e.g., `core/lv_obj.h`) has dots replaced with underscores → `core/lv_obj_h`
- **Class compounds:** derived from `<location @_file>` attribute, or from class name with `::` → `/`
- **Namespace compounds:** namespace name with `::` → `/`
- **Group compounds:** sanitized group name (underscores collapsed, special chars removed)
- **Page compounds:** sanitized page name

The template extension (`.md` or `.mdx`) is appended. Empty compounds (no extractable members) are skipped.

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

Class and namespace symbols use qualified names in the index:
- Class members: `MyClass::methodName`
- Namespace members: `mylib::functionName`
- Nested namespaces: `mylib::detail`

---

## Warning System

The parser tracks warnings for elements it cannot handle, rather than silently dropping them. Warnings are:

- Collected in a `WarningCollector` threaded through all parse functions
- Returned in `ParseResult.warnings: string[]`
- Displayed in CLI output (count always shown; full list with `--verbose`)

Warning categories:
- **Unknown member kinds:** `"Unknown member kind: signal"`
- **Unknown compound kinds:** `"Skipping unsupported compound kind: exception"` (for `exception`, `type`, and other unrecognized kinds)
- **Language-specific kinds:** `"Skipping language-specific member kind: slot (Qt/C#/IDL)"`
- **Unknown description elements:** `"Unknown description element: <customtag>"`
- **Unknown simplesect kinds:** `"Unknown simplesect kind: customkind"`
- **Unknown sectiondef kinds:** `"Unknown sectiondef kind: customkind"` (for unrecognized `<sectiondef>` kind attributes)
- **Parse errors:** Compound XML parsing failures that were previously silent

Note: `dir` compounds are silently skipped (structural, not doc content). `group`, `page`, and `example` compounds are now fully parsed — they no longer produce warnings.

---

## Programmatic API

The tool exports a programmatic API alongside the CLI:

```ts
import { parse, render, markdownTemplates, fumadocsPreset } from "doxygen-to-mdx";
import type {
  ParseResult, DoxygenCompound, DoxygenFile,
  DoxygenClassCompound, DoxygenNamespaceCompound,
  WarningCollector
} from "doxygen-to-mdx";

const result = await parse("./doxygen-xml");
// result.compounds — DoxygenCompound[] (all compound types)
// result.files — DoxygenFile[] (filtered view, file compounds only)
// result.index — SymbolIndex (Record<string, SymbolIndexEntry>)
// result.warnings — string[] (parse warnings)

const output = render(result, markdownTemplates, { urlPrefix: "/api" });
// output.files — { path: string, content: string }[]
```

All IR types are exported for consumers who want to build custom renderers or process the parsed data programmatically. Key exported types include: `DoxygenCompound`, `DoxygenClassCompound`, `DoxygenNamespaceCompound`, `DoxygenGroupCompound`, `DoxygenPageCompound`, `DoxygenFriend`, `TemplateParam`, `BaseClassRef`, `DerivedClassRef`, `AccessSection`, `WarningCollector`.

---

## Validated Scale

The tool has been tested against the full LVGL Doxygen XML output:

- **216 files** rendered (from ~769 XML compounds, after filtering to file kind and skipping empties)
- **5,100 symbols** indexed
- Parse + render completes in seconds on a single machine
- No crashes or unhandled exceptions on the full dataset

---

## Known Limitations

1. **Code listing language detection is filename-based** — The `<programlisting>` handler detects language from the `@_filename` attribute. If absent, it defaults to `c`. It does not inspect content.

2. **Single-pass reference resolution** — Cross-references are resolved once after all compounds are parsed. There is no iterative resolution for transitive references.

3. **No custom template loading from file** — The `--templates` flag is accepted by the argument parser but not wired to load external template files. Only built-in presets (`markdown`, `fumadocs`) are functional. `--generate-templates` dumps a skeleton file for future use.

4. **Duplicate symbol names** — If two headers define the same symbol name, the later one overwrites the earlier in the index. A warning is emitted for every collision.

5. **Anonymous enums/structs** — Anonymous (unnamed) enums and structs are indexed under their Doxygen-generated name, which may not be meaningful.

6. **No incremental builds** — The tool parses and renders everything on each run. There is no caching or diffing.

7. **No concept/module compound support** — These Doxygen compound kinds are recognized and produce a warning, but no output pages are generated for them.

8. **Language-specific features** — Qt signals/slots, C# properties/events, Objective-C protocols/categories, and IDL services are recognized and produce warnings but are not parsed into the IR.
