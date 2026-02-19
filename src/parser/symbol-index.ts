import type {
  DoxygenFile,
  SymbolIndex,
  SymbolIndexEntry,
  SymbolRef,
  TypeRef,
} from "./types.js";

/**
 * Build a symbol index from all parsed files.
 * Maps symbol names to their page path + anchor.
 */
export function buildSymbolIndex(files: DoxygenFile[]): SymbolIndex {
  const index: SymbolIndex = {};

  for (const file of files) {
    const pagePath = filePathToPagePath(file.path);

    for (const fn of file.functions) {
      index[fn.name] = {
        path: pagePath,
        anchor: fn.name,
        kind: "function",
      };
    }

    for (const en of file.enums) {
      index[en.name] = {
        path: pagePath,
        anchor: en.name,
        kind: "enum",
      };
      for (const val of en.values) {
        index[val.name] = {
          path: pagePath,
          anchor: en.name,
          kind: "enumvalue",
        };
      }
    }

    for (const st of file.structs) {
      index[st.name] = {
        path: pagePath,
        anchor: st.name,
        kind: "struct",
      };
    }

    for (const td of file.typedefs) {
      index[td.name] = {
        path: pagePath,
        anchor: td.name,
        kind: "typedef",
      };
    }

    for (const mac of file.macros) {
      index[mac.name] = {
        path: pagePath,
        anchor: mac.name,
        kind: "macro",
      };
    }

    for (const v of file.variables) {
      index[v.name] = {
        path: pagePath,
        anchor: v.name,
        kind: "variable",
      };
    }
  }

  return index;
}

/**
 * Resolve all SymbolRef.path fields throughout the IR using the symbol index.
 */
export function resolveRefs(files: DoxygenFile[], index: SymbolIndex): void {
  for (const file of files) {
    for (const fn of file.functions) {
      resolveTypeRefRefs(fn.returnType, index);
      for (const param of fn.params) {
        resolveTypeRefRefs(param.type, index);
      }
    }
    for (const st of file.structs) {
      for (const member of st.members) {
        resolveTypeRefRefs(member.type, index);
      }
    }
    for (const td of file.typedefs) {
      resolveTypeRefRefs(td.type, index);
    }
    for (const v of file.variables) {
      resolveTypeRefRefs(v.type, index);
    }
  }
}

function resolveTypeRefRefs(typeRef: TypeRef, index: SymbolIndex): void {
  for (const ref of typeRef.refs) {
    resolveSymbolRef(ref, index);
  }
}

function resolveSymbolRef(ref: SymbolRef, index: SymbolIndex): void {
  if (ref.path) return; // Already resolved
  const entry = index[ref.name];
  if (entry) {
    ref.path = entry.path + "#" + entry.anchor;
  }
}

/**
 * Convert a file path like "core/lv_obj.h" to a page path like "core/lv_obj_h".
 * Replaces dots with underscores to create URL-safe paths.
 */
function filePathToPagePath(filePath: string): string {
  return filePath.replace(/\./g, "_").replace(/\//g, "/");
}
