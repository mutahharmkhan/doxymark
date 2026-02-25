# CLAUDE.md

**Never write any attribution to Claude or AI in any commit or PR messages.**

## Project

`doxygen-to-mdx` — A TypeScript CLI tool that converts Doxygen XML output into Markdown/MDX files and a symbol index (`api-index.json`). Designed to be generic for any C/C++ project.

## Documentation

- `planning/architecture.md` — Finalized architecture decisions, IR types, template interfaces
- `planning/comparison-and-research.md` — Research on prior tools (Moxygen, Doxybook2)
- `information/` — Reference docs on Doxygen XML format, Sphinx/RST, Fumadocs

## Conventions

- TypeScript strict mode, ESM (`"type": "module"`)
- No default exports — use named exports only
- Target: ES2022, NodeNext module resolution
- Single runtime dependency: `fast-xml-parser`
- Test framework: `vitest`
- All IR types defined in `src/parser/types.ts` — this is the contract between parser and renderer

## Build & Test

```bash
npm install          # Install dependencies
npx vitest           # Run tests
npx tsx src/cli.ts   # Run CLI during development
npm run build        # Compile TypeScript
```

## CLI Usage

```bash
npx tsx src/cli.ts --input <dir> --output <dir> [options]
```

### Options

| Flag | Description |
|------|-------------|
| `--input, -i <dir>` | Doxygen XML output directory (required) |
| `--output, -o <dir>` | Output directory for markdown files |
| `--index <file>` | Path to write `api-index.json` |
| `--preset <name>` | Template preset: `markdown` (default), `fumadocs` |
| `--auto-group` | Group getter/setter functions in tabs (Fumadocs) or subheadings (Markdown) |
| `--source-url <base>` | Base URL for source code links (e.g., `https://github.com/lvgl/lvgl/blob/master/src`). Enables `<SourceLink>` components per function/member |
| `--dump-ir <file>` | Dump parsed IR to JSON file |
| `--validate` | Check for unresolved cross-references |
| `--verbose, -v` | Detailed logging |
| `--dry-run` | Preview without writing files |
| `--generate-templates <dir>` | Dump default templates for customization |

### LVGL Example

The `lvgldocs/` directory contains a copy of the LVGL source. Doxygen XML is pre-generated at `lvgldocs/docs/doxygen/doxygen-xml/`.

```bash
# Generate Fumadocs MDX with auto-grouped getter/setter tabs and source links
npx tsx src/cli.ts \
  --input lvgldocs/docs/doxygen/doxygen-xml \
  --output lvgldocs/output \
  --preset fumadocs \
  --auto-group \
  --source-url https://github.com/lvgl/lvgl/blob/master/src

# Generate plain Markdown
npx tsx src/cli.ts \
  --input lvgldocs/docs/doxygen/doxygen-xml \
  --output lvgldocs/output \
  --preset markdown \
  --auto-group
```
