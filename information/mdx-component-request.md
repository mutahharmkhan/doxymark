# MDX Component Interface Specification

Custom MDX components used in the Fumadocs output. `<Tabs>`, `<Tab>`, and `<Callout>` are built-in Fumadocs components. All custom components (`<ApiMember>`, `<ApiLink>`, `<ApiSummary>`, `<TypeUsedBy>`, `<CallbackSignature>`, `<RelatedHeaders>`, `<SourceLink>`, `<ModuleOverview>`, `<Collapsible>`) need to be implemented in the Fumadocs site. In the markdown preset, each degrades to plain markdown.

---

## `<ApiMember>` (Custom)

Wraps each individual API member (function, enum, struct, typedef, macro, variable, friend).

### Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `kind` | `"function" \| "enum" \| "struct" \| "typedef" \| "macro" \| "variable" \| "friend"` | Yes | The type of API member |
| `name` | `string` | Yes | The symbol name |

### Behavior

- Wraps markdown children (not props-based rendering)
- The anchor `{#name}` and `### name` heading are inside the children
- Replaces `---` horizontal rule separators between members

### Suggested Styling

- Bordered card with colored left accent by `kind` (e.g., blue for function, green for enum)
- Optional icon or badge showing the member kind
- CSS class hooks: `.api-member`, `.api-member-function`, `.api-member-enum`, etc.

### Example Usage

```mdx
<ApiMember kind="function" name="lv_obj_create">

{#lv_obj_create}
### lv_obj_create

```c
lv_obj_t * lv_obj_create(lv_obj_t * parent)
```

Create a new object on a parent.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| **[in]** `parent` | `lv_obj_t *` | Pointer to parent object |

**Returns:** `lv_obj_t *` — Pointer to the created object

</ApiMember>
```

---

## `<ApiLink>` (Custom)

Renders a cross-reference link to another API symbol.

### Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `name` | `string` | Yes | The symbol name to link to |

### Behavior

- Resolves the symbol name against `api-index.json` to produce a link
- If children are provided, uses them as the display text
- If no children, displays the `name` prop as the link text

### Example Usage

```mdx
<ApiLink name="lv_obj_t" />
<ApiLink name="stdio.h">"stdio.h"</ApiLink>
```

---

## `<Tabs>` / `<Tab>` (Built-in Fumadocs)

Built-in components from `fumadocs-ui/components/tabs` — no custom implementation needed.

Used by the `--auto-group` CLI flag to group getter/setter functions into tabbed panels. Emitted when a file has functions in 2+ categories (Setters, Getters, Other).

### Example Usage

```mdx
<Tabs items={["Setters", "Getters", "Other"]}>
<Tab value="Setters">

<ApiMember kind="function" name="lv_arc_set_start_angle">
...
</ApiMember>

<ApiMember kind="function" name="lv_arc_set_end_angle">
...
</ApiMember>

</Tab>
<Tab value="Getters">

<ApiMember kind="function" name="lv_arc_get_angle_start">
...
</ApiMember>

</Tab>
<Tab value="Other">

<ApiMember kind="function" name="lv_arc_create">
...
</ApiMember>

</Tab>
</Tabs>
```

---

## `<Callout>` (Built-in Fumadocs)

Built-in component from `fumadocs-ui/components/callout` — no custom implementation needed.

Used for notes, warnings, deprecation notices, and other admonition-style sections.

### Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `type` | `"info" \| "warn" \| "error"` | Yes | The callout style |

### Mapping

| Doxygen annotation | Callout type |
|--------------------|--------------|
| `@note` | `info` |
| `@warning` | `warn` |
| `@deprecated` | `error` |
| `@attention`, `@important` | `warn` |
| `@remark`, `@pre`, `@post`, `@invariant` | `info` |

### Example Usage

```mdx
<Callout type="info">
This is a note.
</Callout>

<Callout type="warn">
**Attention:** Must initialize before use.
</Callout>

<Callout type="error">
**Deprecated:** Use lv_obj_set_style_width instead.
</Callout>
```

---

## `<Collapsible>` (Custom, conditional)

Wraps Doxygen named member groups (`@name` blocks) in an expandable/collapsible section. Only emitted when the Doxygen XML contains `<membergroup>` elements — not triggered by LVGL's current XML.

### Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `title` | `string` | Yes | Displayed heading text |
| `defaultOpen` | `boolean` | No (default: `false`) | Whether expanded initially |

### Behavior

- Wraps markdown children in an expandable/collapsible section
- Can implement with `<details>/<summary>` or React state
- Title appears as the clickable toggle header

### Example Usage

```mdx
<Collapsible title="Widget functions" defaultOpen>

## Widget functions

Some group description here.

## Functions

<ApiMember kind="function" name="lv_widget_create">
...
</ApiMember>

</Collapsible>
```

---

## `<ApiSummary>` (Custom)

Displays API surface statistics at the top of every file page. Only non-zero counts are passed as props.

### Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `functions` | `number` | No | Number of functions |
| `enums` | `number` | No | Number of enums |
| `structs` | `number` | No | Number of structs |
| `typedefs` | `number` | No | Number of typedefs |
| `macros` | `number` | No | Number of macros |
| `variables` | `number` | No | Number of variables |

### Behavior

- Renders a styled stats bar with clickable badges linking to `#functions`, `#enums`, etc.
- Zero-count categories are omitted (not passed as props)

### Suggested Styling

- Horizontal badge row, each badge showing count + category name
- Each badge links to the corresponding `## Functions`, `## Enums` section heading
- Muted background, small font

### Example Usage

```mdx
<ApiSummary functions={28} enums={3} structs={2} typedefs={5} macros={12} />
```

**Markdown fallback:** `> **API Surface:** 28 functions · 3 enums · 2 structs · 5 typedefs · 12 macros`

---

## `<TypeUsedBy>` (Custom)

Shows a reverse index of functions that accept a given type as a parameter. Appears after typedef, struct, and enum definitions. Skipped for "hub" types referenced from 30+ files.

### Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `name` | `string` | Yes | The type name |
| `count` | `number` | Yes | Number of functions using this type |

### Behavior

- Wraps markdown children (a bullet list of function references)
- Each child is a markdown bullet: `` - `function_name` — param `param_name` ``

### Suggested Styling

- Collapsible or toggleable section
- Subtle styling to avoid overwhelming the page

### Example Usage

```mdx
<TypeUsedBy name="lv_arc_mode_t" count={2}>

- `lv_arc_set_mode` — param `type`
- `lv_arc_get_mode` — param `mode`

</TypeUsedBy>
```

**Markdown fallback:** `**Used by:** \`lv_arc_set_mode\` (param \`type\`), \`lv_arc_get_mode\` (param \`mode\`)`

---

## `<CallbackSignature>` (Custom)

Shows the full signature of a callback typedef inline in function parameter tables. Appears in the Type column when a parameter's type is a function pointer typedef.

### Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `name` | `string` | Yes | The callback typedef name |
| `signature` | `string` | Yes | The full function pointer signature |

### Behavior

- Renders as a subtle inline annotation beneath or beside the type link
- Small font, muted color to avoid table clutter

### Example Usage

```mdx
| `cb` | <ApiLink name="lv_event_cb_t" /> <CallbackSignature name="lv_event_cb_t" signature="void (*)(lv_event_t *e)" /> | The event callback |
```

**Markdown fallback:** `` `lv_event_cb_t` → `void (*)(lv_event_t *e)` ``

---

## `<RelatedHeaders>` (Custom)

Banner at the top of a file page linking to the counterpart public or private header.

### Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `name` | `string` | Yes | The counterpart header file name |
| `path` | `string` | Yes | The page path to the counterpart |
| `isPrivate` | `boolean` | Yes | Whether the **current** page is the private header |

### Behavior

- On a public page (`isPrivate={false}`): shows "Internal implementation: lv_arc_private.h ->"
- On a private page (`isPrivate={true}`): shows "<- Public API: lv_arc.h"

### Suggested Styling

- Top-of-page banner with a subtle background
- Left/right arrow icon depending on direction

### Example Usage

```mdx
<RelatedHeaders name="lv_arc_private.h" path="/widgets/arc/lv_arc_private_h" isPrivate={false} />
```

**Markdown fallback:** `> **See also:** [lv_arc_private.h](path) (internal types)`

---

## `<SourceLink>` (Custom)

Small link per function/member pointing to the source code. Only rendered when `--source-url` CLI flag is provided.

### Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `file` | `string` | Yes | Source file path |
| `line` | `number` | Yes | Line number in source |
| `url` | `string` | Yes | Full URL to the source line |

### Behavior

- Renders a small, muted link at the bottom of each function/member

### Example Usage

```mdx
<SourceLink file="src/widgets/lv_arc.h" line={47} url="https://github.com/lvgl/lvgl/blob/master/src/widgets/lv_arc.h#L47" />
```

**Markdown fallback:** `*Source: [lv_arc.h:47](url)*`

---

## `<ModuleOverview>` (Custom)

Module landing page content for `index.mdx` files generated per directory. Wraps a table of headers with descriptions and API counts.

### Behavior

- Wraps markdown children (a table of headers)
- Generated automatically for each output directory

### Suggested Styling

- Overview card/table layout
- Could highlight "hub" types (types with high cross-file usage)

### Example Usage

```mdx
---
title: Widgets
description: API reference for the widgets module
---

<ModuleOverview>

| Header | Description | Functions | Types |
|--------|-------------|-----------|-------|
| [lv_arc.h](./lv_arc_h) | Arc widget | 28 | 2 |
| [lv_bar.h](./lv_bar_h) | Bar widget | 15 | 1 |

</ModuleOverview>
```

**Markdown fallback:** Plain `# Widgets` heading with the same table, no wrapper component.
