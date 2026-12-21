import type { Program } from "../../language/types";
import { findBlock } from "../../language/program";
import { type ProgramLayout, type Rect, PartKind } from "../layout";

/**
 * Naming a place in the workspace, so that a guide can point at it. A name is
 * written `kind:id`: `block:b3` is the header of that block, `group:b3` is the
 * block with everything inside it, `field:b3.width` is one field of a block,
 * and `script:s1` is a whole script. Names of this form are for the editor, and
 * every other name belongs to the page.
 */

/** What a name in the workspace points at */
export enum TargetKind {
  /** A block's header: its words and fields, without what is inside it */
  Block = "block",
  /** A block with everything inside it */
  Group = "group",
  /** One field (or tick) of a block */
  Field = "field",
  /** A whole script, with its header */
  Script = "script",
}

/** A place in the workspace */
export interface EditorTarget {
  /** What it points at */
  kind: TargetKind;
  /** The id of the block, or of the script */
  id: string;
  /** For a field: the id of its parameter */
  param?: string;
}

/**
 * The place that a name stands for.
 *
 * @param name The name, such as `field:b3.width`.
 * @returns Undefined when the name is not one of the workspace's.
 */
export function parseEditorTarget(name: string): EditorTarget | undefined {
  const at = name.indexOf(":");
  const kind = Object.values(TargetKind).find((k) => k === name.slice(0, at));
  const rest = name.slice(at + 1);
  if (at < 0 || kind === undefined || !rest) return undefined;
  if (kind !== TargetKind.Field) return { kind, id: rest };
  const dot = rest.lastIndexOf(".");
  return dot > 0 && dot < rest.length - 1 ? { kind, id: rest.slice(0, dot), param: rest.slice(dot + 1) } : undefined;
}

/** The smallest rectangle that holds all of these. */
function around(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return { x, y, w: Math.max(...rects.map((r) => r.x + r.w)) - x, h: Math.max(...rects.map((r) => r.y + r.h)) - y };
}

/**
 * Where a place is in the workspace, as it is laid out now. A block that is
 * hidden inside a folded block or script is not laid out, so the place stands
 * for the nearest thing that holds it and is shown: the folded block's header,
 * or the script's. That is what the person can see of it.
 *
 * @param layout The layout of the program.
 * @param program The program the layout is of.
 * @param target The place.
 * @returns The rectangle in the workspace's meters, or undefined when there is no such block or script.
 */
export function targetRect(layout: ProgramLayout, program: Program, target: EditorTarget): Rect | undefined {
  if (target.kind === TargetKind.Script) return layout.scripts.find((s) => s.scriptId === target.id)?.frame;
  const laid = layout.blocks.find((b) => b.block.id === target.id);
  if (!laid) {
    const found = findBlock(program, target.id);
    if (!found) return undefined;
    for (let holder = found.parent; holder; holder = findBlock(program, holder.id)?.parent ?? null) {
      const shown = layout.blocks.find((b) => b.block.id === holder.id);
      if (shown) return around(shown.rows);
    }
    return layout.scripts.find((s) => s.scriptId === found.script.id)?.header;
  }
  if (target.kind === TargetKind.Group) return laid.bounds;
  if (target.kind === TargetKind.Block) return around(laid.rows);
  return laid.parts.find((p) => (p.kind === PartKind.Field || p.kind === PartKind.Flag || p.kind === PartKind.Caption) && p.param?.id === target.param)?.rect;
}
