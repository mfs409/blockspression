/**
 * Block definitions: which kinds of block exist, what is in their fields, how
 * they nest, how they are grouped and what the scripts of a program may be.
 * They are plain data that a host hands to the editor. They say nothing about
 * what a block means or does: that belongs to whatever runs the program.
 */

import type { Block } from "./types";

/**
 * The jobs a block can have in the structure of a program. The editor and the
 * file format need to know which blocks are these, because they shape how
 * scripts and nesting work. What each one does when run is up to the runner.
 */
export enum BlockRole {
  /** Gives a variable a value */
  Set = "set",
  /** Holds blocks that happen again and again */
  Repeat = "repeat",
  /** Holds blocks that happen only when a condition holds */
  If = "if",
  /** The other branch of an if: only valid straight after one */
  Else = "else",
  /** Runs a named script, passing it values */
  Use = "use",
}

/** A group of block types: a tab of the palette, and a color for its blocks */
export interface CategoryDef {
  /** Unique among the categories, and what block types name */
  id: string;
  /** What the palette tab says */
  label: string;
  /**
   * The name of the theme token that colors these blocks (and, in a theme that
   * uses patterns, fills them). Never a color itself.
   */
  token: string;
}

/** What kind of thing a field holds */
export type FieldType =
  /** A number, or arithmetic using variables */
  | { kind: "expr" }
  /** The name of a variable */
  | { kind: "var" }
  /** A label for people to read, which nothing refers to */
  | { kind: "caption" }
  /** Free text; `suggestions` are offered while typing */
  | { kind: "text"; suggestions?: readonly string[] }
  /** The name of an asset of one of the host's kinds that the project holds */
  | { kind: "asset"; assetKind: string }
  /** One of a fixed list: `value` is what is kept, `label` what is shown */
  | { kind: "choice"; options: readonly { value: string; label: string }[] }
  /** A tick that is on or off */
  | { kind: "flag" };

/** One field of a block type */
export interface FieldDef {
  /** The key of the field in a block's `args`; unique within its block type */
  id: string;
  /** Shown before the field */
  label: string;
  /** What the field holds, which decides how it is edited */
  type: FieldType;
  /** What a new block starts with: text for most fields, a boolean for a flag */
  default: string | boolean;
  /** In block text the value may come without its name, after the kind */
  positional?: boolean;
  /** Block text for the assistant leaves the field out while it is the default */
  quiet?: boolean;
}

/** A block that a new block of some type starts out holding */
export interface StarterBlock {
  /** The type of the block to make */
  kind: string;
  /** Fields to set, by field id; the rest are defaults */
  args?: Readonly<Record<string, string | boolean>>;
  /** What it holds in turn */
  inner?: readonly StarterBlock[];
}

/** One kind of block */
export interface BlockTypeDef {
  /** The block's `kind`: unique, and what programs and block text call it */
  id: string;
  /** The word the block starts with */
  word: string;
  /** One line saying what the block means, for people and for the assistant */
  hint: string;
  /** A shorter hint for an assistant with a small window */
  short?: string;
  /** The category the block belongs to: a `CategoryDef` id */
  category: string;
  /** The block's fields, in the order they are drawn */
  fields: readonly FieldDef[];
  /** The structural job of the block, if it has one */
  role?: BlockRole;
  /**
   * The fields whose text names a variable that this block brings into being
   * for the blocks after it (a set's name) or inside it (a repeat's counter).
   * The editor uses it to offer names and to keep them right when renamed.
   */
  defines?: readonly string[];
  /**
   * For a block of role `Use`: which field names the script to run, and which
   * holds the values it is given, separated by commas.
   */
  runs?: { script: string; values: string };
  /** The types of block that may sit inside this one */
  holds?: readonly string[];
  /** What a new block of this type holds at first; absent for empty */
  starter?: readonly StarterBlock[];
  /** A piece of a bigger block: only valid inside a block that holds it */
  piece?: boolean;
  /** For a piece, what it belongs to, for the palette */
  partOf?: string;
  /** A fixed part of its parent: made with it, and cannot be pulled out */
  automatic?: boolean;
  /** The block may be hidden (it gets the eye) */
  hideable?: boolean;
  /** The block may be switched off (it gets the power switch) */
  switchable?: boolean;
  /** The first block inside is labeled as the base */
  baseFirst?: boolean;
  /** The header starts with a number badge: this prefix, then the position */
  numbered?: string;
  /** Fields that change only how the block is shown, never what it makes */
  viewOnly?: readonly string[];
  /** A button at the end of the header, shown while `when` is true */
  button?: { id: string; label: string; when: (block: Block) => boolean };
}

/** A kind of asset that projects of this host may hold */
export interface AssetKindDef {
  /** Unique among the kinds; what an asset field names */
  id: string;
  /** What the person sees when adding one */
  label: string;
  /** The file extensions that can be added, with the dot: `.stl` */
  extensions: readonly string[];
}

/** What the scripts of a program may be */
export interface ProgramRules {
  /**
   * The name of the script that every program has, which cannot be removed
   * and which the runner starts by itself; absent if there is no such script
   */
  entry?: string;
  /** May there be scripts with a name, which a block of role `Use` runs? */
  namedScripts: boolean;
  /** May there be scripts with no name, which hold only blocks of role `Set`? */
  globalScripts: boolean;
}

/** Everything a host tells the editor about its blocks */
export interface BlockDefinitions {
  /** The categories, in the order the palette shows them */
  categories: readonly CategoryDef[];
  /** The block types, in the order the palette shows them */
  blocks: readonly BlockTypeDef[];
  /** The kinds of asset a project may hold */
  assetKinds: readonly AssetKindDef[];
  /** What the scripts may be */
  rules: ProgramRules;
}

/**
 * Find what is wrong with a set of definitions, as sentences. An empty list
 * means the set is complete and consistent: ids are unique, everything that is
 * named exists, defaults suit their fields, and the roles are used sensibly.
 *
 * @param defs The definitions to check.
 */
export function checkDefinitions(defs: BlockDefinitions): string[] {
  const problems: string[] = [];
  const categories = new Set<string>();
  for (const c of defs.categories) {
    if (categories.has(c.id)) problems.push(`category ${c.id} is listed twice`);
    categories.add(c.id);
  }
  const kinds = new Set(defs.blocks.map((b) => b.id));
  const holds = new Map(defs.blocks.map((b) => [b.id, b.holds ?? []]));
  const assetKinds = new Set<string>();
  for (const a of defs.assetKinds) {
    if (assetKinds.has(a.id)) problems.push(`asset kind ${a.id} is listed twice`);
    assetKinds.add(a.id);
  }
  const seen = new Set<string>();
  const roles = new Map<BlockRole, string>();
  for (const b of defs.blocks) {
    if (seen.has(b.id)) problems.push(`block ${b.id} is listed twice`);
    seen.add(b.id);
    if (!categories.has(b.category)) problems.push(`block ${b.id} is in unknown category ${b.category}`);
    for (const kind of b.holds ?? []) if (!kinds.has(kind)) problems.push(`block ${b.id} holds unknown block ${kind}`);
    if (b.role !== undefined) {
      const other = roles.get(b.role);
      if (other) problems.push(`blocks ${other} and ${b.id} both have the role ${b.role}`);
      roles.set(b.role, b.id);
    }
    if (b.role === BlockRole.Use && !b.runs) problems.push(`block ${b.id} has the role use but does not say which fields name the script and its values`);
    if (b.runs && b.role !== BlockRole.Use) problems.push(`block ${b.id} says what it runs but does not have the role use`);
    if (b.partOf !== undefined && !b.piece) problems.push(`block ${b.id} says what it is part of but is not a piece`);
    problems.push(...checkFields(b, assetKinds));
    problems.push(...checkStarter(b.id, b.starter ?? [], holds, b.holds ?? []));
  }
  if (!defs.rules.namedScripts && defs.rules.entry === undefined && !defs.rules.globalScripts) problems.push("the rules allow no script at all");
  if (defs.rules.entry !== undefined && !defs.rules.namedScripts) problems.push("the rules have an entry script but no named scripts");
  for (const [role, id] of [[BlockRole.Use, "namedScripts"], [BlockRole.Set, "globalScripts"]] as const) {
    if (defs.rules[id] && !roles.has(role)) problems.push(`the rules allow ${id} but no block has the role ${role}`);
  }
  if (roles.has(BlockRole.Else) && !roles.has(BlockRole.If)) problems.push("a block has the role else but none has the role if");
  return problems;
}

/**
 * What is wrong with the fields of one block type: repeated ids, defaults of
 * the wrong kind, a choice whose default is not among its options, an asset
 * field that names an unknown kind, and view-only fields that do not exist.
 *
 * @param b The block type.
 * @param assetKinds The ids of the host's asset kinds.
 */
function checkFields(b: BlockTypeDef, assetKinds: ReadonlySet<string>): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const f of b.fields) {
    if (ids.has(f.id)) problems.push(`${b.id}.${f.id} is listed twice`);
    ids.add(f.id);
    if (f.type.kind === "flag") {
      if (typeof f.default !== "boolean") problems.push(`${b.id}.${f.id} is a flag, so its default must be true or false`);
    } else if (typeof f.default !== "string") problems.push(`${b.id}.${f.id} needs a text default`);
    if (f.type.kind === "choice" && !f.type.options.some((o) => o.value === f.default)) problems.push(`${b.id}.${f.id} defaults to a value that is not an option`);
    if (f.type.kind === "asset" && !assetKinds.has(f.type.assetKind)) problems.push(`${b.id}.${f.id} names unknown asset kind ${f.type.assetKind}`);
  }
  for (const v of b.viewOnly ?? []) if (!ids.has(v)) problems.push(`${b.id} lists view-only field ${v}, which it does not have`);
  for (const d of b.defines ?? []) if (!b.fields.some((f) => f.id === d && f.type.kind === "var")) problems.push(`${b.id} defines ${d}, which is not one of its variable fields`);
  for (const r of b.runs ? [b.runs.script, b.runs.values] : []) if (!ids.has(r)) problems.push(`${b.id} runs by field ${r}, which it does not have`);
  return problems;
}

/**
 * What is wrong with what a block type starts out holding: unknown block
 * types, and blocks in a place their holder does not allow.
 *
 * @param owner The id of the block type that has the starter.
 * @param starter The blocks it starts with.
 * @param holds What each block type may hold, by block type id.
 * @param allowed What the holder of these blocks may hold.
 */
function checkStarter(owner: string, starter: readonly StarterBlock[], holds: ReadonlyMap<string, readonly string[]>, allowed: readonly string[]): string[] {
  const problems: string[] = [];
  for (const s of starter) {
    const inside = holds.get(s.kind);
    if (!inside) problems.push(`${owner} starts with unknown block ${s.kind}`);
    else if (!allowed.includes(s.kind)) problems.push(`${owner} starts with ${s.kind}, which it does not hold`);
    if (inside && s.inner) problems.push(...checkStarter(`${owner}/${s.kind}`, s.inner, holds, inside));
  }
  return problems;
}
