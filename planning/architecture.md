# doxygen-to-mdx — Architecture Plan

## Design Principles

1. **Parser is the product.** The Doxygen XML parser is the hard, reusable part. It should work for any C/C++ project, not just LVGL.
2. **Renderer is configuration.** Output format is controlled by swappable template sets. The default produces universal markdown. Framework-specific output (Fumadocs, Docusaurus, MkDocs) is achieved by overriding templates.
3. **Modular from day one.** Clean boundaries between parser, IR, renderer, and CLI so the tool can be open-sourced and extended without refactoring.
4. **api-index.json is a first-class output.** The symbol-to-URL index is always generated alongside the markdown files. It enables cross-referencing from guide pages (e.g. `<ApiLink name="lv_obj_create" />`).

---

## System Architecture

```
┌─────────────────────────────────┐
│  Parser (the engine)            │  Generic — never changes per project
│  Doxygen XML → IR objects       │
│  + api-index.json (relative)    │  Always produced as side effect
└──────────────┬──────────────────┘
               │
               │  IR (typed TypeScript objects, JSON-serializable)
               │
┌──────────────▼──────────────────┐
│  Renderer (templated)           │  Swappable via TemplateSet
│  IR → .md / .mdx files          │
│                                 │
│  Default: plain markdown        │
│  Override: per-framework config │
└─────────────────────────────────┘
```

### Data Flow

```
C headers with /** comments */
        │
   [Doxygen]  (GENERATE_XML=YES, run externally)
        │
   XML files (index.xml + compound XMLs)
        │
   [doxygen-to-mdx parser]
        │
        ├── IR objects (in memory, optionally serializable to JSON)
        ├── api-index.json (symbol → relative path + anchor)
        │
   [doxygen-to-mdx renderer]
        │
        ├── .md/.mdx files (one per header file)
        └── (file extension, frontmatter, component syntax all controlled by templates)
```

---

## Layer 1: Parser

### Input
Doxygen XML output directory containing:
- `index.xml` — master index of all compounds
- `*.xml` — one compound file per header/class/namespace

### Output
Typed IR objects + `api-index.json`

### What the parser handles

| Doxygen XML element | Parser responsibility |
|--------------------|-----------------------|
| `index.xml` | Enumerate all compounds, filter by kind (file, struct, etc.) |
| `<compounddef kind="file">` | Extract all members from a header file |
| `<memberdef kind="function">` | Parse signature, params, return type, descriptions |
| `<memberdef kind="enum">` | Parse enum values with descriptions |
| `<memberdef kind="typedef">` | Parse typedef definitions |
| `<memberdef kind="define">` | Parse macros (with optional params for function-like macros) |
| `<memberdef kind="variable">` | Parse global variables |
| `<compounddef kind="struct">` | Parse struct members (followed via `<innerclass>` refs) |
| `<detaileddescription>` | Convert recursive XML DOM to markdown strings |
| `<ref refid="...">` | Resolve cross-references to symbol paths |
| `<parameterlist>` | Cross-reference param descriptions to function params by name |
| Mixed-content types | Linearize `const <ref>lv_obj_t</ref> *` → `const lv_obj_t *` with ref metadata |

### IR Types (the contract)

```ts
// ── Top-level output ──

interface ParseResult {
  files: DoxygenFile[];         // One per header file
  index: SymbolIndex;           // symbol name → relative path#anchor
}

type SymbolIndex = Record<string, string>;
// e.g. { "lv_obj_create": "core/lv_obj_h#lv_obj_create" }

// ── File (one per header) ──

interface DoxygenFile {
  name: string;                 // "lv_obj.h"
  compoundId: string;           // Doxygen refid
  path: string;                 // Relative path: "core/lv_obj.h"
  brief: string;                // Brief description (already markdown)
  description: string;          // Detailed description (already markdown)
  functions: DoxygenFunction[];
  enums: DoxygenEnum[];
  structs: DoxygenStruct[];
  typedefs: DoxygenTypedef[];
  macros: DoxygenMacro[];
  variables: DoxygenVariable[];
}

// ── Members ──

interface DoxygenFunction {
  name: string;
  id: string;
  returnType: TypeRef;
  params: Param[];
  brief: string;
  description: string;
  notes: string[];
  warnings: string[];
  since?: string;
  deprecated?: string;
  seeAlso: string[];
  isStatic: boolean;
}

interface Param {
  name: string;
  type: TypeRef;
  description: string;          // From <parameterlist>, matched by name
  defaultValue?: string;
}

interface TypeRef {
  text: string;                 // Full text: "const lv_obj_t *"
  refs: SymbolRef[];            // Embedded references: [{ name: "lv_obj_t", path: "..." }]
}

interface SymbolRef {
  name: string;
  refid: string;                // Doxygen refid for resolution
  path?: string;                // Resolved relative path (filled during index build)
}

interface DoxygenEnum {
  name: string;
  id: string;
  brief: string;
  description: string;
  values: EnumValue[];
}

interface EnumValue {
  name: string;
  id: string;
  brief: string;
  description: string;
  initializer?: string;         // e.g. "= 0x01"
}

interface DoxygenStruct {
  name: string;
  id: string;
  brief: string;
  description: string;
  members: StructMember[];
}

interface StructMember {
  name: string;
  type: TypeRef;
  brief: string;
  description: string;
}

interface DoxygenTypedef {
  name: string;
  id: string;
  type: TypeRef;                // What it aliases
  brief: string;
  description: string;
}

interface DoxygenMacro {
  name: string;
  id: string;
  params?: string[];            // For function-like macros
  initializer?: string;         // The macro body/value
  brief: string;
  description: string;
}

interface DoxygenVariable {
  name: string;
  id: string;
  type: TypeRef;
  brief: string;
  description: string;
}
```

### Description-to-Markdown Conversion

The parser handles description conversion internally. The ~20 XML element types in `<detaileddescription>` are converted to markdown strings before they reach the IR:

| XML Element | Markdown Output |
|-------------|----------------|
| `<para>` | Paragraph (double newline) |
| `<ref>` | `symbolRef` placeholder (renderer decides format) |
| `<emphasis>` | `*italic*` |
| `<bold>` | `**bold**` |
| `<computeroutput>` | `` `code` `` |
| `<programlisting>` | ` ```c\n...\n``` ` |
| `<orderedlist>` | `1. item` |
| `<itemizedlist>` | `- item` |
| `<simplesect kind="return">` | Extracted to function's return field |
| `<simplesect kind="note">` | Extracted to function's notes array |
| `<simplesect kind="warning">` | Extracted to function's warnings array |
| `<simplesect kind="since">` | Extracted to function's since field |
| `<simplesect kind="deprecated">` | Extracted to function's deprecated field |
| `<simplesect kind="see">` | Extracted to function's seeAlso array |
| `<parameterlist>` | Extracted to function's params descriptions |
| `<ulink url="...">` | `[text](url)` |
| `<table>` | GFM table |

**Key design decision:** Cross-references (`<ref>`) in descriptions are stored as `SymbolRef` objects in the IR, not as formatted strings. The renderer decides how to format them (plain markdown link vs `<ApiLink>` component vs something else).

---

## Layer 2: Renderer

### Template Set Interface

```ts
interface TemplateSet {
  /** File extension for output files */
  extension: '.md' | '.mdx';

  /** Wrap an entire page: frontmatter + content sections */
  page(file: DoxygenFile, renderedSections: string): string;

  /** Render a single function */
  function(fn: DoxygenFunction, ctx: RenderContext): string;

  /** Render a single enum */
  enum(en: DoxygenEnum, ctx: RenderContext): string;

  /** Render a single struct */
  struct(st: DoxygenStruct, ctx: RenderContext): string;

  /** Render a single macro */
  macro(mac: DoxygenMacro, ctx: RenderContext): string;

  /** Render a single typedef */
  typedef(td: DoxygenTypedef, ctx: RenderContext): string;

  /** Render a single variable */
  variable(v: DoxygenVariable, ctx: RenderContext): string;

  /** Format a cross-reference to another symbol */
  symbolRef(ref: SymbolRef, displayText?: string): string;

  /** Section heading for grouping members */
  sectionHeading(title: string, level: number): string;

  /** How to render an anchor for deep linking */
  anchor(id: string): string;
}

interface RenderContext {
  /** The file this member belongs to */
  file: DoxygenFile;
  /** Full symbol index for resolving cross-refs */
  index: SymbolIndex;
  /** URL prefix for the API section */
  urlPrefix: string;
}
```

### Default Template Set (ships with the tool)

Produces clean, universal markdown:

```md
# lv_obj.h

Brief description of the file.

## Functions

### lv_obj_create

\`\`\`c
lv_obj_t * lv_obj_create(lv_obj_t * parent)
\`\`\`

Create a base object (a rectangle).

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `parent` | `lv_obj_t *` | pointer to a parent object |

**Returns:** `lv_obj_t *` — pointer to the new object

---

## Enums

### lv_obj_flag_t

| Value | Description |
|-------|-------------|
| `LV_OBJ_FLAG_HIDDEN` | Make the object hidden |
| `LV_OBJ_FLAG_CLICKABLE` | Make the object clickable |

---
```

Symbol references default to plain markdown links: `[lv_obj_t](/api/core/lv_obj_h#lv_obj_t)`

### Fumadocs Template Override (LVGL-specific, separate config)

Overrides only what's needed:

```ts
const fumadocsTemplates: Partial<TemplateSet> = {
  extension: '.mdx',

  page(file, sections) {
    return [
      '---',
      `title: ${file.name}`,
      `description: API reference for ${file.name}`,
      '---',
      '',
      sections,
    ].join('\n');
  },

  symbolRef(ref, displayText) {
    return `<ApiLink name="${ref.name}" />`;
  },

  anchor(id) {
    return `{#${id}}`;
  },
};
```

Everything else (function rendering, enum rendering, etc.) falls through to the default templates.

---

## api-index.json

Generated by the parser as a side effect. Contains **relative** paths — the renderer/config applies a URL prefix.

### Format

```json
{
  "meta": {
    "generator": "doxygen-to-mdx",
    "version": "1.0.0",
    "generatedAt": "2026-02-19T12:00:00Z",
    "symbolCount": 2847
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

### Usage by consumers

The `<ApiLink>` component (or any equivalent) reads this JSON and constructs full URLs:

```
urlPrefix + "/" + symbol.path + "#" + symbol.anchor
→ "/api/core/lv_obj_h#lv_obj_create"
```

The URL prefix is set by the consuming application, not by the tool. This keeps the index framework-agnostic.

---

## CLI Interface

```bash
# Basic usage (default markdown output)
npx doxygen-to-mdx \
  --input ./doxygen-xml \
  --output ./docs/api

# With symbol index
npx doxygen-to-mdx \
  --input ./doxygen-xml \
  --output ./docs/api \
  --index ./api-index.json

# With a template preset
npx doxygen-to-mdx \
  --input ./doxygen-xml \
  --output ./docs/api \
  --index ./api-index.json \
  --preset fumadocs

# With a custom template file
npx doxygen-to-mdx \
  --input ./doxygen-xml \
  --output ./docs/api \
  --index ./api-index.json \
  --templates ./my-templates.ts

# Dump IR to JSON (for debugging or external tools)
npx doxygen-to-mdx \
  --input ./doxygen-xml \
  --dump-ir ./debug/ir.json

# URL prefix for the index
npx doxygen-to-mdx \
  --input ./doxygen-xml \
  --output ./docs/api \
  --index ./api-index.json \
  --url-prefix /api

# Verbose logging
npx doxygen-to-mdx \
  --input ./doxygen-xml \
  --output ./docs/api \
  --verbose

# Dry run (show what would be generated without writing)
npx doxygen-to-mdx \
  --input ./doxygen-xml \
  --output ./docs/api \
  --dry-run
```

### CLI Options

| Flag | Required | Default | Description |
|------|----------|---------|-------------|
| `--input` | Yes | — | Path to Doxygen XML output directory |
| `--output` | Yes | — | Path to write markdown files |
| `--index` | No | — | Path to write api-index.json |
| `--preset` | No | `markdown` | Template preset: `markdown`, `fumadocs`, `docusaurus` |
| `--templates` | No | — | Path to custom template set file |
| `--url-prefix` | No | `""` | URL prefix for symbol index paths |
| `--dump-ir` | No | — | Dump parsed IR to JSON file (for debugging) |
| `--verbose` | No | `false` | Detailed logging |
| `--dry-run` | No | `false` | Preview output without writing files |

---

## Project Structure

```
doxygen-to-mdx/
├── src/
│   ├── parser/
│   │   ├── types.ts              # IR type definitions (the contract)
│   │   ├── index.ts              # Parse index.xml → list of compounds
│   │   ├── compound.ts           # Parse compound XML → DoxygenFile
│   │   ├── members.ts            # Extract members from <sectiondef> blocks
│   │   ├── description.ts        # Convert <detaileddescription> DOM → markdown + extracted fields
│   │   ├── type-ref.ts           # Parse mixed-content type strings with <ref> elements
│   │   └── symbol-index.ts       # Build SymbolIndex from all parsed files
│   │
│   ├── renderer/
│   │   ├── types.ts              # TemplateSet + RenderContext interfaces
│   │   ├── renderer.ts           # Core render loop: IR + templates → file strings
│   │   ├── templates/
│   │   │   └── markdown.ts       # Default plain markdown templates
│   │   └── presets/
│   │       ├── fumadocs.ts       # Fumadocs template overrides
│   │       └── docusaurus.ts     # (future) Docusaurus template overrides
│   │
│   ├── cli.ts                    # CLI entry point (argument parsing, orchestration)
│   └── index.ts                  # Programmatic API entry point
│
├── test/
│   ├── fixtures/                 # Snapshot of real Doxygen XML from LVGL
│   │   ├── index.xml
│   │   ├── lv__obj_8h.xml
│   │   ├── structlv__obj__t.xml
│   │   └── ...
│   ├── parser/                   # Parser unit tests
│   └── renderer/                 # Renderer unit tests
│
├── package.json
├── tsconfig.json
└── README.md
```

---

## Build Phases

### Phase 1: Parser + IR + Index (this is the hard part)

| Step | What | Est. |
|------|------|------|
| 1a | Scaffold TypeScript project, install `fast-xml-parser` | 0.5d |
| 1b | Define IR types in `parser/types.ts` | 0.5d |
| 1c | Parse `index.xml` → list of compound refs | 0.5d |
| 1d | Parse compound files → extract all member types | 2d |
| 1e | Description-to-markdown converter (~20 element types) | 1.5d |
| 1f | Type ref parser (mixed content with `<ref>` elements) | 0.5d |
| 1g | Struct inlining (follow `<innerclass>` refs) | 1d |
| 1h | Cross-reference resolution + symbol index generation | 1d |
| 1i | Test against real LVGL Doxygen XML, fix edge cases | 2d |
| | **Subtotal** | **~9-10 days** |

### Phase 2: Default Renderer + CLI

| Step | What | Est. |
|------|------|------|
| 2a | Define TemplateSet interface + RenderContext | 0.5d |
| 2b | Implement default markdown templates | 1.5d |
| 2c | Core render loop (IR → file strings) | 1d |
| 2d | CLI (arg parsing, orchestration, file writing) | 1d |
| 2e | Test end-to-end: LVGL XML → markdown files | 1d |
| | **Subtotal** | **~5 days** |

### Phase 3: Fumadocs Preset (LVGL-specific)

| Step | What | Est. |
|------|------|------|
| 3a | Fumadocs template overrides (frontmatter, .mdx, anchors) | 0.5d |
| 3b | `<ApiLink>` symbol ref format | 0.5d |
| 3c | Test against Fumadocs rendering expectations | 1d |
| | **Subtotal** | **~2 days** |

### Total: ~16-17 days

---

## Runtime Dependencies

| Package | Purpose |
|---------|---------|
| `fast-xml-parser` | Parse Doxygen XML files |

That's it. One dependency. No Doxygen installation needed — the tool only reads pre-generated XML.

---

## Open-Source Strategy

1. **Phase 1 + 2 are the open-source package.** Parser + default renderer + CLI = `doxygen-to-mdx` on npm.
2. **Phase 3 ships as a built-in preset.** `--preset fumadocs` is included in the package but is just template overrides.
3. **Users customize by providing their own template set** or forking a preset.
4. **The IR types are the public API contract.** If someone wants to build a completely custom renderer (e.g., for a non-markdown format), they import the parser and types and write their own output layer.
