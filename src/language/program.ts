import type { BlockSet } from "./commands";
import { BUILD, type Block, LAUNCH, type Program, type Script, ScriptKind } from "./types";

/**
 * Functions for working with programs.  These won't modify a program, but might
 * make a new one.
 */

/**
 * Make a program with nothing in it.
 *
 * @param launch Also give it an empty `launch` script, for a host that has one.
 */
export function createEmptyProgram(launch = false): Program {
  return [{ id: "s1", name: BUILD, blocks: [] }, ...(launch ? [{ id: "s2", name: LAUNCH, blocks: [] }] : [])];
}

/**
 * The program with a `launch` script in it if the block set's rules have one
 * and the program has none: a file or a saved program from before there was
 * one is still a program of the host.
 *
 * @param blockSet The block kinds.
 * @param program The program (not changed).
 */
export function withLaunch(blockSet: BlockSet, program: Program): Program {
  if (!blockSet.defs.rules.launch || program.some((s) => s.name === LAUNCH)) return program;
  return [...program, { id: freshScriptId(program), name: LAUNCH, blocks: [] }];
}

/** The index in the program of the `launch` script, or -1 if there is none */
export function findLaunchIndex(program: Program): number {
  return program.findIndex((s) => s.name === LAUNCH);
}

/**
 * What a script is: global (no name), `build`, `launch`, or a named script.
 *
 * @param script The script.
 */
export function scriptKind(script: Script): ScriptKind {
  if (script.name === undefined) return ScriptKind.Global;
  return script.name === BUILD ? ScriptKind.Build : script.name === LAUNCH ? ScriptKind.Launch : ScriptKind.Named;
}

/** The index in the program of the `build` script, or -1 if there is none */
export function findBuildIndex(program: Program): number {
  return program.findIndex((s) => s.name === BUILD);
}

/**
 * The index in the program of the script with this id, or undefined if there is
 * no such script.  An index is only good until the program is changed: keep
 * the id, and look the script up again.
 */
export function findScript(program: Program, id: string): number | undefined {
  const index = program.findIndex((s) => s.id === id);
  return index < 0 ? undefined : index;
}

/** Is this a program with nothing in it (just an empty `build`, and an empty `launch` if there is one)? */
export function isBlank(program: Program): boolean {
  return program.every((s) => (s.name === BUILD || s.name === LAUNCH) && s.blocks.length === 0) && program.some((s) => s.name === BUILD);
}

/** Does the program have any blocks at all, in any script? */
export function hasBlocks(program: Program): boolean {
  return program.some((s) => s.blocks.length > 0);
}

/** A global script: no name, only `set` blocks */
export function isGlobalScript(script: Script): boolean {
  return script.name === undefined;
}

/**
 * Where a block sits: the script it is in, the list it is in, and what holds
 * that list (null for the top of a script).
 *
 * This is a cursor.  `findBlock` works it out each time it is asked, from the
 * program, and nothing stores it, so nothing has to be kept up to date when the
 * program changes: ask again.  It points into the program it was found in, not
 * a copy.
 */
export interface BlockLocation {
  /** The block itself */
  block: Block;
  /** The script that holds the block (at any depth) */
  script: Script;
  /**
   * The list it is in, with the blocks beside it: the list in its parent's
   * slot, or the script's `blocks`
   */
  siblings: Block[];
  /** Its place in `siblings` */
  index: number;
  /** The block that holds `siblings`, or null at the top of a script */
  parent: Block | null;
  /** The slot of `parent` that `siblings` is, or null at the top of a script */
  slotId: string | null;
}

/**
 * A place in one list of blocks where blocks can be put, one of two kinds:
 * - In a slot of another block, such as the shape of an extrude
 * - In a script, given by its id
 *
 * Either way it goes before `index`: 0 is "first", and the length of the list
 * is "last".
 */
export type ListPoint = { parentId: string; slotId: string; index: number } | { scriptId: string; index: number };

/**
 * A place within a program where blocks can be put. There are three kinds:
 * - A place in a list of blocks, inside a block or in a script
 * - A new script, which is added to the end of the program's list: a global
 *   one when every block is `set`, and otherwise a named one, which gets a name
 *   nobody has.
 * - The end of the `build` script, which is where blocks that are simply added
 *   to the program go. If there is no `build` yet, one is made.
 */
export type InsertPoint = ListPoint | { newScript: true } | { end: true };

/**
 * The blocks that a holder dropped at `point` would wrap: when exactly one
 * block is being put there, it is a holder with nothing inside it, and the list
 * has blocks from `point` on, all of which one of the holder's slots takes,
 * those blocks, in order. Otherwise, none (the blocks are simply put there).
 *
 * A new script or the end of the program is never a place to wrap, and neither
 * is a global script (which holds only a few kinds of block).
 *
 * @param blockSet The block kinds.
 * @param program The program the blocks are being put in (without them, if they
 *                were carried out of it).
 * @param point Where they go.
 * @param blocks The blocks being put there.
 */
export function blocksToWrap(blockSet: BlockSet, program: Program, point: InsertPoint, blocks: Block[]): Block[] {
  if (blocks.length !== 1 || "newScript" in point || "end" in point) return [];
  const [holder] = blocks;
  if (!blockSet.isHolder(holder.kind) || childBlocks(holder).length) return [];
  const script = "scriptId" in point ? program.find((s) => s.id === point.scriptId) : undefined;
  if (script && isGlobalScript(script)) return [];
  const list = "parentId" in point ? findBlock(program, point.parentId)?.block.slots?.[point.slotId] : script?.blocks;
  const following = list?.slice(point.index) ?? [];
  const slot = following.length ? blockSet.slotThatTakes(holder.kind, following.map((b) => b.kind)) : undefined;
  return slot && canHold(blockSet, following, holder.kind, slot.id) ? following : [];
}

/**
 * The lists of blocks that a block holds, one for each of its slots, in the
 * order of its slots.
 *
 * @param block The block.
 */
export function childLists(block: Block): Block[][] {
  return Object.values(block.slots ?? {});
}

/**
 * Every block directly inside a block, in any slot, in the order of its slots.
 *
 * @param block The block.
 */
export function childBlocks(block: Block): Block[] {
  return childLists(block).flat();
}

/**
 * Every block in a list of blocks, at any depth: outer ones before the ones
 * inside them
 */
export function blocksWithin(blocks: Block[]): Block[] {
  return blocks.flatMap((b) => [b, ...blocksWithin(childBlocks(b))]);
}

/** Every block in the program, outer ones before the ones inside them */
export function allBlocks(program: Program): Block[] {
  return blocksWithin(program.flatMap((s) => s.blocks));
}

/**
 * Look for the block with this id in one list of blocks, and in the lists
 * inside them.
 *
 * @param id The id to find.
 * @param siblings The list to look in.
 * @param parent The block that holds `siblings`, or null at the top of a script.
 * @param slotId The slot of `parent` that `siblings` is, or null at the top of a script.
 * @param script The script that `siblings` is in, or is inside of.
 */
function searchList(id: string, siblings: Block[], parent: Block | null, slotId: string | null, script: Script): BlockLocation | undefined {
  for (let index = 0; index < siblings.length; index++) {
    const block = siblings[index];
    if (block.id === id) return { block, script, siblings, index, parent, slotId };
    for (const [slot, list] of Object.entries(block.slots ?? {})) {
      const inner = searchList(id, list, block, slot, script);
      if (inner) return inner;
    }
  }
  return undefined;
}

/**
 * Where the block with this id is, at any depth, or undefined if there is no
 * such block. The result points into `program` itself, not a copy.
 */
export function findBlock(program: Program, id: string): BlockLocation | undefined {
  for (const script of program) {
    const found = searchList(id, script.blocks, null, null, script);
    if (found) return found;
  }
  return undefined;
}

/**
 * Can a block of this kind be put in a slot of a block of kind `parentKind`?
 *
 * @param blockSet The block kinds.
 * @param parentKind The kind of the block that would hold it.
 * @param slotId The slot of the parent.
 * @param kind The kind of the block to put there.
 */
export function accepts(blockSet: BlockSet, parentKind: string, slotId: string, kind: string): boolean {
  return blockSet.accepts(parentKind, slotId, kind);
}

/**
 * Can these blocks, with everything inside them, be put in this slot of a block
 * of kind `parentKind`? Each block has to be one the slot takes, and so does
 * everything inside it, in the slot it is in.
 *
 * @param blockSet The block kinds.
 * @param blocks The blocks to put there, with the blocks inside them.
 * @param parentKind The kind of the block that would hold them.
 * @param slotId The slot of the parent.
 */
export function canHold(blockSet: BlockSet, blocks: Block[], parentKind: string, slotId: string): boolean {
  return blocks.every((b) => accepts(blockSet, parentKind, slotId, b.kind) && Object.entries(b.slots ?? {}).every(([slot, inside]) => canHold(blockSet, inside, b.kind, slot)));
}

/**
 * Can these blocks, with everything inside them, be put directly in this
 * script's list of blocks? Each has to be one that the script takes
 * (`acceptsInScript`), and everything inside it has to belong where it is.
 *
 * @param blockSet The block kinds.
 * @param blocks The blocks to put there, with the blocks inside them.
 * @param script The script.
 */
export function canHoldInScript(blockSet: BlockSet, blocks: Block[], script: Script): boolean {
  return blocks.every((b) => acceptsInScript(blockSet, script, b.kind) && Object.entries(b.slots ?? {}).every(([slot, inside]) => canHold(blockSet, inside, b.kind, slot)));
}

/**
 * Can a block of this kind be a direct member of this script's own list of
 * blocks (as opposed to being inside a holder in it: that is
 * `accepts(parentKind, slotId, kind)`)? A named script (`build` too) takes what
 * the rules give it, and a global script what the rules give global scripts.
 *
 * @param blockSet The block kinds.
 * @param script The script.  Only its name matters: it says which kind of
 *               script it is.
 * @param kind The kind of block.
 */
export function acceptsInScript(blockSet: BlockSet, script: Script, kind: string): boolean {
  return blockSet.acceptsInScript(scriptKind(script), kind);
}

/** A script with a name, for asking what a named script takes */
const NAMED_PROBE: Script = { id: "", name: "script", blocks: [] };

/**
 * Can these blocks start a new named script, which is what dropping them in
 * empty space does? Only if there are some, and a script takes every one.
 *
 * @param blockSet The block kinds.
 * @param blocks The blocks, with the blocks inside them.
 */
export function canStartNamedScript(blockSet: BlockSet, blocks: Block[]): boolean {
  return blocks.length > 0 && canHoldInScript(blockSet, blocks, NAMED_PROBE);
}

/** A script with no name, for asking what a global script takes */
const GLOBAL_PROBE: Script = { id: "", blocks: [] };

/**
 * Can these blocks start a new global script? Only if there are some, and a
 * global script takes every one.
 *
 * @param blockSet The block kinds.
 * @param blocks The blocks, with the blocks inside them.
 */
export function canStartScript(blockSet: BlockSet, blocks: Block[]): boolean {
  return blocks.length > 0 && canHoldInScript(blockSet, blocks, GLOBAL_PROBE);
}

/**
 * Gives a new id each time it is called, one that no block uses: b1, b2, ...
 * The largest `bN` is looked for once, and it counts up from there.
 *
 * This looks through every block each time a counter is made, and does not
 * remember a count between calls.  That is cheap (a program has at most
 * thousands of blocks, and it is done once per edit), and a remembered count
 * would be state derived from the program that must be saved, restored on load,
 * and kept right through undo, loaded files and ids made by other code, where
 * a look through the blocks is always right.
 *
 * @param program The program whose ids are taken.
 * @param extra Blocks made but not in the program yet, whose ids are taken too.
 */
export function idCounter(program: Program, extra: Block[] = []): () => string {
  let max = 0;
  for (const b of [...allBlocks(program), ...blocksWithin(extra)]) {
    const n = /^b(\d+)$/.exec(b.id);
    if (n) max = Math.max(max, Number(n[1]));
  }
  return () => `b${++max}`;
}

/**
 * The id a new script starts with: s1, s2, ... one more than the largest `sN`
 * of any script.
 *
 * Like `idCounter`, this looks through the scripts each time (there are only a
 * handful, and it is done once per edit), because a remembered count would be
 * derived state that has to be kept right, and a look is always right.
 *
 * @param program The program whose script ids are taken.
 */
export function freshScriptId(program: Program): string {
  let max = 0;
  for (const s of program) {
    const n = /^s(\d+)$/.exec(s.id);
    if (n) max = Math.max(max, Number(n[1]));
  }
  return `s${max + 1}`;
}

/**
 * The name a new script starts with: script1, script2, ... the first that no
 * script has.
 *
 * This looks through the scripts each time (there are only a handful, and it is
 * done once per edit), which is cheaper than keeping a counter right.
 *
 * @param program The program whose script names are taken.
 */
export function freshScriptName(program: Program): string {
  let n = 1;
  while (program.some((s) => s.name === `script${n}`)) n++;
  return `script${n}`;
}
