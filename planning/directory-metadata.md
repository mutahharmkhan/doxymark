# Directory Metadata (meta.json) Generation

**Status:** Planned — execute after core engine testing is complete.

## Problem

The fumadocs preset generates `.mdx` files with frontmatter, but Fumadocs requires a `meta.json` in each directory to drive sidebar navigation (page ordering, display titles, grouping). Without it, users must hand-write these files for every output directory, which defeats the purpose of a one-command pipeline.

## Decision

Build directory metadata generation into the tool as part of the preset system. The assumption is that `--output` points to a dedicated API reference directory, not the root of an entire docs site. The preset owns both the page format and the directory-level metadata that makes those pages navigable.

## Design

### New optional hook on `TemplateSet`

```ts
interface DirectoryEntry {
  fileName: string;   // e.g. "lv_obj_h" (without extension)
  title: string;      // display title from the compound
  kind: string;       // "file" | "class" | "namespace" | "group" | "page"
}

interface TemplateSet {
  // ... existing members ...

  /** Optional: produce a metadata file for a directory given its page entries. */
  directoryMeta?(dirPath: string, entries: DirectoryEntry[]): RenderedFile | null;
}
```

- The `markdown` preset does not implement this (returns nothing).
- The `fumadocs` preset implements it to emit `meta.json` with page ordering and titles.

### Post-pass in the renderer

After all compounds are rendered, `render()` performs a post-pass:

1. Group output files by their parent directory.
2. For each unique directory, collect `DirectoryEntry` items from the files in that directory.
3. Call `templates.directoryMeta(dirPath, entries)` if it exists.
4. Append any returned `RenderedFile` objects to the output.

This requires no changes to `RenderedFile` or `RenderedOutput` — those types already support arbitrary path + content pairs, including JSON files.

### Fumadocs `meta.json` format

Each directory gets a file like:

```json
{
  "title": "Core",
  "pages": ["lv_obj_h", "lv_disp_h", "lv_theme_h"]
}
```

The preset controls ordering strategy (alphabetical by default, potentially configurable later).

## What this does NOT cover

- Merging with hand-written pages outside the output directory.
- Cross-directory navigation or top-level sidebar structure.
- Framework-specific sidebar configs beyond per-directory metadata.

These are the user's responsibility and are outside the scope of a Doxygen conversion tool.
