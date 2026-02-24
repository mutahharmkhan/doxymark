# LVGL Fumadocs Template Specification

Specification for the doxygen-to-mdx template that produces API reference pages for the LVGL documentation site (lvgl.io/docs). This document defines the desired MDX output format, component usage, and sidebar structure. It serves as the implementation guide for the TypeScript template.

## Context

- **Target site:** lvgl.io/docs (Fumadocs + Next.js)
- **Content type:** Auto-generated API reference from Doxygen XML
- **Scale:** ~574 header file pages, ~2,847 symbols
- **Coexists with:** Hand-written guide pages (from RST-to-MDX conversion)
- **Base template:** Extends current `fumadocsPreset` (which extends `markdownTemplates`)

The current fumadocs preset already handles:
- `.mdx` file extension
- YAML frontmatter on all pages
- `<ApiLink name="symbol" />` for cross-references
- `{#id}` anchor format for Fumadocs heading IDs

This spec adds **member-level rendering overrides** — replacing plain markdown blockquotes with Fumadocs `<Callout>` components, removing `sanitizeForTableCell()`, and adding meta.json generation for sidebar navigation.

---

## Page Structure

### Frontmatter

No changes from current fumadocs preset:

```yaml
---
title: lv_obj.h
description: API reference for lv_obj.h
---
```

Title/description vary by compound type:
- **File:** `file.name` / `"API reference for {file.name}"`
- **Class:** `cls.name` / `"API reference for class {cls.name}"`
- **Group:** `group.title` / `"API reference for {group.title}"`
- **Namespace:** `ns.name` / `"API reference for namespace {ns.name}"`
- **Page:** `page.title` / `page.brief || page.title`

Special characters auto-quoted with `yamlQuote()`.

### Page Body Order

1. Brief description (if present)
2. Detailed description (if present, and not identical to brief)
3. Compound-specific metadata (inheritance chain, subgroups, nested namespaces)
4. Additional sections as Callouts
5. Rendered member sections (in renderer order: Functions, Enums, Structs, Typedefs, Macros, Variables)

No `#` heading — Fumadocs renders the title from frontmatter.

---

## Member Rendering Changes

The current fumadocs preset inherits all member-level templates from `markdownTemplates`. This spec overrides them to use Fumadocs components.

### Notes → `<Callout type="info">`

**Current output (markdown.ts):**
```md
> **Note:** Some note text here.
```

**Target output:**
```mdx
<Callout type="info">
Some note text here.
</Callout>
```

Multiple notes render as separate Callouts.

### Warnings → `<Callout type="warn">`

**Current:**
```md
> **Warning:** Some warning text.
```

**Target:**
```mdx
<Callout type="warn">
Some warning text.
</Callout>
```

### Deprecation → `<Callout type="error">`

**Current:**
```md
> **Deprecated:** Use lv_obj_create_new instead.
```

**Target:**
```mdx
<Callout type="error">
**Deprecated:** Use lv_obj_create_new instead.
</Callout>
```

### Additional Sections → Callouts

The `additionalSections` field captures `@attention`, `@pre`, `@post`, `@invariant`, `@remark`, `@todo`, `@par`, etc.

**Current:**
```md
> **Attention:** The object must be initialized first.
```

**Target — type mapping:**

| Section Kind | Callout Type | Rationale |
|---|---|---|
| `attention` | `warn` | Demands attention, similar to warning |
| `important` | `warn` | Must not be missed |
| `pre` | `info` | Informational precondition |
| `post` | `info` | Informational postcondition |
| `invariant` | `info` | Informational constraint |
| `remark` | `info` | General remark |
| `todo` | `info` | Implementation note |
| `par` (custom title) | `info` | Custom-titled section |

**Output:**
```mdx
<Callout type="warn">
**Attention:** The object must be initialized first.
</Callout>
```

The bold label (`**Attention:**`, `**Pre:**`, etc.) is preserved inside the Callout for clarity.

### Table Cell Content — No Sanitization

**Current behavior:** `sanitizeForTableCell()` flattens code blocks to inline code and replaces newlines with `<br/>`.

**Target behavior:** Do NOT call `sanitizeForTableCell()`. MDX tables support block-level elements (bullet lists, code blocks) inside cells natively. Pass through rich content as-is.

This affects parameter tables, enum value tables, struct member tables, retval tables, and exception tables.

### Cross-References — No Changes

The `symbolRef()` override from fumadocs preset is correct:
```ts
symbolRef(ref: SymbolRef, displayText?: string): string {
  return `<ApiLink name="${ref.name}" />`;
}
```

This appears in parameter types, return types, struct member types, typedef targets, and description text.

### Anchors — No Changes

```ts
anchor(id: string): string {
  return `{#${id}}`;
}
```

### Section Headings — No Changes

```ts
sectionHeading(title: string, level: number): string {
  return "#".repeat(level) + " " + title;
}
```

### Section Separators — No Changes

`---` between members. Keeps visual separation on long API pages.

---

## Complete Member Output Examples

### Function

```mdx
{#lv_obj_create}

### lv_obj_create

```c
lv_obj_t * lv_obj_create(lv_obj_t * parent)
```

Create a new base object on a parent object.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `parent` | <ApiLink name="lv_obj_t" /> `*` | Pointer to the parent object. `NULL` to create on the default screen. |

**Returns:** <ApiLink name="lv_obj_t" /> `*` — Pointer to the created object.

<Callout type="info">
The object is automatically added to the parent's child list.
</Callout>

<Callout type="warn">
Do not call this function from an interrupt context.
</Callout>

**Since:** v8.0

**See also:** <ApiLink name="lv_obj_delete" />, <ApiLink name="lv_obj_clean" />

---
```

### Enum

```mdx
{#lv_obj_flag_t}

### lv_obj_flag_t

Flags that control object behavior.

| Value | Description |
|-------|-------------|
| `LV_OBJ_FLAG_HIDDEN` = 0x0001 | Make the object hidden |
| `LV_OBJ_FLAG_CLICKABLE` = 0x0002 | Make the object clickable by input devices |
| `LV_OBJ_FLAG_SCROLLABLE` = 0x0010 | Make the object scrollable |

<Callout type="info">
Flags can be combined with bitwise OR.
</Callout>

---
```

### Struct

```mdx
{#lv_style_t}

### lv_style_t

```c
struct lv_style_t
```

A style descriptor holding visual properties.

| Member | Type | Description |
|--------|------|-------------|
| `prop_cnt` | `uint16_t` | Number of properties stored |
| `values_and_props` | `void *` | Pointer to property-value array |

<Callout type="warn">
**Attention:** Do not modify struct fields directly. Use the `lv_style_set_*` functions.
</Callout>

---
```

### Macro

```mdx
{#LV_COLOR_MAKE}

### LV_COLOR_MAKE

```c
#define LV_COLOR_MAKE(r8, g8, b8)
```

Create a color from 8-bit RGB components.

---
```

### Typedef

```mdx
{#lv_event_cb_t}

### lv_event_cb_t

```c
typedef void(* lv_event_cb_t)(lv_event_t * e)
```

Callback type for event handlers.

---
```

### Variable

```mdx
{#lv_global}

### lv_global

```c
lv_global_t lv_global
```

Global LVGL state instance.

---
```

---

## Complete Page Example

A full API reference page for a header file:

```mdx
---
title: lv_obj.h
description: API reference for lv_obj.h
---

Core object definitions and functions for the base widget.

## Functions

{#lv_obj_create}

### lv_obj_create

```c
lv_obj_t * lv_obj_create(lv_obj_t * parent)
```

Create a new base object.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `parent` | <ApiLink name="lv_obj_t" /> `*` | Parent object or `NULL` for screen |

**Returns:** <ApiLink name="lv_obj_t" /> `*` — The created object.

---

{#lv_obj_delete}

### lv_obj_delete

```c
void lv_obj_delete(lv_obj_t * obj)
```

Delete an object and all its children.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `obj` | <ApiLink name="lv_obj_t" /> `*` | Object to delete |

<Callout type="warn">
Do not use the object pointer after calling this function.
</Callout>

---

## Enums

{#lv_obj_flag_t}

### lv_obj_flag_t

Object behavior flags.

| Value | Description |
|-------|-------------|
| `LV_OBJ_FLAG_HIDDEN` = 0x0001 | Make the object hidden |
| `LV_OBJ_FLAG_CLICKABLE` = 0x0002 | Make the object clickable |

---

## Structs

{#lv_obj_t}

### lv_obj_t

```c
struct lv_obj_t
```

The base object type. All widgets inherit from this.

| Member | Type | Description |
|--------|------|-------------|
| `parent` | <ApiLink name="lv_obj_t" /> `*` | Parent object |
| `spec_attr` | <ApiLink name="lv_obj_spec_attr_t" /> `*` | Special attributes (allocated on demand) |

---
```

---

## Sidebar Navigation (meta.json)

### The Problem

The doxygen-to-mdx renderer outputs files organized by header file path:
```
API/
├── core/
│   ├── lv_obj_h.mdx
│   ├── lv_obj_style_h.mdx
│   └── lv_obj_tree_h.mdx
├── widgets/
│   ├── lv_btn_h.mdx
│   ├── lv_label_h.mdx
│   └── lv_slider_h.mdx
└── misc/
    ├── lv_color_h.mdx
    └── lv_area_h.mdx
```

Fumadocs needs `meta.json` files in each directory for sidebar ordering and folder titles. **The renderer does not currently produce these.** They must be generated as a post-processing step or added to the renderer.

### meta.json Format

Fumadocs uses this format for sidebar navigation:

**Root meta.json** — defines top-level order:
```json
{
  "pages": [
    "core",
    "widgets",
    "misc"
  ]
}
```

**Subfolder meta.json** — defines folder title and page order:
```json
{
  "title": "Core",
  "pages": [
    "lv_obj_h",
    "lv_obj_style_h",
    "lv_obj_tree_h"
  ]
}
```

### Entry Formats

Entries in the `pages` array can be:

1. **String** — slug only, title auto-formatted from slug:
   ```json
   "lv_obj_h"
   ```
   Auto-formatted title: "Lv Obj H" (not ideal for header file names).

2. **Object** — slug with custom title:
   ```json
   { "slug": "lv_obj_h", "title": "lv_obj.h" }
   ```
   This is **required for API pages** since auto-formatting produces poor titles from header file slugs.

### Recommended Approach

Generate meta.json alongside the MDX files. For each directory in the output:

1. **Folder title:** Capitalize the directory name (e.g., `core` → `"Core"`, `widgets` → `"Widgets"`)
2. **Page entries:** Use object format with `slug` = file stem and `title` = original header file name:
   ```json
   {
     "title": "Core",
     "pages": [
       { "slug": "lv_obj_h", "title": "lv_obj.h" },
       { "slug": "lv_obj_style_h", "title": "lv_obj_style.h" },
       { "slug": "lv_obj_tree_h", "title": "lv_obj_tree.h" }
     ]
   }
   ```
3. **Sort order:** Alphabetical by file name within each directory, unless a custom order makes more sense (e.g., grouping related headers).

### Implementation Options

**Option A: Post-processing script** — After running doxygen-to-mdx, scan the output directory and generate meta.json files. Simple, decoupled.

**Option B: Renderer addition** — Add meta.json generation to the renderer's output. The renderer already knows which files it produces and their paths. Add a `RenderedFile` entry for each directory's meta.json.

**Option C: Template method** — Add a `meta(directory, files)` method to the TemplateSet interface. The template controls the meta.json content format. This is the most flexible but requires a renderer change.

**Recommended:** Option B — the renderer already has all the information needed (compound paths, file names, group titles). Adding meta.json output is a small addition to `render()`.

### Special Case: Groups

Doxygen `@defgroup` compounds represent logical groupings that may not correspond to the file system hierarchy. If groups are rendered as pages, their meta.json entries should use `group.title` as the display title:

```json
{ "slug": "group_obj_styles", "title": "Object Styles" }
```

---

## Components Used

| Component | Used For | How |
|---|---|---|
| `<ApiLink name="..." />` | C symbol cross-references | `symbolRef()` override |
| `<Callout type="info">` | Notes, remarks, pre/post conditions | Function notes, additional sections |
| `<Callout type="warn">` | Warnings, attention, important | Function warnings, additional sections |
| `<Callout type="error">` | Deprecation notices | Function `deprecated` field |
| Standard markdown tables | Parameters, enum values, struct members | Member rendering |
| Fenced code blocks (`c`) | Function signatures, struct/typedef definitions | Member rendering |
| `{#id}` anchors | Per-member heading IDs for deep linking | `anchor()` override |

## Components NOT Used

These exist in the site but aren't relevant for auto-generated API reference:
- `Card` / `Cards` — navigation pages, not API docs
- `Figure` — API docs don't have images
- `Steps` / `Step` — API docs aren't tutorials
- `ConceptCard` — concept overviews, not API reference
- `Kbd` / `KbdGroup` — no keyboard shortcut references
- Lucide icons — no icon usage in API pages
- `<LvglExample>` — guide pages only (from RST conversion)

---

## Implementation Summary

### Methods to Override (from current fumadocsPreset)

| Method | Change | Reason |
|---|---|---|
| `function()` | Replace blockquote notes/warnings/deprecated with Callouts, remove `sanitizeForTableCell` | Richer presentation, MDX-native |
| `enum()` | Remove `sanitizeForTableCell` from value descriptions | MDX handles rich table cells |
| `struct()` | Remove `sanitizeForTableCell` from member descriptions | Same |
| All member methods | Replace `renderAdditionalSections()` behavior with Callout-based rendering | Consistent component usage |

### Methods NOT Overridden

| Method | Reason |
|---|---|
| `page()`, `classPage()`, etc. | Current fumadocs preset page templates are correct |
| `symbolRef()` | Already produces `<ApiLink>` |
| `anchor()` | Already produces `{#id}` |
| `sectionHeading()` | `## Title` format is correct |
| `macro()` | No notes/warnings in macro rendering, no table cells to sanitize |
| `typedef()` | Same as macro |
| `variable()` | Same as macro |
| `friend()` | Same as macro |

### New Functionality

| Feature | Description |
|---|---|
| `meta.json` generation | Produce sidebar metadata for each output directory |
| Callout type mapping | `mapSectionToCalloutType(sectionKind)` helper function |

### Helper Functions Needed

```ts
/** Map Doxygen additional section kinds to Callout types. */
function calloutType(sectionKind: string): "info" | "warn" | "error" {
  switch (sectionKind) {
    case "attention":
    case "important":
      return "warn";
    default:
      return "info";
  }
}

/** Render a Callout component. */
function renderCallout(type: "info" | "warn" | "error", content: string): string {
  return `<Callout type="${type}">\n${content}\n</Callout>`;
}
```

---

## Appendix: ApiLink Component Interface

The `<ApiLink>` component consumed by this template's output has the following interface. The full specification is in `lvglFumaDocs/plans/components-for-lvgl-open.md`.

```tsx
interface ApiLinkProps {
  /** C symbol name exactly as it appears in api-index.json.
   *  Examples: "lv_obj_create", "lv_obj_t", "LV_OBJ_FLAG_HIDDEN" */
  name: string;

  /** Optional display text. If omitted, displays the symbol name. */
  display?: string;
}
```

**Behavior:**
1. Looks up `name` in the symbol index (`api-index.json`)
2. If found → renders `<a href="/docs/open/{version}/API/{path}#{anchor}"><code>{name}</code></a>`
3. If NOT found → renders `<code>{name}</code>` (graceful fallback, never throws)

**Template compatibility:** The current `symbolRef()` override emits `<ApiLink name="${ref.name}" />` and ignores the `displayText` parameter. This is correct — doxygen cross-references should use the raw symbol name. The `display` prop exists for the RST converter's `:cpp:expr:` role, which sometimes includes full expressions as display text.

**Symbol index entry shape** (from `api-index.json`):
```ts
interface SymbolIndexEntry {
  path: string;    // "core/lv_obj_h" — page path, no extension
  anchor: string;  // "lv_obj_create" — element ID for deep linking
  kind: string;    // "function" | "struct" | "enum" | "enumvalue" | "typedef" | "macro" | "variable" | ...
}
```
