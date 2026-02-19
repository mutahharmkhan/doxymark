import type {
  DoxygenCompound,
  DoxygenFile,
  DoxygenClassCompound,
  DoxygenNamespaceCompound,
  DoxygenGroupCompound,
  DoxygenPageCompound,
  DoxygenFunction,
  DoxygenEnum,
  DoxygenStruct,
  DoxygenTypedef,
  DoxygenMacro,
  DoxygenVariable,
  SymbolIndex,
  SymbolIndexEntry,
  SymbolRef,
  TypeRef,
} from "./types.js";
import type { WarningCollector } from "./warnings.js";

export interface BuildSymbolIndexResult {
  index: SymbolIndex;
  refidMap: Record<string, string>;
}

type SetIndex = (name: string, entry: SymbolIndexEntry) => void;

/**
 * Build a symbol index from all parsed compounds.
 * Maps symbol names to their page path + anchor.
 * Also builds a refidMap that maps member ids to "pagePath#anchor".
 */
export function buildSymbolIndex(compounds: DoxygenCompound[], collector: WarningCollector): BuildSymbolIndexResult {
  const index: SymbolIndex = {};
  const refidMap: Record<string, string> = {};

  const setIndex = (name: string, entry: SymbolIndexEntry): void => {
    const existing = index[name];
    if (existing) {
      collector.warn(
        `Duplicate symbol "${name}" (${entry.kind} at ${entry.path}) overwrites previous (${existing.kind} at ${existing.path})`,
      );
    }
    index[name] = entry;
  };

  for (const compound of compounds) {
    switch (compound.kind) {
      case "file":
        indexFileCompound(compound, index, refidMap, setIndex);
        break;
      case "class":
        indexClassCompound(compound, index, refidMap, setIndex);
        break;
      case "namespace":
        indexNamespaceCompound(compound, index, refidMap, setIndex);
        break;
      case "group":
        indexGroupCompound(compound, index, refidMap, setIndex);
        break;
      case "page":
        indexPageCompound(compound, index, refidMap, setIndex);
        break;
    }
  }

  return { index, refidMap };
}

function indexFileCompound(file: DoxygenFile, _index: SymbolIndex, refidMap: Record<string, string>, setIndex: SetIndex): void {
  const pagePath = filePathToPagePath(file.path);
  refidMap[file.compoundId] = pagePath;

  for (const fn of file.functions) {
    setIndex(fn.name, { path: pagePath, anchor: fn.name, kind: "function" });
    if (fn.id) refidMap[fn.id] = `${pagePath}#${fn.name}`;
  }

  for (const en of file.enums) {
    setIndex(en.name, { path: pagePath, anchor: en.name, kind: "enum" });
    if (en.id) refidMap[en.id] = `${pagePath}#${en.name}`;
    for (const val of en.values) {
      setIndex(val.name, { path: pagePath, anchor: en.name, kind: "enumvalue" });
      if (val.id) refidMap[val.id] = `${pagePath}#${en.name}`;
    }
  }

  for (const st of file.structs) {
    setIndex(st.name, { path: pagePath, anchor: st.name, kind: "struct" });
    if (st.id) refidMap[st.id] = `${pagePath}#${st.name}`;
    for (const fn of st.functions) {
      setIndex(`${st.name}::${fn.name}`, { path: pagePath, anchor: fn.name, kind: "function" });
      if (fn.id) refidMap[fn.id] = `${pagePath}#${fn.name}`;
    }
  }

  for (const td of file.typedefs) {
    setIndex(td.name, { path: pagePath, anchor: td.name, kind: "typedef" });
    if (td.id) refidMap[td.id] = `${pagePath}#${td.name}`;
  }

  for (const mac of file.macros) {
    setIndex(mac.name, { path: pagePath, anchor: mac.name, kind: "macro" });
    if (mac.id) refidMap[mac.id] = `${pagePath}#${mac.name}`;
  }

  for (const v of file.variables) {
    setIndex(v.name, { path: pagePath, anchor: v.name, kind: "variable" });
    if (v.id) refidMap[v.id] = `${pagePath}#${v.name}`;
  }
}

function indexClassCompound(cls: DoxygenClassCompound, index: SymbolIndex, refidMap: Record<string, string>, setIndex: SetIndex): void {
  const pagePath = filePathToPagePath(cls.path);

  // Index the class itself
  setIndex(cls.name, { path: pagePath, anchor: cls.name, kind: "class" });
  refidMap[cls.compoundId] = pagePath;

  // Index all members in access sections
  for (const section of cls.accessSections) {
    for (const fn of section.functions) {
      setIndex(`${cls.name}::${fn.name}`, {
        path: pagePath,
        anchor: fn.name,
        kind: "function",
      });
      if (fn.id) refidMap[fn.id] = `${pagePath}#${fn.name}`;
      // Also index unqualified name for convenience (no warning if already taken)
      if (!index[fn.name]) {
        setIndex(fn.name, { path: pagePath, anchor: fn.name, kind: "function" });
      }
    }

    for (const v of section.variables) {
      setIndex(`${cls.name}::${v.name}`, {
        path: pagePath,
        anchor: v.name,
        kind: "variable",
      });
      if (v.id) refidMap[v.id] = `${pagePath}#${v.name}`;
    }

    for (const td of section.typedefs) {
      setIndex(`${cls.name}::${td.name}`, {
        path: pagePath,
        anchor: td.name,
        kind: "typedef",
      });
      if (td.id) refidMap[td.id] = `${pagePath}#${td.name}`;
    }

    for (const en of section.enums) {
      setIndex(`${cls.name}::${en.name}`, {
        path: pagePath,
        anchor: en.name,
        kind: "enum",
      });
      if (en.id) refidMap[en.id] = `${pagePath}#${en.name}`;
      for (const val of en.values) {
        setIndex(`${cls.name}::${val.name}`, {
          path: pagePath,
          anchor: en.name,
          kind: "enumvalue",
        });
        if (val.id) refidMap[val.id] = `${pagePath}#${en.name}`;
      }
    }
  }
}

function indexNamespaceCompound(ns: DoxygenNamespaceCompound, index: SymbolIndex, refidMap: Record<string, string>, setIndex: SetIndex): void {
  const pagePath = filePathToPagePath(ns.path);

  // Index the namespace itself
  setIndex(ns.name, { path: pagePath, anchor: ns.name, kind: "namespace" });
  refidMap[ns.compoundId] = pagePath;

  for (const fn of ns.functions) {
    setIndex(`${ns.name}::${fn.name}`, {
      path: pagePath,
      anchor: fn.name,
      kind: "function",
    });
    if (fn.id) refidMap[fn.id] = `${pagePath}#${fn.name}`;
    // Also index unqualified name for convenience (no warning if already taken)
    if (!index[fn.name]) {
      setIndex(fn.name, { path: pagePath, anchor: fn.name, kind: "function" });
    }
  }

  for (const en of ns.enums) {
    setIndex(`${ns.name}::${en.name}`, {
      path: pagePath,
      anchor: en.name,
      kind: "enum",
    });
    if (en.id) refidMap[en.id] = `${pagePath}#${en.name}`;
    for (const val of en.values) {
      setIndex(`${ns.name}::${val.name}`, {
        path: pagePath,
        anchor: en.name,
        kind: "enumvalue",
      });
      if (val.id) refidMap[val.id] = `${pagePath}#${en.name}`;
    }
  }

  for (const st of ns.structs) {
    setIndex(`${ns.name}::${st.name}`, {
      path: pagePath,
      anchor: st.name,
      kind: "struct",
    });
    if (st.id) refidMap[st.id] = `${pagePath}#${st.name}`;
    for (const fn of st.functions) {
      setIndex(`${ns.name}::${st.name}::${fn.name}`, {
        path: pagePath,
        anchor: fn.name,
        kind: "function",
      });
      if (fn.id) refidMap[fn.id] = `${pagePath}#${fn.name}`;
    }
  }

  for (const td of ns.typedefs) {
    setIndex(`${ns.name}::${td.name}`, {
      path: pagePath,
      anchor: td.name,
      kind: "typedef",
    });
    if (td.id) refidMap[td.id] = `${pagePath}#${td.name}`;
  }

  for (const v of ns.variables) {
    setIndex(`${ns.name}::${v.name}`, {
      path: pagePath,
      anchor: v.name,
      kind: "variable",
    });
    if (v.id) refidMap[v.id] = `${pagePath}#${v.name}`;
  }
}

/**
 * Resolve all SymbolRef.path fields throughout the IR using the symbol index.
 */
export function resolveRefs(compounds: DoxygenCompound[], index: SymbolIndex): void {
  for (const compound of compounds) {
    switch (compound.kind) {
      case "file":
        resolveFileRefs(compound, index);
        break;
      case "class":
        resolveClassRefs(compound, index);
        break;
      case "namespace":
        resolveNamespaceRefs(compound, index);
        break;
      case "group":
        resolveGroupRefs(compound, index);
        break;
      case "page":
        // Pages have no type refs to resolve
        break;
    }
  }
}

function resolveFileRefs(file: DoxygenFile, index: SymbolIndex): void {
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
    for (const fn of st.functions) {
      resolveTypeRefRefs(fn.returnType, index);
      for (const param of fn.params) {
        resolveTypeRefRefs(param.type, index);
      }
    }
  }
  for (const td of file.typedefs) {
    resolveTypeRefRefs(td.type, index);
  }
  for (const v of file.variables) {
    resolveTypeRefRefs(v.type, index);
  }
}

function resolveClassRefs(cls: DoxygenClassCompound, index: SymbolIndex): void {
  for (const section of cls.accessSections) {
    for (const fn of section.functions) {
      resolveTypeRefRefs(fn.returnType, index);
      for (const param of fn.params) {
        resolveTypeRefRefs(param.type, index);
      }
    }
    for (const v of section.variables) {
      resolveTypeRefRefs(v.type, index);
    }
    for (const td of section.typedefs) {
      resolveTypeRefRefs(td.type, index);
    }
  }
  for (const f of cls.friends) {
    resolveTypeRefRefs(f.type, index);
  }
}

function resolveNamespaceRefs(ns: DoxygenNamespaceCompound, index: SymbolIndex): void {
  for (const fn of ns.functions) {
    resolveTypeRefRefs(fn.returnType, index);
    for (const param of fn.params) {
      resolveTypeRefRefs(param.type, index);
    }
  }
  for (const st of ns.structs) {
    for (const member of st.members) {
      resolveTypeRefRefs(member.type, index);
    }
    for (const fn of st.functions) {
      resolveTypeRefRefs(fn.returnType, index);
      for (const param of fn.params) {
        resolveTypeRefRefs(param.type, index);
      }
    }
  }
  for (const td of ns.typedefs) {
    resolveTypeRefRefs(td.type, index);
  }
  for (const v of ns.variables) {
    resolveTypeRefRefs(v.type, index);
  }
}

function indexGroupCompound(group: DoxygenGroupCompound, _index: SymbolIndex, refidMap: Record<string, string>, setIndex: SetIndex): void {
  const pagePath = filePathToPagePath(group.path);
  refidMap[group.compoundId] = pagePath;

  for (const fn of group.functions) {
    setIndex(fn.name, { path: pagePath, anchor: fn.name, kind: "function" });
    if (fn.id) refidMap[fn.id] = `${pagePath}#${fn.name}`;
  }

  for (const en of group.enums) {
    setIndex(en.name, { path: pagePath, anchor: en.name, kind: "enum" });
    if (en.id) refidMap[en.id] = `${pagePath}#${en.name}`;
    for (const val of en.values) {
      setIndex(val.name, { path: pagePath, anchor: en.name, kind: "enumvalue" });
      if (val.id) refidMap[val.id] = `${pagePath}#${en.name}`;
    }
  }

  for (const st of group.structs) {
    setIndex(st.name, { path: pagePath, anchor: st.name, kind: "struct" });
    if (st.id) refidMap[st.id] = `${pagePath}#${st.name}`;
    for (const fn of st.functions) {
      setIndex(`${st.name}::${fn.name}`, { path: pagePath, anchor: fn.name, kind: "function" });
      if (fn.id) refidMap[fn.id] = `${pagePath}#${fn.name}`;
    }
  }

  for (const td of group.typedefs) {
    setIndex(td.name, { path: pagePath, anchor: td.name, kind: "typedef" });
    if (td.id) refidMap[td.id] = `${pagePath}#${td.name}`;
  }

  for (const mac of group.macros) {
    setIndex(mac.name, { path: pagePath, anchor: mac.name, kind: "macro" });
    if (mac.id) refidMap[mac.id] = `${pagePath}#${mac.name}`;
  }

  for (const v of group.variables) {
    setIndex(v.name, { path: pagePath, anchor: v.name, kind: "variable" });
    if (v.id) refidMap[v.id] = `${pagePath}#${v.name}`;
  }
}

function indexPageCompound(page: DoxygenPageCompound, _index: SymbolIndex, refidMap: Record<string, string>, setIndex: SetIndex): void {
  const pagePath = filePathToPagePath(page.path);
  refidMap[page.compoundId] = pagePath;
  setIndex(page.name, { path: pagePath, anchor: page.name, kind: "page" });
}

function resolveGroupRefs(group: DoxygenGroupCompound, index: SymbolIndex): void {
  for (const fn of group.functions) {
    resolveTypeRefRefs(fn.returnType, index);
    for (const param of fn.params) {
      resolveTypeRefRefs(param.type, index);
    }
  }
  for (const st of group.structs) {
    for (const member of st.members) {
      resolveTypeRefRefs(member.type, index);
    }
    for (const fn of st.functions) {
      resolveTypeRefRefs(fn.returnType, index);
      for (const param of fn.params) {
        resolveTypeRefRefs(param.type, index);
      }
    }
  }
  for (const td of group.typedefs) {
    resolveTypeRefRefs(td.type, index);
  }
  for (const v of group.variables) {
    resolveTypeRefRefs(v.type, index);
  }
}

function resolveTypeRefRefs(typeRef: TypeRef, index: SymbolIndex): void {
  for (const ref of typeRef.refs) {
    resolveSymbolRef(ref, index);
  }
}

function resolveSymbolRef(ref: SymbolRef, index: SymbolIndex): void {
  if (ref.path) return;
  const entry = index[ref.name];
  if (entry) {
    ref.path = entry.path + "#" + entry.anchor;
  }
}

/**
 * Resolve {{dxref:...}} markers in all description strings throughout the IR.
 */
export function resolveDescriptionRefs(
  compounds: DoxygenCompound[],
  refidMap: Record<string, string>,
): void {
  const resolve = (s: string): string =>
    s.replace(
      /\[([^\]]+)\]\(\{\{dxref:([^}]+)\}\}\)/g,
      (match, name, refid) => {
        const path = refidMap[refid];
        return path ? `[${name}](${path})` : name;
      },
    );

  for (const compound of compounds) {
    resolveCompoundDescriptions(compound, resolve);
  }
}

function resolveStringField(value: string | undefined, resolve: (s: string) => string): string | undefined {
  return value ? resolve(value) : value;
}

function resolveFunctionDescriptions(fn: DoxygenFunction, resolve: (s: string) => string): void {
  fn.brief = resolve(fn.brief);
  fn.description = resolve(fn.description);
  fn.returnDescription = resolve(fn.returnDescription);
  fn.inbodyDescription = resolveStringField(fn.inbodyDescription, resolve);
  fn.deprecated = resolveStringField(fn.deprecated, resolve);
  fn.since = resolveStringField(fn.since, resolve);
  fn.notes = fn.notes.map(resolve);
  fn.warnings = fn.warnings.map(resolve);
  fn.seeAlso = fn.seeAlso.map(resolve);
  for (const param of fn.params) {
    param.description = resolve(param.description);
  }
  if (fn.templateParams) {
    for (const tp of fn.templateParams) {
      tp.description = resolve(tp.description);
    }
  }
  for (const [key, values] of Object.entries(fn.additionalSections)) {
    fn.additionalSections[key] = values.map(resolve);
  }
  // retvalDescriptions and exceptions
  for (const [key, val] of fn.retvalDescriptions) {
    fn.retvalDescriptions.set(key, resolve(val));
  }
  for (const [key, val] of fn.exceptions) {
    fn.exceptions.set(key, resolve(val));
  }
}

function resolveEnumDescriptions(en: DoxygenEnum, resolve: (s: string) => string): void {
  en.brief = resolve(en.brief);
  en.description = resolve(en.description);
  for (const val of en.values) {
    val.brief = resolve(val.brief);
    val.description = resolve(val.description);
  }
  for (const [key, values] of Object.entries(en.additionalSections)) {
    en.additionalSections[key] = values.map(resolve);
  }
}

function resolveStructDescriptions(st: DoxygenStruct, resolve: (s: string) => string): void {
  st.brief = resolve(st.brief);
  st.description = resolve(st.description);
  for (const member of st.members) {
    member.brief = resolve(member.brief);
    member.description = resolve(member.description);
  }
  for (const fn of st.functions) {
    resolveFunctionDescriptions(fn, resolve);
  }
  for (const [key, values] of Object.entries(st.additionalSections)) {
    st.additionalSections[key] = values.map(resolve);
  }
}

function resolveTypedefDescriptions(td: DoxygenTypedef, resolve: (s: string) => string): void {
  td.brief = resolve(td.brief);
  td.description = resolve(td.description);
  for (const [key, values] of Object.entries(td.additionalSections)) {
    td.additionalSections[key] = values.map(resolve);
  }
}

function resolveVariableDescriptions(v: DoxygenVariable, resolve: (s: string) => string): void {
  v.brief = resolve(v.brief);
  v.description = resolve(v.description);
  for (const [key, values] of Object.entries(v.additionalSections)) {
    v.additionalSections[key] = values.map(resolve);
  }
}

function resolveMacroDescriptions(mac: DoxygenMacro, resolve: (s: string) => string): void {
  mac.brief = resolve(mac.brief);
  mac.description = resolve(mac.description);
  for (const [key, values] of Object.entries(mac.additionalSections)) {
    mac.additionalSections[key] = values.map(resolve);
  }
}

function resolveCompoundDescriptions(compound: DoxygenCompound, resolve: (s: string) => string): void {
  switch (compound.kind) {
    case "file": {
      compound.brief = resolve(compound.brief);
      compound.description = resolve(compound.description);
      for (const fn of compound.functions) resolveFunctionDescriptions(fn, resolve);
      for (const en of compound.enums) resolveEnumDescriptions(en, resolve);
      for (const st of compound.structs) resolveStructDescriptions(st, resolve);
      for (const td of compound.typedefs) resolveTypedefDescriptions(td, resolve);
      for (const mac of compound.macros) resolveMacroDescriptions(mac, resolve);
      for (const v of compound.variables) resolveVariableDescriptions(v, resolve);
      break;
    }
    case "class": {
      compound.brief = resolve(compound.brief);
      compound.description = resolve(compound.description);
      for (const [key, values] of Object.entries(compound.additionalSections)) {
        compound.additionalSections[key] = values.map(resolve);
      }
      for (const section of compound.accessSections) {
        for (const fn of section.functions) resolveFunctionDescriptions(fn, resolve);
        for (const v of section.variables) resolveVariableDescriptions(v, resolve);
        for (const td of section.typedefs) resolveTypedefDescriptions(td, resolve);
        for (const en of section.enums) resolveEnumDescriptions(en, resolve);
      }
      for (const f of compound.friends) {
        f.brief = resolve(f.brief);
        f.description = resolve(f.description);
      }
      break;
    }
    case "namespace": {
      compound.brief = resolve(compound.brief);
      compound.description = resolve(compound.description);
      for (const [key, values] of Object.entries(compound.additionalSections)) {
        compound.additionalSections[key] = values.map(resolve);
      }
      for (const fn of compound.functions) resolveFunctionDescriptions(fn, resolve);
      for (const en of compound.enums) resolveEnumDescriptions(en, resolve);
      for (const st of compound.structs) resolveStructDescriptions(st, resolve);
      for (const td of compound.typedefs) resolveTypedefDescriptions(td, resolve);
      for (const v of compound.variables) resolveVariableDescriptions(v, resolve);
      break;
    }
    case "group": {
      compound.brief = resolve(compound.brief);
      compound.description = resolve(compound.description);
      for (const [key, values] of Object.entries(compound.additionalSections)) {
        compound.additionalSections[key] = values.map(resolve);
      }
      for (const fn of compound.functions) resolveFunctionDescriptions(fn, resolve);
      for (const en of compound.enums) resolveEnumDescriptions(en, resolve);
      for (const st of compound.structs) resolveStructDescriptions(st, resolve);
      for (const td of compound.typedefs) resolveTypedefDescriptions(td, resolve);
      for (const mac of compound.macros) resolveMacroDescriptions(mac, resolve);
      for (const v of compound.variables) resolveVariableDescriptions(v, resolve);
      break;
    }
    case "page": {
      compound.brief = resolve(compound.brief);
      compound.description = resolve(compound.description);
      break;
    }
  }
}

/**
 * Convert a file path like "core/lv_obj.h" to a page path like "core/lv_obj_h".
 */
function filePathToPagePath(filePath: string): string {
  return filePath.replace(/\./g, "_").replace(/\//g, "/");
}
