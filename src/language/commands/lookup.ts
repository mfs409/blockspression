import type { BlockDefinitions, BlockTypeDef, CategoryDef, PaletteEntry, ProgramRules, SlotDef, StarterBlock } from "../definitions";
import { type Block, ScriptKind } from "../types";

/**
 * A set of block types: the definitions that a host gave, found by id, and the
 * making of blocks from them. A program, the editor and the assistant are all
 * about one set, which they are given.
 */
export class BlockSet {
  /** The block types, by id. */
  private readonly byId: Map<string, BlockTypeDef>;
  /** The palette entries, by id. */
  private readonly entriesById: Map<string, PaletteEntry>;
  /** The palette entry that offers each block type. */
  private readonly entryOfKind = new Map<string, PaletteEntry>();
  /** The categories, by id. */
  private readonly categoriesById: Map<string, CategoryDef>;

  /**
   * @param defs What the host says its blocks are. They are trusted: whoever
   *             makes them checks them (`checkDefinitions`).
   */
  constructor(readonly defs: BlockDefinitions) {
    this.byId = new Map(defs.blocks.map((b) => [b.id, b]));
    this.entriesById = new Map(defs.palette.map((e) => [e.id, e]));
    this.categoriesById = new Map(defs.categories.map((c) => [c.id, c]));
    for (const e of defs.palette) for (const v of e.variants) if (!this.entryOfKind.has(v)) this.entryOfKind.set(v, e);
  }

  /** Every block type, in the order the host listed them. */
  get types(): readonly BlockTypeDef[] {
    return this.defs.blocks;
  }

  /** The palette entries, in order. */
  get palette(): readonly PaletteEntry[] {
    return this.defs.palette;
  }

  /** What the scripts of a program may be. */
  get rules(): ProgramRules {
    return this.defs.rules;
  }

  /**
   * The block type with this id (a block's `kind`), or undefined if there is
   * none.
   *
   * @param id The id of the block type.
   */
  type(id: string): BlockTypeDef | undefined {
    return this.byId.get(id);
  }

  /**
   * The palette entry with this id, or undefined if there is none.
   *
   * @param id The id of the entry.
   */
  entry(id: string): PaletteEntry | undefined {
    return this.entriesById.get(id);
  }

  /**
   * The palette entry that offers a block type, or undefined if none does (a
   * block that is only ever made by another block's starting contents).
   *
   * @param kind The id of the block type.
   */
  entryOf(kind: string): PaletteEntry | undefined {
    return this.entryOfKind.get(kind);
  }

  /**
   * The category with this id, or undefined if there is none.
   *
   * @param id The id of the category.
   */
  category(id: string): CategoryDef | undefined {
    return this.categoriesById.get(id);
  }

  /**
   * The slots of a block type, in order (none for a type that holds nothing).
   *
   * @param kind The id of the block type.
   */
  slotsOf(kind: string): readonly SlotDef[] {
    return this.byId.get(kind)?.slots ?? [];
  }

  /**
   * One slot of a block type, or undefined if it has no such slot.
   *
   * @param kind The id of the block type.
   * @param slotId The id of the slot.
   */
  slot(kind: string, slotId: string): SlotDef | undefined {
    return this.slotsOf(kind).find((s) => s.id === slotId);
  }

  /**
   * Does a block of this type hold other blocks, in any slot?
   *
   * @param kind The id of the block type.
   */
  isHolder(kind: string): boolean {
    return this.slotsOf(kind).length > 0;
  }

  /**
   * Can a block of kind `kind` go in a slot of a block of kind `parentKind`?
   *
   * @param parentKind The kind of the block that has the slot.
   * @param slotId The slot.
   * @param kind The kind of the block that would go in it.
   */
  accepts(parentKind: string, slotId: string, kind: string): boolean {
    return this.byId.has(kind) && (this.slot(parentKind, slotId)?.accepts.includes(kind) ?? false);
  }

  /**
   * Can a block of this kind be directly in a script of this kind? `build` and
   * the named scripts take what the rules say, a global script the blocks the
   * rules give it, and the launch script the blocks the rules give it.
   *
   * @param script The kind of script.
   * @param kind The kind of the block.
   */
  acceptsInScript(script: ScriptKind, kind: string): boolean {
    const rules = this.defs.rules;
    const list = script === ScriptKind.Global ? rules.globals : script === ScriptKind.Launch ? rules.launch?.accepts : rules.accepts;
    return this.byId.has(kind) && (list ?? []).includes(kind);
  }

  /**
   * The first slot of a block type that takes all of these kinds, which is
   * where blocks go when a holder is put around them; undefined if no slot of
   * the type takes them all.
   *
   * @param kind The kind of the holder.
   * @param kinds The kinds of the blocks to put in it.
   */
  slotThatTakes(kind: string, kinds: readonly string[]): SlotDef | undefined {
    return this.slotsOf(kind).find((s) => kinds.every((k) => s.accepts.includes(k)));
  }

  /**
   * The block type that a palette entry makes in a place: the first of its
   * variants that `fits` the place.
   *
   * @param entry The entry, or its id.
   * @param fits Whether a block type may go in the place.
   */
  variantFor(entry: PaletteEntry | string, fits: (kind: string) => boolean): string | undefined {
    const e = typeof entry === "string" ? this.entriesById.get(entry) : entry;
    return e?.variants.find(fits);
  }

  /**
   * The types of block that take blocks of this kind in one of their slots, in
   * order: where a block that cannot be put in a script has to go.
   *
   * @param kind The kind of the block.
   */
  holdersOf(kind: string): BlockTypeDef[] {
    return this.defs.blocks.filter((b) => b.slots?.some((s) => s.accepts.includes(kind)));
  }

  /**
   * A new block of this kind, with every field at its default and every slot
   * empty. Throws an Error for a kind that is not a block type.
   *
   * @param kind The kind of the block.
   * @param id The block's id.
   */
  blank(kind: string, id: string): Block {
    const def = this.byId.get(kind);
    if (!def) throw new Error(`no such block type: ${kind}`);
    const block: Block = { id, kind, args: Object.fromEntries(def.fields.map((f) => [f.id, f.default])) };
    if (def.slots) block.slots = Object.fromEntries(def.slots.map((s) => [s.id, []]));
    return block;
  }

  /**
   * A new block of this kind with some of its fields set, and the others at
   * their defaults. The slots are empty.
   *
   * @param kind The kind of the block.
   * @param id The block's id.
   * @param args The fields to set, by field id.
   */
  with(kind: string, id: string, args: Record<string, string | boolean>): Block {
    const block = this.blank(kind, id);
    Object.assign(block.args, args);
    return block;
  }

  /**
   * A new block of this kind that works as soon as it is dropped: what each of
   * its slots starts with is in them, and `preset` is set over that. Every
   * block made, the ones inside too, gets an id from `nextId`, outer ones
   * first. Throws an Error for a kind that is not a block type.
   *
   * @param kind The kind of the block.
   * @param nextId Gives a new id each time it is called.
   * @param preset Fields to set, and slot contents to use in place of the
   *               starting ones.
   */
  make(kind: string, nextId: () => string, preset?: Omit<StarterBlock, "kind">): Block {
    const block = this.blank(kind, nextId());
    Object.assign(block.args, preset?.args);
    for (const slot of this.slotsOf(kind)) {
      const contents = preset?.slots?.[slot.id] ?? slot.fill;
      if (contents) block.slots![slot.id] = contents.map((s) => this.make(s.kind, nextId, s));
    }
    return block;
  }
}
