/**
 * Block definitions: which kinds of block exist, what is in their fields, what
 * their slots take, how they are grouped and offered, and what the scripts of a
 * program may hold. They are plain data that a host hands to the editor. They
 * say nothing about what a block means or does: that belongs to whatever runs
 * the program.
 */

import type { Block } from "./types";

/**
 * The namespace of script names. Scripts are named in the program itself, not
 * by a block, so no block's `name` field may use it, and any `ref` field may.
 */
export const SCRIPT_NAMESPACE = "script";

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
  /** An expression, kept as the text typed; the runner checks and evaluates it */
  | { kind: "expr" }
  /** A label for people to read, which nothing refers to */
  | { kind: "caption" }
  /** Free text; `suggestions` are offered while typing */
  | { kind: "text"; suggestions?: readonly string[] }
  /** One of a fixed list: `value` is what is kept, `label` what is shown */
  | { kind: "choice"; options: readonly { value: string; label: string }[] }
  /** A tick that is on or off */
  | { kind: "flag" }
  /** The name of an asset of one of the host's kinds that the project holds */
  | { kind: "asset"; assetKind: string }
  /**
   * A name this block gives to something (an actor, a variable). Names of one
   * namespace are shared by the whole program, and may repeat.
   */
  | { kind: "name"; namespace: string }
  /**
   * A pick from the names of one namespace that the program gives, offered as
   * a menu; the names are found by looking through the whole program
   */
  | { kind: "ref"; namespace: string };

/** What only the assistant needs to know about a field */
export interface FieldAssistantOptions {
  /** In block text the value may come without its name, after the kind */
  positional?: boolean;
  /** Block text leaves the field out while it is at its default */
  quiet?: boolean;
}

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
  /** What the assistant needs to know, if it is used */
  assistant?: FieldAssistantOptions;
}

/** A block that something starts out holding, with what is inside it */
export interface StarterBlock {
  /** The type of the block to make */
  kind: string;
  /** Fields to set, by field id; the rest are defaults */
  args?: Readonly<Record<string, string | boolean>>;
  /** What is in its slots, by slot id; the rest are filled as defined */
  slots?: Readonly<Record<string, readonly StarterBlock[]>>;
}

/** A name that blocks inside a slot may use, because the slot makes it */
export interface ProvidedName {
  /** The namespace the name is in, which a `ref` field of that namespace may pick */
  namespace: string;
  /** The name as it is written */
  name: string;
  /** What it means, for the person editing */
  label: string;
}

/** A button in a header: pressing it asks the host to do `id` for the block */
export interface ButtonDef {
  /** What the host is asked to do */
  id: string;
  /** What the button says */
  label: string;
  /** The button shows while this is true of the block it is on */
  when: (block: Block) => boolean;
}

/** A place in a block where other blocks go */
export interface SlotDef {
  /** The key of the slot in a block's `slots`; unique within its block type */
  id: string;
  /** Shown at the head of the slot, such as "when collected" */
  label?: string;
  /** The block types that may go in the slot, which are `BlockTypeDef` ids */
  accepts: readonly string[];
  /** The fewest blocks there should be (default 0) */
  min?: number;
  /** The most blocks there may be (default: no limit) */
  max?: number;
  /** What a new block starts with in the slot (default: nothing) */
  fill?: readonly StarterBlock[];
  /** The blocks inside run later, when something happens, not as the block is */
  deferred?: boolean;
  /** The names the blocks inside may use, such as the actor that did it */
  provides?: readonly ProvidedName[];
  /** A button at the end of the slot's header */
  button?: ButtonDef;
  /** The first block inside is labeled as the base */
  baseFirst?: boolean;
  /** The blocks inside start with a number badge: this prefix, then the place */
  numbered?: string;
}

/** What only the editor's drawing and editing needs to know about a block */
export interface EditorOptions {
  /** The block may be hidden (it gets the eye) */
  hideable?: boolean;
  /** The block may be switched off (it gets the power switch) */
  switchable?: boolean;
  /** Fields that change only how the block is shown, never what it makes */
  viewOnly?: readonly string[];
  /** The block ends with a "?" that shows what the runner found out about it */
  reports?: boolean;
  /** A button at the end of the block's header */
  button?: ButtonDef;
}

/** What only the assistant needs to know about a block */
export interface AssistantOptions {
  /** One line saying what the block means */
  hint: string;
  /** A shorter hint, for an assistant with a small window */
  short?: string;
  /** The word and the fields say it all: a small window is told no hint */
  plain?: boolean;
}

/** One kind of block */
export interface BlockTypeDef {
  /** The block's `kind`: unique, and what programs and block text call it */
  id: string;
  /** The word the block starts with */
  word: string;
  /** The category the block belongs to: a `CategoryDef` id */
  category: string;
  /** The block's fields, in the order they are drawn */
  fields: readonly FieldDef[];
  /** The places in the block where other blocks go, in the order drawn */
  slots?: readonly SlotDef[];
  /** What the editor needs, if the block is not plain */
  editor?: EditorOptions;
  /** What the assistant needs, if it is used */
  assistant?: AssistantOptions;
}

/**
 * What the palette offers as one choice. It may stand for several block types:
 * when it is dropped, the first of its variants that the place accepts is the
 * one made. That is how one "repeat" can be a different block type inside a
 * list of points than inside a list of shapes.
 */
export interface PaletteEntry {
  /** Unique among the entries */
  id: string;
  /** What the palette shows */
  label: string;
  /** The block types it may make, which are `BlockTypeDef` ids, in order */
  variants: readonly string[];
  /**
   * The category whose tab shows the entry, when it is not the category of the
   * first variant (blocks that are colored apart from the tab they are in)
   */
  tab?: string;
  /** Fields and slots to set on the block that is made, over its defaults */
  preset?: Omit<StarterBlock, "kind">;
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
  /**
   * The script named `launch`, if the host has one: what is fixed once for the
   * whole run, such as a game's settings. Every program has it, it cannot be
   * removed or renamed, and no block runs it. It takes only the block types
   * listed here.
   */
  launch?: { accepts: readonly string[] };
  /** May there be other scripts, with names, which blocks may run? */
  named: boolean;
  /** The block types that the entry script and the named scripts may hold */
  accepts: readonly string[];
  /**
   * The block types that a script with no name may hold; absent if there are
   * no such scripts
   */
  globals?: readonly string[];
}

/** Everything a host tells the editor about its blocks */
export interface BlockDefinitions {
  /** The categories, in the order the palette shows them */
  categories: readonly CategoryDef[];
  /** The block types */
  blocks: readonly BlockTypeDef[];
  /** What the palette offers, in order, grouped by the category of the blocks */
  palette: readonly PaletteEntry[];
  /** The kinds of asset a project may hold */
  assetKinds: readonly AssetKindDef[];
  /** What the scripts may be */
  rules: ProgramRules;
}

/**
 * A palette with one entry for each block type, in order: right for a host
 * whose blocks do not change with where they are dropped.
 *
 * @param blocks The block types to offer.
 */
export function plainPalette(blocks: readonly BlockTypeDef[]): PaletteEntry[] {
  return blocks.map((b) => ({ id: b.id, label: b.word, variants: [b.id] }));
}

/**
 * Find what is wrong with a set of definitions, as sentences. An empty list
 * means the set is complete and consistent: ids are unique, everything that is
 * named exists, defaults and starters suit what they fill, and every block the
 * palette offers has somewhere to go.
 *
 * @param defs The definitions to check.
 */
export function checkDefinitions(defs: BlockDefinitions): string[] {
  const problems: string[] = [];
  const unique = (what: string, ids: readonly string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) problems.push(`${what} ${id} is listed twice`);
      seen.add(id);
    }
    return seen;
  };
  const categories = unique("category", defs.categories.map((c) => c.id));
  const assetKinds = unique("asset kind", defs.assetKinds.map((a) => a.id));
  const kinds = unique("block", defs.blocks.map((b) => b.id));
  const types = new Map(defs.blocks.map((b) => [b.id, b]));
  const namespaces = new Set(defs.blocks.flatMap((b) => b.fields.flatMap((f) => (f.type.kind === "name" ? [f.type.namespace] : []))));
  for (const b of defs.blocks) {
    if (!categories.has(b.category)) problems.push(`block ${b.id} is in unknown category ${b.category}`);
    problems.push(...checkFields(b, assetKinds, namespaces));
    problems.push(...checkSlots(b, kinds, types));
  }
  problems.push(...checkRules(defs, kinds));
  problems.push(...checkPalette(defs, kinds, types));
  return problems;
}

/**
 * What is wrong with the fields of one block type: repeated ids, defaults of
 * the wrong kind, a choice whose default is not among its options, an asset
 * field that names an unknown kind, names in the reserved script namespace, a
 * pick from names that nothing gives, and view-only fields that do not exist.
 *
 * @param b The block type.
 * @param assetKinds The ids of the host's asset kinds.
 * @param namespaces The namespaces that some block gives names in.
 */
function checkFields(b: BlockTypeDef, assetKinds: ReadonlySet<string>, namespaces: ReadonlySet<string>): string[] {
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
    if (f.type.kind === "name" && f.type.namespace === SCRIPT_NAMESPACE) problems.push(`${b.id}.${f.id} gives names in the ${SCRIPT_NAMESPACE} namespace, which belongs to the program's scripts`);
    if (f.type.kind === "ref" && f.type.namespace !== SCRIPT_NAMESPACE && !namespaces.has(f.type.namespace)) problems.push(`${b.id}.${f.id} picks from namespace ${f.type.namespace}, which no block gives names in`);
  }
  for (const v of b.editor?.viewOnly ?? []) if (!ids.has(v)) problems.push(`${b.id} lists view-only field ${v}, which it does not have`);
  return problems;
}

/**
 * What is wrong with the slots of one block type: repeated ids, blocks they
 * accept that do not exist, limits that do not fit, and starting blocks that
 * the slot would not take.
 *
 * @param b The block type.
 * @param kinds Every block type id.
 * @param types Every block type, by id.
 */
function checkSlots(b: BlockTypeDef, kinds: ReadonlySet<string>, types: ReadonlyMap<string, BlockTypeDef>): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const s of b.slots ?? []) {
    if (ids.has(s.id)) problems.push(`${b.id}/${s.id} is listed twice`);
    ids.add(s.id);
    for (const kind of s.accepts) if (!kinds.has(kind)) problems.push(`${b.id}/${s.id} accepts unknown block ${kind}`);
    if (s.min !== undefined && s.max !== undefined && s.min > s.max) problems.push(`${b.id}/${s.id} needs at least ${s.min} but allows at most ${s.max}`);
    problems.push(...checkBlocks(`${b.id}/${s.id}`, s.fill ?? [], s, types));
  }
  return problems;
}

/**
 * What is wrong with some blocks that are put in a place: blocks that do not
 * exist, that the place does not accept, that set fields or fill slots their
 * type does not have (or set a field to the wrong kind of value), and more
 * blocks than the place allows. The blocks inside them are checked the same
 * way.
 *
 * @param where Names the place, for the messages.
 * @param blocks The blocks that are put there.
 * @param place What the place accepts and how many it allows.
 * @param types Every block type, by id.
 */
function checkBlocks(where: string, blocks: readonly StarterBlock[], place: Pick<SlotDef, "accepts" | "max">, types: ReadonlyMap<string, BlockTypeDef>): string[] {
  const problems: string[] = [];
  if (place.max !== undefined && blocks.length > place.max) problems.push(`${where} starts with ${blocks.length} blocks but allows at most ${place.max}`);
  for (const s of blocks) {
    const type = types.get(s.kind);
    if (!type) {
      problems.push(`${where} starts with unknown block ${s.kind}`);
      continue;
    }
    if (!place.accepts.includes(s.kind)) problems.push(`${where} starts with ${s.kind}, which it does not accept`);
    problems.push(...checkPreset(`${where}/${s.kind}`, type, s, types));
  }
  return problems;
}

/**
 * What is wrong with the fields and slots that are set on a block of one type
 * (by a starter or a palette entry), and with the blocks inside it.
 *
 * @param where Names the block, for the messages.
 * @param type The block's type.
 * @param preset What is set.
 * @param types Every block type, by id.
 */
function checkPreset(where: string, type: BlockTypeDef, preset: Omit<StarterBlock, "kind">, types: ReadonlyMap<string, BlockTypeDef>): string[] {
  const problems: string[] = [];
  for (const [id, value] of Object.entries(preset.args ?? {})) {
    const field = type.fields.find((f) => f.id === id);
    if (!field) problems.push(`${where} sets unknown field ${id}`);
    else if ((field.type.kind === "flag") !== (typeof value === "boolean")) problems.push(`${where} sets ${id} to the wrong kind of value`);
  }
  for (const [id, inside] of Object.entries(preset.slots ?? {})) {
    const slot = type.slots?.find((s) => s.id === id);
    if (!slot) problems.push(`${where} fills unknown slot ${id}`);
    else problems.push(...checkBlocks(`${where}/${id}`, inside, slot, types));
  }
  return problems;
}

/**
 * What is wrong with the rules for scripts: blocks that do not exist, and
 * rules that leave a program with no script, or an entry script with no way to
 * be written.
 *
 * @param defs The definitions.
 * @param kinds Every block type id.
 */
function checkRules(defs: BlockDefinitions, kinds: ReadonlySet<string>): string[] {
  const { rules } = defs;
  const problems: string[] = [];
  for (const kind of rules.accepts) if (!kinds.has(kind)) problems.push(`the scripts accept unknown block ${kind}`);
  for (const kind of rules.launch?.accepts ?? []) if (!kinds.has(kind)) problems.push(`the launch script accepts unknown block ${kind}`);
  if (rules.launch && rules.launch.accepts.length === 0) problems.push("the rules have a launch script but it accepts no blocks");
  for (const kind of rules.globals ?? []) if (!kinds.has(kind)) problems.push(`the global scripts accept unknown block ${kind}`);
  if (rules.entry === undefined && !rules.named && rules.globals === undefined) problems.push("the rules allow no script at all");
  if (rules.entry !== undefined && rules.accepts.length === 0) problems.push("the rules have an entry script but it accepts no blocks");
  if (rules.entry === undefined && !rules.named && rules.accepts.length > 0) problems.push("the rules accept blocks in scripts, but there are none");
  return problems;
}

/**
 * What is wrong with the palette: repeated entries, variants that do not exist
 * or that nothing accepts (so they could never be dropped), and presets that do
 * not fit a variant.
 *
 * @param defs The definitions.
 * @param kinds Every block type id.
 * @param types Every block type, by id.
 */
function checkPalette(defs: BlockDefinitions, kinds: ReadonlySet<string>, types: ReadonlyMap<string, BlockTypeDef>): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const accepted = new Set<string>([...defs.rules.accepts, ...(defs.rules.launch?.accepts ?? []), ...(defs.rules.globals ?? []), ...defs.blocks.flatMap((b) => (b.slots ?? []).flatMap((s) => s.accepts))]);
  for (const e of defs.palette) {
    if (seen.has(e.id)) problems.push(`palette entry ${e.id} is listed twice`);
    seen.add(e.id);
    if (e.variants.length === 0) problems.push(`palette entry ${e.id} has no variants`);
    if (e.tab !== undefined && !defs.categories.some((c) => c.id === e.tab)) problems.push(`palette entry ${e.id} is in the tab of unknown category ${e.tab}`);
    for (const v of e.variants) {
      const type = types.get(v);
      if (!kinds.has(v) || !type) problems.push(`palette entry ${e.id} offers unknown block ${v}`);
      else {
        if (!accepted.has(v)) problems.push(`palette entry ${e.id} offers ${v}, which nothing accepts`);
        if (e.preset) problems.push(...checkPreset(`palette entry ${e.id}/${v}`, type, e.preset, types));
      }
    }
  }
  return problems;
}
