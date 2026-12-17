/**
 * What the editor asks of a block type about its switches.
 */

import type { BlockTypeDef } from "../definitions";

/**
 * May a block of this type be hidden (the eye)? Only a block that makes
 * something of its own can be, and the host says which do.
 *
 * @param def The block type.
 */
export function canHide(def: BlockTypeDef): boolean {
  return def.editor?.hideable === true;
}

/**
 * May a block of this type be switched off (the power switch)? Only a block
 * that changes what is inside it can be: switched off, what is inside passes
 * through as it was.
 *
 * @param def The block type.
 */
export function canDisable(def: BlockTypeDef): boolean {
  return def.editor?.switchable === true;
}
