import { type BlockDefinitions, type BlockTypeDef, type FieldDef, SCRIPT_NAMESPACE, plainPalette } from "../../src/language/definitions";
import { BlockSet } from "../../src/language/commands";
import type { Block, Program } from "../../src/language/types";

/**
 * A small set of blocks for tests: a game with actors, parts that go in their
 * slots, a callback, and a `repeat` that is one block type among statements and
 * another among the points of a polygon.
 */

/** The blocks that are statements: they go in scripts and in callbacks. */
export const STATEMENTS = ["set", "repeatDo", "use", "actor"];

/** A number field. */
const num = (id: string, def = "0"): FieldDef => ({ id, label: id, type: { kind: "expr" }, default: def });

/**
 * A small, complete set: a game with actors, parts that go in their slots, a
 * callback, and a `repeat` that is one block type among statements and another
 * among the points of a polygon.
 */
export function gameDefinitions(): BlockDefinitions {
  const blocks: BlockTypeDef[] = [
    { id: "set", word: "set", category: "control", fields: [{ id: "name", label: "name", type: { kind: "name", namespace: "variable" }, default: "x" }, num("value")] },
    { id: "repeatDo", word: "repeat", category: "control", fields: [num("times", "3"), { id: "counter", label: "counting with", type: { kind: "name", namespace: "variable" }, default: "i" }], slots: [{ id: "do", accepts: STATEMENTS }] },
    { id: "repeatPoints", word: "repeat", category: "control", fields: [num("times", "3"), { id: "counter", label: "counting with", type: { kind: "name", namespace: "variable" }, default: "i" }], slots: [{ id: "do", accepts: ["point", "repeatPoints"] }] },
    { id: "use", word: "use", category: "control", fields: [{ id: "script", label: "script", type: { kind: "ref", namespace: SCRIPT_NAMESPACE }, default: "" }] },
    {
      id: "actor",
      word: "actor",
      category: "actors",
      fields: [{ id: "name", label: "called", type: { kind: "name", namespace: "actor" }, default: "" }, num("x"), num("y"), { id: "visible", label: "visible", type: { kind: "flag" }, default: true }],
      slots: [
        { id: "body", label: "body", accepts: ["circle", "box", "polygon"], min: 1, max: 1, fill: [{ kind: "circle" }] },
        { id: "behaviors", label: "behaviors", accepts: ["collectable", "chase"] },
      ],
      editor: { hideable: true, viewOnly: ["visible"] },
    },
    { id: "circle", word: "circle", category: "parts", fields: [num("radius", "1"), { id: "color", label: "color", type: { kind: "choice", options: [{ value: "red", label: "red" }, { value: "blue", label: "blue" }] }, default: "red" }] },
    { id: "box", word: "box", category: "parts", fields: [num("width", "1"), { id: "image", label: "image", type: { kind: "asset", assetKind: "image" }, default: "" }] },
    {
      id: "polygon",
      word: "polygon",
      category: "parts",
      fields: [],
      slots: [{ id: "points", accepts: ["point", "repeatPoints"], min: 3, fill: [{ kind: "point" }, { kind: "point", args: { x: "1" } }, { kind: "point", args: { y: "1" } }], numbered: "p" }],
    },
    { id: "point", word: "point", category: "parts", fields: [num("x"), num("y")] },
    {
      id: "collectable",
      word: "collectable",
      category: "parts",
      fields: [],
      slots: [{ id: "collected", label: "when collected", accepts: STATEMENTS, deferred: true, provides: [{ namespace: "actor", name: "collector", label: "the actor that collected it" }] }],
      assistant: { hint: "Disappears when an actor touches it" },
    },
    { id: "chase", word: "chase", category: "parts", fields: [{ id: "target", label: "target", type: { kind: "ref", namespace: "actor" }, default: "" }, num("speed", "2")] },
  ];
  return {
    categories: [
      { id: "control", label: "Control", token: "cat-control" },
      { id: "actors", label: "Actors", token: "cat-actors" },
      { id: "parts", label: "Parts", token: "cat-parts" },
    ],
    blocks,
    palette: [
      ...plainPalette(blocks.filter((b) => b.id !== "repeatDo" && b.id !== "repeatPoints")),
      { id: "repeat", label: "repeat", variants: ["repeatDo", "repeatPoints"] },
    ],
    assetKinds: [{ id: "image", label: "Image", extensions: [".png", ".jpg"] }],
    rules: { entry: "build", named: true, accepts: STATEMENTS, globals: ["set"] },
  };
}


/** The set as a block set. */
export const GAME = new BlockSet(gameDefinitions());

/** A block with an id, made by the set: every slot it has is there, empty, and `rest` fills the first slot that takes it all. */
export const blk = (id: string, kind: string, args: Record<string, string | boolean> = {}, rest: Block[] = []): Block => {
  const block = GAME.with(kind, id, args);
  if (rest.length) {
    const slot = GAME.slotThatTakes(kind, rest.map((b) => b.kind));
    if (!slot) throw new Error(`no slot of ${kind} takes ${rest.map((b) => b.kind).join(", ")}`);
    block.slots![slot.id] = rest;
  }
  return block;
};

/** A program of one script, `build`, with these blocks. */
export const build = (...blocks: Block[]): Program => [{ id: "s1", name: "build", blocks }];

/** The ids of blocks, in order. */
export const ids = (blocks: Block[]) => blocks.map((b) => b.id);
