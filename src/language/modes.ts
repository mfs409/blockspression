import { type BlockSet, canDisable, canHide } from "./commands";
import type { BlockTypeDef, PaletteEntry } from "./definitions";
import { allBlocks, canStartNamedScript } from "./program";
import type { Block, Program } from "./types";

/**
 * Modes: how much of the interface a person is shown. A mode says which kinds
 * of block the palette offers, so that a beginner sees a few blocks and an
 * experienced person sees everything. A block that is offered has all of its
 * fields. A mode only changes what is offered: it never changes what a program
 * builds, and it never hides what is already there.
 *
 * A mode is about what is offered, never about what a program means.
 */

/**
 * A mode: how much of each kind of block is offered, and whether the person
 * has the switches and scripts. The three are separate fields so that a kind
 * of block can never be mistaken for one of the other settings.
 */
export interface ModeSpec {
  /** The ids of the kinds of block the mode offers. A kind not listed is not offered. */
  readonly blocks: readonly string[];
  /**
   * Whether blocks have the eye (hides a shape, or shows it again) and the power
   * switch (turns off a block that changes what is inside it). One setting
   * governs both, so a mode cannot offer one without the other. A block that is
   * hidden or disabled always has its switch, so it can be turned back on.
   */
  readonly switches: boolean;
  /**
   * Whether scripts besides `build` (global scripts and named scripts) are a
   * thing: a mode that has them lets you make them, and a mode that does not
   * has only `build`, where the blocks connect to one another and dropping blocks
   * in empty space is refused. "Lets you make them" means "+ new script" is
   * offered in the palette, a named script's name and inputs are shown as chips
   * to edit, with a button to remove it, a script can be moved by its header,
   * and a `set` block dropped in empty space becomes a new global script. A
   * program that has other scripts still shows and runs them in any mode, as
   * text headers.
   */
  readonly scripts: boolean;
}

/**
 * Does this mode let you make scripts besides `build`? With no mode, yes.
 *
 * @param mode The mode in use, if any.
 */
export function allowsScripts(mode: ModeSpec | undefined): boolean {
  return mode ? mode.scripts : true;
}

/**
 * Does this mode have the eye and the power switch? With no mode, yes.
 *
 * @param mode The mode in use, if any.
 */
function offersSwitches(mode: ModeSpec | undefined): boolean {
  return mode ? mode.switches : true;
}

/**
 * May blocks that were carried be dropped in empty space? That starts a new
 * script, so it is allowed only in a mode that has scripts, and only for blocks
 * that a script takes (not a vertex, for example). Anywhere else the blocks go
 * back to where they came from.
 *
 * @param blockSet The block kinds.
 * @param mode The mode in use, if any.
 * @param blocks The blocks that are being carried.
 */
export function canDropFree(blockSet: BlockSet, mode: ModeSpec | undefined, blocks: Block[]): boolean {
  return allowsScripts(mode) && canStartNamedScript(blockSet, blocks);
}

/**
 * Does a block show an eye? Only a block of a kind that the host says may be
 * hidden does, and a block that is hidden always has its eye, so that it can be
 * shown again.
 *
 * @param def The block type the block is of.
 * @param mode The mode in use, if any.
 * @param block The block.
 */
export function showsEye(def: BlockTypeDef, mode: ModeSpec | undefined, block: Block): boolean {
  return canHide(def) && (block.hidden === true || offersSwitches(mode));
}

/**
 * Does a block show a power switch? Only a block that changes what is inside it
 * can be disabled (and the mode offers the switches).
 *
 * @param def The block type the block is of.
 * @param mode The mode in use, if any.
 * @param block The block.
 */
export function showsPower(def: BlockTypeDef, mode: ModeSpec | undefined, block: Block): boolean {
  return canDisable(def) && (block.disabled === true || offersSwitches(mode));
}

/** A mode that can be chosen: its name, and which blocks it offers */
export interface UiMode {
  /** What the mode is called */
  name: string;
  /** What the mode offers, in a sentence, for a person choosing */
  description: string;
  /** Which blocks the mode offers, and whether it has the switches and scripts */
  spec: ModeSpec;
}

/**
 * Does the mode offer this kind of block? A mode lists palette entries, so a
 * kind is offered when the entry that has it is. A kind that no entry has is
 * made only by other blocks, and always is. With no mode, every kind is
 * offered.
 *
 * @param blockSet The block kinds.
 * @param mode The mode in use, if any.
 * @param kind The kind of block.
 */
export function offers(blockSet: BlockSet, mode: ModeSpec | undefined, kind: string): boolean {
  const entry = blockSet.entryOf(kind);
  return mode && entry ? mode.blocks.includes(entry.id) : true;
}

/**
 * The palette entries a mode offers, in the palette's order
 *
 * @param blockSet The block kinds.
 * @param mode The mode in use, if any.
 */
export function offeredEntries(blockSet: BlockSet, mode: ModeSpec | undefined): PaletteEntry[] {
  return blockSet.palette.filter((e) => !mode || mode.blocks.includes(e.id));
}

/**
 * The palette entries that a program uses and the mode does not offer: they
 * stay in the program, so the person can be told that the mode does not offer
 * them.
 *
 * @param blockSet The block kinds.
 * @param program The program.
 * @param mode The mode in use, if any.
 */
export function hiddenEntriesUsed(blockSet: BlockSet, program: Program, mode: ModeSpec | undefined): string[] {
  return [...new Set(allBlocks(program).filter((b) => !offers(blockSet, mode, b.kind)).map((b) => blockSet.entryOf(b.kind)!.id))];
}
