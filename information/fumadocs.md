# Fumadocs — Base Knowledge

## What It Is

Fumadocs is a documentation framework built on **Next.js** and **React**. It renders MDX content into polished documentation websites with built-in search, sidebar navigation, table of contents, dark mode, and a component library (`fumadocs-ui`).

In this project, Fumadocs is the **target platform**. The existing LVGL ecosystem docs already run on Fumadocs. We are migrating the open-source library docs (currently Sphinx/RST) into this same system.

## Context7 Library IDs

- `/fuma-nama/fumadocs` — GitHub source (1247 snippets, High reputation, score 79.9)
- `/llmstxt/fumadocs_dev_llms_txt` — Website docs (5842 snippets, High reputation, score 69.4)
- `/llmstxt/fumadocs_dev_llms-full_txt` — Full CLI docs (8889 snippets)

---

## Architecture Overview

Fumadocs has a modular architecture:

| Package | Purpose |
|---------|---------|
| `fumadocs-core` | Headless utilities: source API, page tree, search, breadcrumbs |
| `fumadocs-ui` | React component library: layouts, sidebar, TOC, callouts, code blocks |
| `fumadocs-mdx` | Content source that reads local `.mdx` files via build-time bundling |
| `@fumadocs/mdx-remote` | Content source for **remote** MDX — compiles MDX at request time without a bundler |

---

## Content Sources

Fumadocs supports multiple ways to supply content:

### 1. Fumadocs MDX (local, build-time)

The standard approach. MDX files live in the same repo as the Next.js app. They are processed at build time.

```ts
// source.config.ts
import { defineDocs, defineConfig } from 'fumadocs-mdx/config';

export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    async: true, // Enable lazy loading for large docs
  },
});

export default defineConfig({
  mdxOptions: {
    // Custom MDX options (remark/rehype plugins, etc.)
  },
});
```

### 2. MDX Remote (remote, request-time) — Used by this project

The `@fumadocs/mdx-remote` package compiles MDX content on-the-fly in Server Components. This is what the LVGL ecosystem docs use — content `.mdx` files live in a **separate content repo** and the Fumadocs app fetches and renders them.

```bash
npm install @fumadocs/mdx-remote
```

```tsx
import { createCompiler } from '@fumadocs/mdx-remote';
import { getPage } from './my-content-source';
import { DocsBody, DocsPage } from 'fumadocs-ui/layouts/docs/page';
import { getMDXComponents } from '@/mdx-components';

// Create a compiler instance (reusable)
const compiler = createCompiler({
  // remark/rehype plugins, custom components, etc.
});

export default async function Page({ params }: { params: { slug?: string[] } }) {
  const page = getPage(params.slug);

  // Compile MDX source to JSX at request time
  const compiled = await compiler.compile({
    source: page.content,
  });

  const MdxContent = compiled.body;

  return (
    <DocsPage toc={compiled.toc}>
      <DocsBody>
        <MdxContent components={getMDXComponents()} />
      </DocsBody>
    </DocsPage>
  );
}
```

**Key limitation:** MDX Remote does not support `import`/`export` statements in MDX files. Components must be provided globally via the `components` prop (which is exactly what we do with `<ApiLink>`, `<LvglExample>`, etc.).

### 3. Multiple Sources

Fumadocs can combine multiple content sources into one page tree:

```ts
import { loader, multiple } from 'fumadocs-core/source';
import { docs } from 'fumadocs-mdx:collections/server';
import * as OtherSource from 'fumadocs-mdx:collections/other/server';

export const source = loader(
  multiple({
    root: docs.toFumadocsSource(),
    other: OtherSource.docs.toFumadocsSource(),
  }),
  {
    baseUrl: '/docs',
  },
);
```

---

## Page Tree & Navigation

Fumadocs builds a **page tree** from the content source. Navigation (sidebar) is driven by:

### `meta.json` files

Each directory can have a `meta.json` that controls page ordering and titles:

```json
{
  "title": "Widgets",
  "pages": ["button", "slider", "checkbox", "...rest"]
}
```

- `"...rest"` includes any pages not explicitly listed
- Pages are referenced by filename (without extension)
- Nested directories create nested sidebar sections

### Frontmatter

Each MDX page has YAML frontmatter:

```mdx
---
title: Button Widget
description: Learn how to use the LVGL button widget
---

# Button Widget

Content here...
```

### Page Conventions

- Files named `index.mdx` become the directory's landing page
- The page tree is derived from the filesystem structure
- Frontmatter `title` overrides the filename-derived title
- Custom schemas can be applied to validate/extend frontmatter

---

## Key UI Components

Fumadocs UI provides components used in the rendered docs:

| Component | Purpose |
|-----------|---------|
| `<DocsPage>` | Full page layout with sidebar + TOC |
| `<DocsBody>` | Content area wrapper |
| `<Callout>` | Admonition blocks (note, warning, tip) |
| `<Tab>` / `<Tabs>` | Tabbed content sections |
| `<Accordion>` | Collapsible sections |
| `<Card>` | Styled card component |
| `<TypeTable>` | Property/parameter tables |
| `<Steps>` | Numbered step sequences |

### Callout Syntax (GFM-style)

Fumadocs supports GitHub-flavored callout syntax in MDX:

```mdx
> [!note]
> This is a note.

> [!warning]
> Be careful about this.

> [!tip] Custom Title
> A helpful tip with a custom title.
```

This is what we convert RST admonitions (`.. note::`, `.. warning::`) into.

---

## How This Project Uses Fumadocs

### Content repo (this repo: `lvgl-open-docs`)

```
content/
  docs/        # Guide pages (hand-edited MDX)
  api/         # API reference (generated by doxygen-to-mdx, never hand-edited)
generated/
  api-index.json   # Symbol -> URL mapping
```

### Custom global components (provided via MDX Remote)

Since MDX Remote doesn't support `import` statements, components are injected globally:

| Component | Purpose |
|-----------|---------|
| `<ApiLink name="lv_obj_create" />` | Resolves a C symbol name to a hyperlink using `api-index.json` |
| `<LvglExample name="lv_example_btn_1" />` | Embeds a live WASM example via lazy-loaded iframe |
| `<Accordion>` | Replaces RST `.. toggle::` collapsible sections |

### The flow

1. Content `.mdx` files are committed to this repo
2. The Fumadocs app (separate repo) fetches them via MDX Remote
3. `createCompiler()` compiles each page's MDX source at request time
4. Global components (`<ApiLink>`, `<LvglExample>`) are passed via `getMDXComponents()`
5. The compiled JSX is rendered inside `<DocsPage>` / `<DocsBody>` layouts

---

## MDX Syntax Quick Reference

MDX is a superset of Markdown that allows JSX (React components) inline:

```mdx
---
title: Page Title
---

# Heading

Regular markdown paragraph with **bold** and `code`.

<ApiLink name="lv_obj_create" /> returns a pointer to the new object.

## Examples

<LvglExample name="lv_example_btn_1" />

> [!note]
> Buttons have no new features compared to the base widget.

| Column 1 | Column 2 |
|----------|----------|
| Cell     | Cell     |

```c
lv_obj_t *btn = lv_btn_create(parent);
```
```

**Key rules:**
- No `import`/`export` when using MDX Remote
- Components must be provided globally
- Standard markdown works as-is
- JSX components can be used inline or as blocks
- Frontmatter is YAML between `---` fences

---

## Links for Further Research

- [Fumadocs Documentation](https://fumadocs.dev/)
- [Fumadocs GitHub](https://github.com/fuma-nama/fumadocs)
- [MDX Remote Integration](https://fumadocs.dev/docs/integrations/content/mdx-remote)
- [Source API (Page Tree)](https://fumadocs.dev/docs/headless/source-api)
- [Page Conventions](https://fumadocs.dev/docs/headless/page-conventions)
- [Fumadocs UI Components](https://fumadocs.dev/docs/ui)
- [MDX Official Docs](https://mdxjs.com/)
- Context7: `/fuma-nama/fumadocs` for up-to-date code examples
- Context7: `/llmstxt/fumadocs_dev_llms_txt` for website documentation content
