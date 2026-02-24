# Template System Guide

This document describes the doxygen-to-mdx template system: what it does, what the current fumadocs template does, what data is available for templates, and how to build new ones.

## How Rendering Works

The tool has three layers:

1. **Parser** — reads Doxygen XML, produces typed IR objects and a symbol index
2. **Renderer** — iterates IR objects, calls template methods in order, writes output files
3. **TemplateSet** — the set of functions that produce the actual text content

The renderer owns the control flow. It decides which compounds to render, what order to render members in, and how to organize sections. The template methods are called by the renderer to produce the text for each piece.

A template author does not control file output paths, section ordering, or which members get rendered. They control the text output for each individual piece: pages, members, anchors, cross-references.

## Data Flow

```
ParseResult (from parser)
  ├── compounds: DoxygenCompound[]   (the IR objects)
  ├── files: DoxygenFile[]           (file compounds only, subset of compounds)
  ├── index: SymbolIndex             (symbol name → path + anchor + kind)
  └── warnings: string[]

    ↓ passed to render(parseResult, templates)

Renderer iterates compounds:
  for each compound:
    routes by compound.kind → renderFile / renderClass / renderNamespace / renderGroup / renderPage
    calls template methods (page, function, enum, struct, etc.)
    writes { path, content } to output

    ↓

RenderedOutput
  └── files: { path: string, content: string }[]
```

## What the Renderer Does (Not Customizable)

These behaviors are fixed in `renderer.ts`. Templates cannot change them:

- **File routing**: Each compound produces one output file. The path is `filePathToPagePath(compound.path) + templates.extension`. The `filePathToPagePath` function replaces dots with underscores (e.g., `core/lv_obj.h` → `core/lv_obj_h`).
- **Section ordering**: Members are always rendered in this order: Functions, Enums, Structs, Typedefs, Macros, Variables. Each non-empty section gets a heading via `sectionHeading()`.
- **Empty file skipping**: File compounds with zero members are skipped (return null). Group, class, namespace, and page compounds are always rendered.
- **Class access sections**: Class compounds iterate `accessSections` (public/protected/private), rendering each access level's members with a title prefix (e.g., "Public Functions", "Protected Enums").
- **Friends section**: Class friends are rendered after access sections under a "Friends" heading.
- **RenderContext creation**: For non-file compounds (class, namespace, group), the renderer creates a synthetic `RenderContext` using `makeCtx()`. This means `ctx.file` is a stub that carries the compound's name, path, brief, and description but has empty member arrays.

## The TemplateSet Interface

Every template set must implement all methods. In practice, you spread `markdownTemplates` and override what you need.

```ts
interface TemplateSet {
  // ── Output format ──
  extension: ".md" | ".mdx";

  // ── Page-level templates ──
  // Called once per output file. Receives the compound data and the
  // pre-rendered member sections as a single joined string.
  page(file: DoxygenFile, renderedSections: string): string;
  classPage(cls: DoxygenClassCompound, renderedSections: string, ctx: RenderContext): string;
  namespacePage(ns: DoxygenNamespaceCompound, renderedSections: string, ctx: RenderContext): string;
  groupPage(group: DoxygenGroupCompound, renderedSections: string, ctx: RenderContext): string;
  docsPage(page: DoxygenPageCompound): string;

  // ── Member-level templates ──
  // Called once per member. Must return the full rendered text for that member,
  // including anchor, heading, code block, description, tables, separator, etc.
  // The `this` binding points to the TemplateSet, so you can call this.anchor(),
  // this.symbolRef(), etc.
  function(this: TemplateSet, fn: DoxygenFunction, ctx: RenderContext): string;
  enum(this: TemplateSet, en: DoxygenEnum, ctx: RenderContext): string;
  struct(this: TemplateSet, st: DoxygenStruct, ctx: RenderContext): string;
  macro(this: TemplateSet, mac: DoxygenMacro, ctx: RenderContext): string;
  typedef(this: TemplateSet, td: DoxygenTypedef, ctx: RenderContext): string;
  variable(this: TemplateSet, v: DoxygenVariable, ctx: RenderContext): string;
  friend(this: TemplateSet, f: DoxygenFriend, ctx: RenderContext): string;

  // ── Utility templates ──
  // Called by the renderer and by other template methods.
  symbolRef(ref: SymbolRef, displayText?: string): string;
  sectionHeading(title: string, level: number): string;
  anchor(id: string): string;
}
```

### RenderContext

Passed to all member-level and most page-level template methods:

```ts
interface RenderContext {
  file: DoxygenFile;      // The "current page" (synthetic for class/namespace/group)
  index: SymbolIndex;     // Full symbol index for resolving cross-references
}
```

`ctx.index` is a `Record<string, SymbolIndexEntry>` where each entry has:
- `path: string` — relative page path (e.g., `"core/lv_obj_h"`)
- `anchor: string` — element ID within the page (e.g., `"lv_obj_create"`)
- `kind: string` — member kind: `"function"`, `"struct"`, `"enum"`, `"typedef"`, `"macro"`, `"variable"`, `"enumvalue"`, `"class"`, `"namespace"`, `"group"`, `"page"`

## IR Types Reference

These are the TypeScript types your template methods receive. All fields documented below.

### Compound Types

#### DoxygenFile

Represents a single header file.

| Field | Type | Description |
|-------|------|-------------|
| `kind` | `"file"` | Discriminant |
| `name` | `string` | File name: `"lv_obj.h"` |
| `compoundId` | `string` | Doxygen refid |
| `path` | `string` | Relative path: `"core/lv_obj.h"` |
| `brief` | `string` | Brief description (already markdown) |
| `description` | `string` | Detailed description (already markdown) |
| `functions` | `DoxygenFunction[]` | All functions declared in this file |
| `enums` | `DoxygenEnum[]` | All enums declared in this file |
| `structs` | `DoxygenStruct[]` | All structs declared in this file |
| `typedefs` | `DoxygenTypedef[]` | All typedefs declared in this file |
| `macros` | `DoxygenMacro[]` | All macros declared in this file |
| `variables` | `DoxygenVariable[]` | All variables declared in this file |

#### DoxygenClassCompound

Represents a C++ class.

| Field | Type | Description |
|-------|------|-------------|
| `kind` | `"class"` | Discriminant |
| `name` | `string` | Fully qualified class name |
| `compoundId` | `string` | Doxygen refid |
| `path` | `string` | Relative path |
| `brief` | `string` | Brief description (markdown) |
| `description` | `string` | Detailed description (markdown) |
| `templateParams` | `TemplateParam[]?` | Template parameters if templated class |
| `baseClasses` | `BaseClassRef[]` | Base classes with access specifier and virtual flag |
| `derivedClasses` | `DerivedClassRef[]` | Derived classes |
| `accessSections` | `AccessSection[]` | Members grouped by public/protected/private |
| `friends` | `DoxygenFriend[]` | Friend declarations |
| `isAbstract` | `boolean?` | Whether class is abstract |
| `additionalSections` | `Record<string, string[]>` | Custom doc sections (e.g., `@attention`, `@pre`) |

`BaseClassRef` fields: `name`, `refid?`, `protection` (`"public"` | `"protected"` | `"private"`), `virtual` (boolean).

`DerivedClassRef` fields: `name`, `refid?`.

`AccessSection` fields: `access` (`"public"` | `"protected"` | `"private"`), `functions`, `variables`, `typedefs`, `enums`.

#### DoxygenNamespaceCompound

| Field | Type | Description |
|-------|------|-------------|
| `kind` | `"namespace"` | Discriminant |
| `name` | `string` | Namespace name |
| `compoundId` | `string` | Doxygen refid |
| `path` | `string` | Relative path |
| `brief` | `string` | Brief description (markdown) |
| `description` | `string` | Detailed description (markdown) |
| `functions` | `DoxygenFunction[]` | Functions in this namespace |
| `enums` | `DoxygenEnum[]` | Enums in this namespace |
| `structs` | `DoxygenStruct[]` | Structs in this namespace |
| `typedefs` | `DoxygenTypedef[]` | Typedefs in this namespace |
| `variables` | `DoxygenVariable[]` | Variables in this namespace |
| `namespaces` | `string[]` | Nested namespace names |
| `additionalSections` | `Record<string, string[]>` | Custom doc sections |

#### DoxygenGroupCompound

Represents a Doxygen `@defgroup`.

| Field | Type | Description |
|-------|------|-------------|
| `kind` | `"group"` | Discriminant |
| `name` | `string` | Group identifier |
| `compoundId` | `string` | Doxygen refid |
| `path` | `string` | Relative path |
| `title` | `string` | Display title (from `@defgroup title`) |
| `brief` | `string` | Brief description (markdown) |
| `description` | `string` | Detailed description (markdown) |
| `functions` | `DoxygenFunction[]` | Functions in this group |
| `enums` | `DoxygenEnum[]` | Enums in this group |
| `structs` | `DoxygenStruct[]` | Structs in this group |
| `typedefs` | `DoxygenTypedef[]` | Typedefs in this group |
| `macros` | `DoxygenMacro[]` | Macros in this group |
| `variables` | `DoxygenVariable[]` | Variables in this group |
| `innerGroups` | `string[]` | Names of nested subgroups |
| `additionalSections` | `Record<string, string[]>` | Custom doc sections |

#### DoxygenPageCompound

Represents a Doxygen `@page` or `@example`.

| Field | Type | Description |
|-------|------|-------------|
| `kind` | `"page"` | Discriminant |
| `name` | `string` | Page identifier |
| `compoundId` | `string` | Doxygen refid |
| `path` | `string` | Relative path |
| `title` | `string` | Page title |
| `brief` | `string` | Brief description (markdown) |
| `description` | `string` | Full page content (markdown) |

### Member Types

#### DoxygenFunction

| Field | Type | Description |
|-------|------|-------------|
| `name` | `string` | Function name |
| `id` | `string` | Unique ID for anchoring |
| `returnType` | `TypeRef` | Return type with embedded cross-references |
| `params` | `Param[]` | Parameters with types, names, and descriptions |
| `brief` | `string` | Brief description (markdown) |
| `description` | `string` | Detailed description (markdown) |
| `returnDescription` | `string` | Return value description |
| `retvalDescriptions` | `Map<string, string>` | Specific return value descriptions (`@retval`) |
| `exceptions` | `Map<string, string>` | Exception descriptions (`@throws`) |
| `notes` | `string[]` | Notes (`@note`) |
| `warnings` | `string[]` | Warnings (`@warning`) |
| `since` | `string?` | Version introduced (`@since`) |
| `deprecated` | `string?` | Deprecation message (`@deprecated`) |
| `seeAlso` | `string[]` | See also references (`@see`) |
| `isStatic` | `boolean` | Whether static |
| `additionalSections` | `Record<string, string[]>` | Custom doc sections |
| `inbodyDescription` | `string?` | In-body documentation |
| `isConst` | `boolean?` | C++ const qualifier |
| `isConstexpr` | `boolean?` | C++ constexpr |
| `isNoexcept` | `boolean?` | C++ noexcept |
| `isVolatile` | `boolean?` | C++ volatile |
| `isInline` | `boolean?` | C++ inline |
| `isExplicit` | `boolean?` | C++ explicit |
| `virtualKind` | `"non-virtual" \| "virtual" \| "pure-virtual"?` | C++ virtual status |
| `isFinal` | `boolean?` | C++ final |
| `isNodiscard` | `boolean?` | C++ [[nodiscard]] |
| `protection` | `"public" \| "protected" \| "private"?` | Access specifier |
| `argsstring` | `string?` | Raw argument string from Doxygen (e.g., `"(int x, int y)"`) |
| `definition` | `string?` | Full definition string from Doxygen (e.g., `"void MyClass::foo"`) |
| `templateParams` | `TemplateParam[]?` | Template parameters for function templates |

`Param` fields:
- `name: string` — parameter name
- `type: TypeRef` — parameter type with cross-references
- `description: string` — parameter description from `@param`
- `defaultValue?: string` — default value if any
- `direction?: "in" | "out" | "inout"` — parameter direction from `@param[in]`

`TemplateParam` fields:
- `type: TypeRef` — template parameter type (e.g., `typename`, `class`, `int`)
- `name: string` — template parameter name
- `defaultValue?: string` — default value
- `description: string` — description from `@tparam`

#### DoxygenEnum

| Field | Type | Description |
|-------|------|-------------|
| `name` | `string` | Enum name |
| `id` | `string` | Unique ID for anchoring |
| `brief` | `string` | Brief description (markdown) |
| `description` | `string` | Detailed description (markdown) |
| `values` | `EnumValue[]` | Enum values |
| `additionalSections` | `Record<string, string[]>` | Custom doc sections |

`EnumValue` fields:
- `name: string` — value name (e.g., `LV_OBJ_FLAG_HIDDEN`)
- `id: string` — unique ID
- `brief: string` — brief description
- `description: string` — detailed description
- `initializer?: string` — initializer expression (e.g., `"= 0x01"`)

#### DoxygenStruct

| Field | Type | Description |
|-------|------|-------------|
| `name` | `string` | Struct name |
| `id` | `string` | Unique ID for anchoring |
| `brief` | `string` | Brief description (markdown) |
| `description` | `string` | Detailed description (markdown) |
| `members` | `StructMember[]` | Struct data members |
| `functions` | `DoxygenFunction[]` | Struct methods (C++ member functions) |
| `additionalSections` | `Record<string, string[]>` | Custom doc sections |

`StructMember` fields:
- `name: string` — member name
- `type: TypeRef` — member type with cross-references
- `brief: string` — brief description
- `description: string` — detailed description

#### DoxygenTypedef

| Field | Type | Description |
|-------|------|-------------|
| `name` | `string` | Typedef name |
| `id` | `string` | Unique ID for anchoring |
| `type` | `TypeRef` | The aliased type |
| `definition` | `string?` | Full definition string from Doxygen (e.g., `"typedef void(* lv_cb_t) (lv_obj_t *)"`) |
| `argsstring` | `string?` | Raw argument string for function pointer typedefs |
| `brief` | `string` | Brief description (markdown) |
| `description` | `string` | Detailed description (markdown) |
| `additionalSections` | `Record<string, string[]>` | Custom doc sections |

For function pointer typedefs, `type.text` only has the partial type (e.g., `"void(*"`), so templates should prefer `definition` when available for the full signature.

#### DoxygenMacro

| Field | Type | Description |
|-------|------|-------------|
| `name` | `string` | Macro name |
| `id` | `string` | Unique ID for anchoring |
| `params` | `string[]?` | Parameter names for function-like macros (undefined for object-like) |
| `initializer` | `string?` | Macro body/expansion |
| `brief` | `string` | Brief description (markdown) |
| `description` | `string` | Detailed description (markdown) |
| `additionalSections` | `Record<string, string[]>` | Custom doc sections |

#### DoxygenVariable

| Field | Type | Description |
|-------|------|-------------|
| `name` | `string` | Variable name |
| `id` | `string` | Unique ID for anchoring |
| `type` | `TypeRef` | Variable type with cross-references |
| `brief` | `string` | Brief description (markdown) |
| `description` | `string` | Detailed description (markdown) |
| `additionalSections` | `Record<string, string[]>` | Custom doc sections |

#### DoxygenFriend

| Field | Type | Description |
|-------|------|-------------|
| `name` | `string` | Friend name |
| `id` | `string` | Unique ID for anchoring |
| `type` | `TypeRef` | Friend type |
| `brief` | `string` | Brief description (markdown) |
| `description` | `string` | Detailed description (markdown) |

### TypeRef and SymbolRef

These are the cross-reference primitives. They appear in parameter types, return types, typedef targets, struct member types, and variable types.

```ts
interface TypeRef {
  text: string;        // Full rendered text, e.g., "const lv_obj_t *"
  refs: SymbolRef[];   // Symbols that appear in the text and can be linked
}

interface SymbolRef {
  name: string;        // Symbol name, e.g., "lv_obj_t"
  refid: string;       // Doxygen refid for internal resolution
  path?: string;       // Resolved path if symbol is in the index (e.g., "core/lv_obj_h#lv_obj_t")
}
```

The template's `symbolRef()` method decides how to render a `SymbolRef`. The default markdown template renders it as `[name](path)`. The fumadocs template renders it as `<ApiLink name="name" />`.

The `formatTypeRef()` helper in `markdown.ts` handles splitting `TypeRef.text` around embedded refs — it replaces symbol names with the output of `symbolRef()` and wraps remaining text in backticks. This helper is not part of the TemplateSet interface but is used internally by the default templates. Custom templates can re-use it by importing from `markdown.ts`, or implement their own approach.

### additionalSections

Many member types have `additionalSections: Record<string, string[]>`. This captures Doxygen doc commands that don't map to a dedicated IR field — things like `@attention`, `@pre`, `@post`, `@invariant`, or any custom `@xrefitem`. The key is the section kind (e.g., `"attention"`), and the value is an array of text blocks (one per occurrence).

The default markdown template renders these as blockquotes:
```
> **Attention:** The object must be initialized first.
```

### Description Content Reference

All `brief` and `description` fields are pre-rendered to markdown by the parser. Templates receive them as ready-to-use markdown strings. Here is what the parser produces from Doxygen XML elements:

**Inline markup:**
- `<emphasis>` → `*italic*`
- `<bold>` → `**bold**`
- `<computeroutput>` → `` `code` ``
- `<ref>` → `[name](path)` (cross-reference link, resolved via symbol index)
- `<ulink>` → `[text](url)` (external link)
- `<formula>` → `$...$` (inline LaTeX) or `$$...$$` (block LaTeX)
- `<s>`, `<strike>`, `<del>` → `~~strikethrough~~`
- `<underline>` → `<u>text</u>`
- `<subscript>` → `<sub>text</sub>`
- `<superscript>` → `<sup>text</sup>`
- `<linebreak>` → `<br/>`
- `<nonbreakablespace>` → `\u00A0`
- `<emoji>` → Unicode emoji or `:name:` format
- `<anchor>` → `<a id="..."></a>`
- HTML/XML entities (`<copy>`, `<ndash>`, `<Alpha>`, `<le>`, etc.) → Unicode characters

**Block elements:**
- `<para>` → paragraph (double newline separation)
- `<programlisting>` → fenced code block with language detection
- `<verbatim>`, `<preformatted>` → fenced code block
- `<orderedlist>` → numbered list (`1. item`)
- `<itemizedlist>` → bullet list (`- item`)
- `<table>` → markdown table with header row
- `<blockquote>` → blockquote (`> text`)
- `<heading>` → markdown heading (`## text`)
- `<sect1>` through `<sect6>` → nested headings (`##` through `#######`)
- `<variablelist>` → definition list (bold term + indented description)
- `<image>` → `![alt](filename)`
- `<hruler>` → `---`
- `<details>` / `<summary>` → `<details><summary>...</summary>...</details>`
- `<dot>`, `<msc>`, `<plantuml>` → fenced code blocks with diagram language tag
- `<xrefsect>` → blockquote (`> **Title:** text`)

**Structured sections extracted into IR fields (not in description text):**
- `<simplesect kind="return">` → `returnDescription`
- `<simplesect kind="note">` → `notes[]`
- `<simplesect kind="warning">` → `warnings[]`
- `<simplesect kind="since">` → `since`
- `<simplesect kind="deprecated">` → `deprecated`
- `<simplesect kind="see">` → `seeAlso[]`
- `<simplesect kind="author|version|date|copyright|pre|post|invariant|remark|attention|important|par|rcs|todo">` → `additionalSections`
- `<parameterlist kind="param">` → `Param.description` + `Param.direction`
- `<parameterlist kind="retval">` → `retvalDescriptions`
- `<parameterlist kind="exception">` → `exceptions`
- `<parameterlist kind="templateparam">` → `TemplateParam.description`

**Important for MDX templates:** Descriptions may contain bullet lists, code blocks, and tables inside parameter or enum value descriptions. Plain markdown table cells cannot contain these block elements. See `information/table-content-limitations.md` for details. The markdown template uses `sanitizeForTableCell()` to handle this; MDX templates can use JSX table components that support block content in cells.

## What the Current Fumadocs Template Does

The fumadocs preset (`src/renderer/presets/fumadocs.ts`) extends the default markdown templates and overrides six things:

### 1. File Extension

```ts
extension: ".mdx"   // instead of ".md"
```

### 2. YAML Frontmatter on All Pages

Every page-level method (`page`, `classPage`, `namespacePage`, `groupPage`, `docsPage`) adds YAML frontmatter at the top:

```yaml
---
title: lv_obj.h
description: API reference for lv_obj.h
---
```

The title varies by compound type:
- **File**: `file.name` (e.g., `lv_obj.h`)
- **Class**: `cls.name` (e.g., `MyClass`)
- **Namespace**: `ns.name` (e.g., `my_namespace`)
- **Group**: `group.title` (e.g., `Object Styles`)
- **Page**: `page.title`

The description follows the pattern `"API reference for <type> <name>"` except for docs pages which use `page.brief || page.title`.

Special characters in YAML values are auto-quoted with `yamlQuote()` to prevent YAML parsing errors. Values containing `:#<>&*!|>{}'"\[\],@` backtick, or starting with `-` or `?` are wrapped in double quotes with proper escaping.

### 3. Symbol References as MDX Components

```ts
symbolRef(ref: SymbolRef, displayText?: string): string {
  return `<ApiLink name="${ref.name}" />`;
}
```

Instead of markdown links, fumadocs uses an `<ApiLink>` component. This component resolves the symbol at runtime using `api-index.json`. The `displayText` parameter is ignored — the component always uses the symbol name.

This appears wherever a cross-reference is rendered: in parameter types, return types, typedef targets, struct member types, and description text.

### 4. Anchors as MDX Heading IDs

```ts
anchor(id: string): string {
  return `{#${id}}`;
}
```

Instead of `<a id="..."></a>` HTML tags, fumadocs uses the MDX heading ID syntax `{#id}`. This integrates with fumadocs' table of contents generation.

### 5. Page Body

The page body methods largely mirror the markdown templates but without the `# Title` heading (since fumadocs generates the title from frontmatter). They include:
- Brief and description
- Template params (class pages)
- Inheritance chain (class pages)
- Nested namespaces (namespace pages)
- Subgroups (group pages)
- Additional sections
- The pre-rendered member sections

### 6. What It Does NOT Override

These methods fall through to the default markdown templates:
- `function()` — same code block, params table, return info, notes, warnings, etc.
- `enum()` — same values table
- `struct()` — same members table and methods
- `macro()` — same `#define` code block
- `typedef()` — same `typedef` code block
- `variable()` — same type/name code block
- `friend()` — same friend declaration
- `sectionHeading()` — same `## Title` format

This means the fumadocs preset only changes the page wrapper and cross-reference format. All member rendering is identical to plain markdown.

## How to Build a New Template

### Step 1: Create the File

Create a new file in `src/renderer/presets/` (e.g., `mypreset.ts`).

### Step 2: Spread the Base

Always start by spreading `markdownTemplates`:

```ts
import { markdownTemplates } from "../templates/markdown.js";
import type { TemplateSet } from "../types.js";

export const myPreset: TemplateSet = {
  ...markdownTemplates,

  // Your overrides here
};
```

This gives you all 15 methods implemented. You only override what you need.

### Step 3: Choose What to Override

Decide what your target framework needs:

| If you need... | Override... |
|----------------|-------------|
| Different file extension | `extension` |
| Frontmatter on pages | `page`, `classPage`, `namespacePage`, `groupPage`, `docsPage` |
| Custom cross-reference format | `symbolRef` |
| Custom anchor format | `anchor` |
| Different heading style | `sectionHeading` |
| Custom function rendering | `function` |
| Custom enum rendering | `enum` |
| Custom struct rendering | `struct` |
| Custom macro rendering | `macro` |
| Custom typedef rendering | `typedef` |
| Custom variable rendering | `variable` |
| Custom friend rendering | `friend` |

### Step 4: Register the Preset

Add it to `src/cli.ts` in `getTemplateSet()`:

```ts
function getTemplateSet(preset: string): TemplateSet {
  switch (preset) {
    case "fumadocs":
      return fumadocsPreset;
    case "mypreset":
      return myPreset;
    case "markdown":
    default:
      return markdownTemplates;
  }
}
```

And export it from `src/index.ts`:

```ts
export { myPreset } from "./renderer/presets/mypreset.js";
```

### Step 5: Use `this` for Composition

Member-level template methods are bound to the TemplateSet. You can call other template methods via `this`:

```ts
function(fn: DoxygenFunction, ctx: RenderContext): string {
  const parts: string[] = [];
  parts.push(this.anchor(fn.name));  // calls YOUR anchor override
  parts.push(`### ${fn.name}`);
  // ...
  return parts.join("\n");
}
```

This means if you only override `anchor()`, every member template that calls `this.anchor()` will automatically use your override.

### Shared Helpers

The markdown template file exports three helpers you can reuse:

```ts
import { renderDescription, renderAdditionalSections, sanitizeForTableCell } from "../templates/markdown.js";
```

- `renderDescription(brief, description)` — joins brief + description, deduplicating if identical. Returns a string.
- `renderAdditionalSections(sections, parts)` — appends blockquote lines for each additional section to the `parts` array.
- `sanitizeForTableCell(text)` — converts fenced code blocks to inline code and replaces newlines with `<br/>`, making text safe for plain markdown table cells. Not needed for MDX templates that use JSX table components.

The file also has internal helpers (`formatTypeRef`, `formatSignature`, `hasCppAttributes`) that are not exported. If you need type formatting with cross-reference resolution, you'll need to implement your own or modify the exports.

## Renderer Behavior Details

### Section Order and Headings

The renderer calls `sectionHeading(title, level)` before each non-empty member group. The titles and order are:

1. `"Functions"` (level 2)
2. `"Enums"` (level 2)
3. `"Structs"` (level 2)
4. `"Typedefs"` (level 2)
5. `"Macros"` (level 2) — only if the compound has macros (files and groups do; classes don't)
6. `"Variables"` (level 2) — titled `"Members"` when inside a class access section prefix

For class compounds, each section is prefixed with the access level: `"Public Functions"`, `"Protected Enums"`, etc.

### Output File Paths

Output paths are determined by:
```
filePathToPagePath(compound.path) + templates.extension
```

`filePathToPagePath` replaces all dots with underscores:
- `core/lv_obj.h` → `core/lv_obj_h.mdx`
- `widgets/lv_btn.h` → `widgets/lv_btn_h.mdx`
- `MyClass` → `MyClass.mdx` (no dots to replace)

### renderedSections Argument

Page-level templates receive a `renderedSections: string` argument. This is the concatenation of all member sections (headings + member blocks), already fully rendered by calling your member-level template methods. You just place it in the output at the right position.

### Empty Compounds

- **Files**: Skipped if they have zero renderable members.
- **Groups**: Always rendered (may have only subgroups and no direct members).
- **Classes**: Skipped if they have zero access section members and zero friends.
- **Namespaces**: Skipped if they have zero members.
- **Pages**: Always rendered.

## api-index.json

Always generated separately from the template rendering (controlled by `--index` CLI flag). Its format is:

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
    }
  }
}
```

Template authors should be aware of this because:
- The `symbolRef()` method may want to produce output that references this index at runtime (like fumadocs' `<ApiLink>` does).
- The `ctx.index` passed to member templates is the same data. You can look up any symbol by name to get its path and anchor.
- Paths in the index do NOT include file extensions or URL prefixes. Consumers add those at runtime.

## Exported API

The package exports everything a custom template builder needs:

```ts
// Functions
export { parse } from "./parser/index.js";
export { render } from "./renderer/renderer.js";
export { markdownTemplates } from "./renderer/templates/markdown.js";
export { fumadocsPreset } from "./renderer/presets/fumadocs.js";

// All IR types
export type { ParseResult, SymbolIndex, SymbolIndexEntry, DoxygenCompound, DoxygenFile,
  DoxygenClassCompound, DoxygenNamespaceCompound, DoxygenGroupCompound, DoxygenPageCompound,
  DoxygenFunction, DoxygenEnum, DoxygenStruct, DoxygenTypedef, DoxygenMacro, DoxygenVariable,
  DoxygenFriend, TemplateParam, BaseClassRef, DerivedClassRef, AccessSection, Param, TypeRef,
  SymbolRef, EnumValue, StructMember } from "./parser/types.js";

// Warning collector (for custom parse pipelines)
export type { WarningCollector } from "./parser/warnings.js";

// Renderer types
export type { TemplateSet, RenderContext, RenderedOutput, RenderedFile } from "./renderer/types.js";
```

## Example: Minimal Custom Preset

A preset that adds Docusaurus-style frontmatter:

```ts
import { markdownTemplates, renderDescription } from "../templates/markdown.js";
import type { TemplateSet, RenderContext } from "../types.js";
import type { DoxygenFile, DoxygenPageCompound, SymbolRef } from "../../parser/types.js";

export const docusaurusPreset: TemplateSet = {
  ...markdownTemplates,

  extension: ".mdx",

  page(file: DoxygenFile, renderedSections: string): string {
    const parts: string[] = [];
    parts.push("---");
    parts.push(`sidebar_label: ${file.name}`);
    parts.push(`title: ${file.name}`);
    parts.push("---");
    parts.push("");
    const desc = renderDescription(file.brief, file.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }
    parts.push(renderedSections);
    return parts.join("\n");
  },

  // Override classPage, namespacePage, groupPage, docsPage similarly...

  symbolRef(ref: SymbolRef, displayText?: string): string {
    const text = displayText || ref.name;
    if (ref.path) {
      return `[\`${text}\`](/${ref.path}#${ref.anchor || text})`;
    }
    return `\`${text}\``;
  },
};
```

## Checklist for Template Builders

- [ ] Spread `markdownTemplates` as the base
- [ ] Set `extension` to `.md` or `.mdx`
- [ ] Override page-level methods if you need frontmatter or custom page structure
- [ ] Override `symbolRef` if your framework has a custom cross-reference mechanism
- [ ] Override `anchor` if your framework uses a different anchor syntax
- [ ] Override member methods only if you need fundamentally different rendering for them
- [ ] Test with `--dry-run` to preview output without writing
- [ ] Test with `--validate` to check for unresolved cross-references
- [ ] Register the preset in `cli.ts` and export from `index.ts`
- [ ] Handle YAML special characters if generating frontmatter (see `yamlQuote` in fumadocs)
