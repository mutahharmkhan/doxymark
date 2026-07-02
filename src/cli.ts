#!/usr/bin/env node

import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "./parser/index.js";
import type { SourceRoot } from "./parser/utils.js";
import { validateRefs } from "./parser/symbol-index.js";
import { render } from "./renderer/renderer.js";
import { markdownTemplates } from "./renderer/templates/markdown.js";
import { fumadocsPreset } from "./renderer/presets/fumadocs.js";
import type { TemplateSet } from "./renderer/types.js";

interface CliOptions {
  input: string;
  output?: string;
  index?: string;
  preset: string;
  dumpIr?: string;
  validate: boolean;
  verbose: boolean;
  dryRun: boolean;
  autoGroup: boolean;
  sourceUrl?: string;
  rootIntro?: string;
  generateTemplates?: string;
  sourceRoots: SourceRoot[];
  /** Per-root source URL base (e.g. {api: "https://github.com/.../include/lvgl"}). */
  sourceUrlByRoot: Record<string, string>;
  /** Per-root display title for the generated meta.json (e.g. {api: "API"}). */
  titleByRoot: Record<string, string>;
  /** Drop file compounds that have no declarations of their own (shim headers). */
  dropEmptyFiles: boolean;
  /**
   * Basepath prepended to every `symbols[].path` in the emitted api-index.json.
   * The index normally stores paths relative to `--output`; this adds the
   * segment(s) that sit above the roots so consumers can resolve them against
   * a content root deeper than `--output`. E.g. with `--output docs/src/api`
   * and `--url-prefix api`, `public/lv_global_h` is emitted as
   * `api/public/lv_global_h`. Affects only the emitted index strings, not the
   * on-disk file paths. Empty means paths stay relative to `--output`.
   */
  urlPrefix?: string;
}

/**
 * Normalize a `--url-prefix` value into a clean relative segment: strip any
 * leading/trailing slashes the user typed so `api`, `/api`, `api/`, and
 * `/api/` all collapse to `api`. Returns undefined for an empty/all-slash
 * value so callers can treat it as "no prefix". Backslashes are normalized to
 * forward slashes since the result becomes part of a URL-style path.
 */
function normalizeUrlPrefix(value: string): string | undefined {
  const cleaned = value.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "");
  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Parse a `--root NAME=PATH[#GLOB]` argument into a {name, root, filter?} record.
 *
 * NAME must be a URL-safe identifier (it becomes a top-level output directory).
 * PATH may be relative — it gets resolved against the current working directory
 * so the absolute prefix matches Doxygen's <location file="..."> attributes.
 * GLOB, if present, is a basename pattern that limits which files from this
 * root are kept (e.g. "*_private.h" to drop non-private siblings).
 */
function parseRootArg(value: string): SourceRoot {
  const eq = value.indexOf("=");
  if (eq <= 0 || eq === value.length - 1) {
    console.error(`Error: --root must be in the form NAME=PATH[#GLOB], got: ${value}`);
    process.exit(1);
  }
  const name = value.slice(0, eq).trim();
  let rest = value.slice(eq + 1).trim();
  if (!/^[A-Za-z0-9_-]+$/.test(name)) {
    console.error(
      `Error: --root name "${name}" must contain only letters, digits, dashes, or underscores`,
    );
    process.exit(1);
  }
  let filter: string | undefined;
  const hash = rest.indexOf("#");
  if (hash >= 0) {
    filter = rest.slice(hash + 1).trim() || undefined;
    rest = rest.slice(0, hash).trim();
  }
  return { name, root: resolve(rest), ...(filter ? { filter } : {}) };
}

function parseArgs(args: string[]): CliOptions {
  const options: CliOptions = {
    input: "",
    preset: "markdown",
    validate: false,
    verbose: false,
    dryRun: false,
    autoGroup: false,
    sourceRoots: [],
    sourceUrlByRoot: {},
    titleByRoot: {},
    dropEmptyFiles: false,
  };

  function nextArg(flag: string): string {
    const val = args[++i];
    if (val === undefined || val.startsWith("-")) {
      console.error(`Error: ${flag} requires a value`);
      process.exit(1);
    }
    return val;
  }

  let i: number;
  for (i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case "--input":
      case "-i":
        options.input = nextArg(arg);
        break;
      case "--output":
      case "-o":
        options.output = nextArg(arg);
        break;
      case "--index":
        options.index = nextArg(arg);
        break;
      case "--preset":
        options.preset = nextArg(arg);
        break;
      case "--dump-ir":
        options.dumpIr = nextArg(arg);
        break;
      case "--validate":
        options.validate = true;
        break;
      case "--verbose":
      case "-v":
        options.verbose = true;
        break;
      case "--dry-run":
        options.dryRun = true;
        break;
      case "--auto-group":
        options.autoGroup = true;
        break;
      case "--drop-empty-files":
        options.dropEmptyFiles = true;
        break;
      case "--url-prefix":
        options.urlPrefix = normalizeUrlPrefix(nextArg(arg));
        break;
      case "--source-url":
        options.sourceUrl = nextArg(arg);
        break;
      case "--root":
        options.sourceRoots.push(parseRootArg(nextArg(arg)));
        break;
      case "--source-url-for": {
        const value = nextArg(arg);
        const eq = value.indexOf("=");
        if (eq <= 0 || eq === value.length - 1) {
          console.error(`Error: --source-url-for must be in the form NAME=URL, got: ${value}`);
          process.exit(1);
        }
        const rootName = value.slice(0, eq).trim();
        const url = value.slice(eq + 1).trim();
        options.sourceUrlByRoot[rootName] = url;
        break;
      }
      case "--root-title": {
        const value = nextArg(arg);
        const eq = value.indexOf("=");
        if (eq <= 0 || eq === value.length - 1) {
          console.error(`Error: --root-title must be in the form NAME=TITLE, got: ${value}`);
          process.exit(1);
        }
        const rootName = value.slice(0, eq).trim();
        const title = value.slice(eq + 1).trim();
        options.titleByRoot[rootName] = title;
        break;
      }
      case "--root-intro":
        options.rootIntro = nextArg(arg);
        break;
      case "--generate-templates":
        options.generateTemplates = nextArg(arg);
        break;
      case "--help":
      case "-h":
        printHelp();
        process.exit(0);
        break;
      default:
        if (arg.startsWith("-")) {
          console.error(`Unknown option: ${arg}`);
          process.exit(1);
        }
        break;
    }
  }

  return options;
}

function printHelp(): void {
  console.log(`
doxymark — Convert Doxygen XML to Markdown/MDX

Usage:
  doxymark --input <dir> --output <dir> [options]

Options:
  --input, -i <dir>           Doxygen XML output directory (required)
  --output, -o <dir>          Output directory for markdown files
  --index <file>              Path to write api-index.json
  --url-prefix <base>         Basepath prepended to every path in api-index.json. Index paths are
                              normally relative to --output; use this to make them relative to a
                              content root that sits above --output. Leading/trailing slashes are
                              trimmed. Only affects the emitted index strings, not on-disk files.
                              Example: --output docs/src/api --url-prefix api
                                       -> emits api/public/lv_global_h (matches /api/public/... routes)
  --preset <name>             Template preset: markdown (default), fumadocs
  --dump-ir <file>            Dump parsed IR to JSON file
  --validate                  Check for unresolved cross-references
  --verbose, -v               Detailed logging
  --auto-group                Group getter/setter functions in tabs
  --drop-empty-files          Drop file compounds with no declarations (shim/stub headers).
                              Recommended for projects with deprecation shims (e.g. LVGL src/<x>/lv_<x>.h
                              that's just a #warning + #include).
  --source-url <base>         Base URL for source code links (e.g., https://github.com/lvgl/lvgl/blob/master/src).
                              Used when no --source-url-for matches the file's root.
  --source-url-for <name>=<url>
                              Per-root source URL base, keyed by the --root name. Repeatable.
                              Example: --source-url-for api=https://github.com/lvgl/lvgl/blob/master/include/lvgl
                                       --source-url-for api-private=https://github.com/lvgl/lvgl/blob/master/src
  --root <name>=<path>[#<glob>]
                              Map a source tree to a named top-level output directory. Repeatable.
                              Append #<glob> to keep only files whose basename matches the glob.
                              Example: --root api=../lvgl/include/lvgl
                                       --root api-private=../lvgl/src#*_private.h
                              When omitted, the source root is auto-detected via longest common prefix.
  --root-title <name>=<title>
                              Display title for a root's top-level meta.json. Repeatable.
                              Example: --root-title api=API --root-title api-private="API Private"
  --root-intro <file>         MDX file whose content is inserted at top of root index page
  --dry-run                   Preview without writing files
  --generate-templates <dir>  Dump default templates for customization
  --help, -h                  Show this help
`);
}

function getTemplateSet(preset: string): TemplateSet {
  switch (preset) {
    case "fumadocs":
      return fumadocsPreset;
    case "markdown":
    default:
      return markdownTemplates;
  }
}

function log(verbose: boolean, ...args: unknown[]): void {
  if (verbose) {
    console.log(...args);
  }
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));

  // Handle --generate-templates early (doesn't require --input)
  if (options.generateTemplates) {
    generateTemplates(options.generateTemplates, options.dryRun);
    return;
  }

  if (!options.input) {
    console.error("Error: --input is required");
    printHelp();
    process.exit(1);
  }

  if (!existsSync(options.input)) {
    console.error(`Error: Input directory does not exist: ${options.input}`);
    process.exit(1);
  }

  if (!options.output && !options.dumpIr) {
    console.error("Error: At least one of --output or --dump-ir is required");
    process.exit(1);
  }

  // Parse
  log(options.verbose, "Parsing Doxygen XML from:", options.input);
  if (options.sourceRoots.length > 0) {
    log(
      options.verbose,
      "Using configured source roots:",
      options.sourceRoots.map((r) => `${r.name}=${r.root}`).join(", "),
    );
  }
  const parseResult = await parse(options.input, {
    sourceRoots: options.sourceRoots.length > 0 ? options.sourceRoots : undefined,
    dropEmptyFiles: options.dropEmptyFiles,
  });
  log(
    options.verbose,
    `Parsed ${parseResult.files.length} files, ${Object.keys(parseResult.index).length} symbols`,
  );

  // Display warnings
  if (parseResult.warnings.length > 0) {
    console.warn(`${parseResult.warnings.length} warnings during parsing`);
    if (options.verbose) {
      for (const warning of parseResult.warnings) {
        console.warn(`[warn] ${warning}`);
      }
    }
  }

  // Dump IR
  if (options.dumpIr) {
    if (options.dryRun) {
      console.log(`[dry-run] Would write IR to: ${options.dumpIr}`);
    } else {
      mkdirSync(dirname(options.dumpIr), { recursive: true });
      writeFileSync(options.dumpIr, JSON.stringify(parseResult, null, 2));
      log(options.verbose, "Wrote IR to:", options.dumpIr);
    }
  }

  // Validate
  if (options.validate) {
    const { unresolvedCount, unresolvedRefs } = validateRefs(parseResult.compounds);
    for (const ref of unresolvedRefs) {
      console.warn(`Unresolved ref: ${ref.name} (refid: ${ref.refid})`);
    }

    if (unresolvedCount > 0) {
      console.warn(`\n${unresolvedCount} unresolved references found`);
    } else {
      console.log("All cross-references resolved successfully");
    }

    if (parseResult.warnings.length > 0) {
      console.warn(`${parseResult.warnings.length} parser warnings`);
    }
  }

  // Render
  if (options.output) {
    const templates = getTemplateSet(options.preset);
    log(options.verbose, `Using preset: ${options.preset}`);

    let rootIntroContent: string | undefined;
    if (options.rootIntro) {
      if (!existsSync(options.rootIntro)) {
        console.error(`Error: Root intro file does not exist: ${options.rootIntro}`);
        process.exit(1);
      }
      rootIntroContent = readFileSync(options.rootIntro, "utf-8");
      log(options.verbose, "Using root intro from:", options.rootIntro);
    }

    const output = render(parseResult, templates, {
      autoGroupFunctions: options.autoGroup,
      sourceUrlBase: options.sourceUrl,
      sourceUrlByRoot:
        Object.keys(options.sourceUrlByRoot).length > 0 ? options.sourceUrlByRoot : undefined,
      titleByRoot:
        Object.keys(options.titleByRoot).length > 0 ? options.titleByRoot : undefined,
      // When the caller organizes output via --root, skip the top-level
      // index.mdx and meta.json so we don't clobber hand-written content
      // sitting beside the generated subdirs.
      skipRootIndex: options.sourceRoots.length > 0,
      rootIntroContent,
    });

    log(options.verbose, `Rendering ${output.files.length} files`);

    for (const file of output.files) {
      const filePath = join(options.output, file.path);
      if (options.dryRun) {
        console.log(`[dry-run] ${filePath}`);
      } else {
        mkdirSync(dirname(filePath), { recursive: true });
        writeFileSync(filePath, file.content);
        log(options.verbose, `Wrote: ${filePath}`);
      }
    }

    if (!options.dryRun) {
      console.log(`Wrote ${output.files.length} files to ${options.output}`);
    }
  }

  // Write index
  if (options.index) {
    const pkgPath = join(dirname(fileURLToPath(import.meta.url)), "..", "package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf-8"));

    // Symbol paths are stored relative to --output. When --url-prefix is set,
    // prepend it so the emitted paths resolve against a content root that sits
    // above --output (e.g. docs/src for output docs/src/api). Only the emitted
    // strings change; the on-disk pages are untouched.
    const symbols = options.urlPrefix
      ? Object.fromEntries(
          Object.entries(parseResult.index).map(([name, entry]) => [
            name,
            { ...entry, path: `${options.urlPrefix}/${entry.path}` },
          ]),
        )
      : parseResult.index;

    const indexOutput = {
      meta: {
        generator: "doxymark",
        version: pkg.version as string,
        generatedAt: new Date().toISOString(),
        symbolCount: Object.keys(parseResult.index).length,
      },
      symbols,
    };

    if (options.dryRun) {
      console.log(`[dry-run] Would write index to: ${options.index}`);
    } else {
      mkdirSync(dirname(options.index), { recursive: true });
      writeFileSync(options.index, JSON.stringify(indexOutput, null, 2));
      console.log(
        `Wrote api-index.json with ${Object.keys(parseResult.index).length} symbols to ${options.index}`,
      );
    }
  }
}

function generateTemplates(dir: string, dryRun: boolean): void {
  const templateContent = `// Custom template set for doxymark
// Modify these functions to customize the output format.
// See the default templates at src/renderer/templates/markdown.ts

import type { TemplateSet } from "doxymark";

export const customTemplates: Partial<TemplateSet> = {
  extension: ".md",

  // Override page wrapper
  // page(file, renderedSections) { ... },

  // Override class page rendering (receives RenderContext for symbol index access)
  // classPage(cls, renderedSections, ctx) { ... },

  // Override namespace page rendering (receives RenderContext for symbol index access)
  // namespacePage(ns, renderedSections, ctx) { ... },

  // Override group page rendering
  // groupPage(group, renderedSections, ctx) { ... },

  // Override documentation page rendering (for \\page / \\example)
  // docsPage(page) { ... },

  // Override function rendering
  // function(fn, ctx) { ... },

  // Override enum rendering
  // enum(en, ctx) { ... },

  // Override struct rendering
  // struct(st, ctx) { ... },

  // Override macro rendering
  // macro(mac, ctx) { ... },

  // Override typedef rendering
  // typedef(td, ctx) { ... },

  // Override variable rendering
  // variable(v, ctx) { ... },

  // Override friend rendering
  // friend(f, ctx) { ... },

  // Override symbol reference formatting
  // symbolRef(ref, displayText) { ... },

  // Override section headings
  // sectionHeading(title, level) { ... },

  // Override anchor rendering
  // anchor(id) { ... },
};
`;

  const filePath = join(dir, "templates.ts");
  if (dryRun) {
    console.log(`[dry-run] Would write template to: ${filePath}`);
  } else {
    mkdirSync(dir, { recursive: true });
    writeFileSync(filePath, templateContent);
    console.log(`Generated template file at: ${filePath}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
