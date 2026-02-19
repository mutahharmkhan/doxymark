#!/usr/bin/env node

import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { parse } from "./parser/index.js";
import { render } from "./renderer/renderer.js";
import { markdownTemplates } from "./renderer/templates/markdown.js";
import { fumadocsPreset } from "./renderer/presets/fumadocs.js";
import type { TemplateSet } from "./renderer/types.js";

interface CliOptions {
  input: string;
  output?: string;
  index?: string;
  preset: string;
  urlPrefix: string;
  dumpIr?: string;
  validate: boolean;
  verbose: boolean;
  dryRun: boolean;
  generateTemplates?: string;
}

function parseArgs(args: string[]): CliOptions {
  const options: CliOptions = {
    input: "",
    preset: "markdown",
    urlPrefix: "",
    validate: false,
    verbose: false,
    dryRun: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case "--input":
      case "-i":
        options.input = args[++i] ?? "";
        break;
      case "--output":
      case "-o":
        options.output = args[++i] ?? "";
        break;
      case "--index":
        options.index = args[++i] ?? "";
        break;
      case "--preset":
        options.preset = args[++i] ?? "markdown";
        break;
      case "--url-prefix":
        options.urlPrefix = args[++i] ?? "";
        break;
      case "--dump-ir":
        options.dumpIr = args[++i] ?? "";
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
      case "--generate-templates":
        options.generateTemplates = args[++i] ?? "";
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
doxygen-to-mdx — Convert Doxygen XML to Markdown/MDX

Usage:
  doxygen-to-mdx --input <dir> --output <dir> [options]

Options:
  --input, -i <dir>           Doxygen XML output directory (required)
  --output, -o <dir>          Output directory for markdown files
  --index <file>              Path to write api-index.json
  --preset <name>             Template preset: markdown (default), fumadocs
  --url-prefix <prefix>       URL prefix for symbol index (default: "")
  --dump-ir <file>            Dump parsed IR to JSON file
  --validate                  Check for unresolved cross-references
  --verbose, -v               Detailed logging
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

  if (!options.input) {
    console.error("Error: --input is required");
    printHelp();
    process.exit(1);
  }

  if (!existsSync(options.input)) {
    console.error(`Error: Input directory does not exist: ${options.input}`);
    process.exit(1);
  }

  if (!options.output && !options.dumpIr && !options.generateTemplates) {
    console.error("Error: At least one of --output, --dump-ir, or --generate-templates is required");
    process.exit(1);
  }

  // Handle --generate-templates
  if (options.generateTemplates) {
    generateTemplates(options.generateTemplates, options.dryRun);
    return;
  }

  // Parse
  log(options.verbose, "Parsing Doxygen XML from:", options.input);
  const parseResult = await parse(options.input);
  log(
    options.verbose,
    `Parsed ${parseResult.files.length} files, ${Object.keys(parseResult.index).length} symbols`,
  );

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
    let unresolvedCount = 0;
    for (const file of parseResult.files) {
      for (const fn of file.functions) {
        for (const ref of fn.returnType.refs) {
          if (!ref.path) {
            console.warn(`Unresolved ref: ${ref.name} (refid: ${ref.refid})`);
            unresolvedCount++;
          }
        }
        for (const param of fn.params) {
          for (const ref of param.type.refs) {
            if (!ref.path) {
              console.warn(`Unresolved ref: ${ref.name} (refid: ${ref.refid})`);
              unresolvedCount++;
            }
          }
        }
      }
      for (const st of file.structs) {
        for (const member of st.members) {
          for (const ref of member.type.refs) {
            if (!ref.path) {
              console.warn(`Unresolved ref: ${ref.name} (refid: ${ref.refid})`);
              unresolvedCount++;
            }
          }
        }
      }
      for (const td of file.typedefs) {
        for (const ref of td.type.refs) {
          if (!ref.path) {
            console.warn(`Unresolved ref: ${ref.name} (refid: ${ref.refid})`);
            unresolvedCount++;
          }
        }
      }
    }
    if (unresolvedCount > 0) {
      console.warn(`\n${unresolvedCount} unresolved references found`);
    } else {
      console.log("All cross-references resolved successfully");
    }
  }

  // Render
  if (options.output) {
    const templates = getTemplateSet(options.preset);
    log(options.verbose, `Using preset: ${options.preset}`);

    const output = render(parseResult, templates, {
      urlPrefix: options.urlPrefix,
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
    const indexOutput = {
      meta: {
        generator: "doxygen-to-mdx",
        version: "1.0.0",
        generatedAt: new Date().toISOString(),
        symbolCount: Object.keys(parseResult.index).length,
      },
      symbols: parseResult.index,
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
  const templateContent = `// Custom template set for doxygen-to-mdx
// Modify these functions to customize the output format.
// See the default templates at src/renderer/templates/markdown.ts

import type { TemplateSet } from "doxygen-to-mdx";

export const customTemplates: Partial<TemplateSet> = {
  extension: ".md",

  // Override page wrapper
  // page(file, renderedSections) { ... },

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
