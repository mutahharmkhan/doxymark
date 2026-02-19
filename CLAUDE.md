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
