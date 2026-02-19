// ── Top-level output ──

export interface ParseResult {
  files: DoxygenFile[];
  index: SymbolIndex;
}

export type SymbolIndex = Record<string, SymbolIndexEntry>;

export interface SymbolIndexEntry {
  path: string;
  anchor: string;
  kind: string;
}

// ── File (one per header) ──

export interface DoxygenFile {
  name: string;
  compoundId: string;
  path: string;
  brief: string;
  description: string;
  functions: DoxygenFunction[];
  enums: DoxygenEnum[];
  structs: DoxygenStruct[];
  typedefs: DoxygenTypedef[];
  macros: DoxygenMacro[];
  variables: DoxygenVariable[];
}

// ── Members ──

export interface DoxygenFunction {
  name: string;
  id: string;
  returnType: TypeRef;
  params: Param[];
  brief: string;
  description: string;
  returnDescription: string;
  notes: string[];
  warnings: string[];
  since?: string;
  deprecated?: string;
  seeAlso: string[];
  isStatic: boolean;
  additionalSections: Record<string, string[]>;
}

export interface Param {
  name: string;
  type: TypeRef;
  description: string;
  defaultValue?: string;
}

export interface TypeRef {
  text: string;
  refs: SymbolRef[];
}

export interface SymbolRef {
  name: string;
  refid: string;
  path?: string;
}

// ── Enum ──

export interface DoxygenEnum {
  name: string;
  id: string;
  brief: string;
  description: string;
  values: EnumValue[];
}

export interface EnumValue {
  name: string;
  id: string;
  brief: string;
  description: string;
  initializer?: string;
}

// ── Struct ──

export interface DoxygenStruct {
  name: string;
  id: string;
  brief: string;
  description: string;
  members: StructMember[];
}

export interface StructMember {
  name: string;
  type: TypeRef;
  brief: string;
  description: string;
}

// ── Typedef ──

export interface DoxygenTypedef {
  name: string;
  id: string;
  type: TypeRef;
  brief: string;
  description: string;
}

// ── Macro ──

export interface DoxygenMacro {
  name: string;
  id: string;
  params?: string[];
  initializer?: string;
  brief: string;
  description: string;
}

// ── Variable ──

export interface DoxygenVariable {
  name: string;
  id: string;
  type: TypeRef;
  brief: string;
  description: string;
}
