import { ScriptKind } from "../src/language/types";
import { describe, expect, test } from "vitest";
import { GAME, STATEMENTS, build, ids } from "./helpers/game";

/**
 * A block set: what its definitions say about each block type, and the blocks
 * it makes.
 */

/** Gives b1, b2, ... each time it is called. */
const counter = () => {
  let n = 0;
  return () => `b${++n}`;
};

describe("looking things up", () => {
  test("a block type, a category, an entry and a slot are found by id, and what is not there is not found", () => {
    expect(GAME.type("actor")!.word).toBe("actor");
    expect(GAME.type("nope")).toBeUndefined();
    expect(GAME.category("parts")!.token).toBe("cat-parts");
    expect(GAME.entry("repeat")!.variants).toEqual(["repeatDo", "repeatPoints"]);
    expect(GAME.slot("actor", "body")!.max).toBe(1);
    expect(GAME.slot("actor", "nope")).toBeUndefined();
    expect(GAME.slotsOf("circle")).toEqual([]);
    expect(GAME.isHolder("actor")).toBe(true);
    expect(GAME.isHolder("circle")).toBe(false);
  });

  test("the entry that offers a type is its first, and a type no entry offers has none", () => {
    expect(GAME.entryOf("repeatPoints")!.id).toBe("repeat");
    expect(GAME.entryOf("circle")!.id).toBe("circle");
    expect(GAME.entryOf("nope")).toBeUndefined();
  });

  test("what the slots of a block take, and what a script takes", () => {
    expect(GAME.accepts("actor", "body", "circle")).toBe(true);
    expect(GAME.accepts("actor", "body", "chase")).toBe(false);
    expect(GAME.accepts("actor", "body", "nope")).toBe(false);
    expect(GAME.accepts("actor", "nope", "circle")).toBe(false);
    expect(GAME.acceptsInScript(ScriptKind.Named, "actor")).toBe(true);
    expect(GAME.acceptsInScript(ScriptKind.Named, "circle")).toBe(false);
    expect(GAME.acceptsInScript(ScriptKind.Global, "set")).toBe(true);
    expect(GAME.acceptsInScript(ScriptKind.Global, "actor")).toBe(false);
  });

  test("a holder is put around blocks by the first of its slots that takes them all", () => {
    expect(GAME.slotThatTakes("actor", ["chase", "collectable"])!.id).toBe("behaviors");
    expect(GAME.slotThatTakes("actor", ["circle"])!.id).toBe("body");
    expect(GAME.slotThatTakes("actor", ["circle", "chase"])).toBeUndefined();
    expect(GAME.slotThatTakes("circle", ["circle"])).toBeUndefined();
  });

  test("an entry makes the first variant that fits the place, or none", () => {
    expect(GAME.variantFor("repeat", (kind) => STATEMENTS.includes(kind) || kind === "repeatDo")).toBe("repeatDo");
    expect(GAME.variantFor("repeat", (kind) => kind === "repeatPoints")).toBe("repeatPoints");
    expect(GAME.variantFor("repeat", () => false)).toBeUndefined();
    expect(GAME.variantFor("nope", () => true)).toBeUndefined();
  });

  test("the blocks that hold a kind are listed in the order of the set", () => {
    expect(GAME.holdersOf("point").map((t) => t.id)).toEqual(["repeatPoints", "polygon"]);
    expect(GAME.holdersOf("circle").map((t) => t.id)).toEqual(["actor"]);
    expect(GAME.holdersOf("actor").map((t) => t.id)).toEqual(["repeatDo", "collectable"]);
  });
});

describe("making blocks", () => {
  test("a blank block has every field at its default and every slot, empty, in the order of the type", () => {
    const actor = GAME.blank("actor", "a");
    expect(actor).toEqual({ id: "a", kind: "actor", args: { name: "", x: "0", y: "0", visible: true }, slots: { body: [], behaviors: [] } });
    expect(GAME.blank("circle", "c").slots).toBeUndefined();
    expect(() => GAME.blank("nope", "x")).toThrow(/no such block type/);
  });

  test("with sets some fields, over the defaults, and leaves the slots empty", () => {
    expect(GAME.with("circle", "c", { radius: "4" }).args).toEqual({ radius: "4", color: "red" });
  });

  test("make fills each slot with what it starts with, outer blocks first, so that the block works as soon as it is dropped", () => {
    const actor = GAME.make("actor", counter());
    expect(actor.id).toBe("b1");
    expect(actor.slots!.body.map((b) => [b.id, b.kind])).toEqual([["b2", "circle"]]);
    expect(actor.slots!.behaviors).toEqual([]);
    const polygon = GAME.make("polygon", counter());
    expect(polygon.slots!.points.map((b) => [b.id, b.kind, b.args.x, b.args.y])).toEqual([["b2", "point", "0", "0"], ["b3", "point", "1", "0"], ["b4", "point", "0", "1"]]);
  });

  test("a preset sets fields and replaces what a slot starts with", () => {
    const actor = GAME.make("actor", counter(), { args: { name: "hero" }, slots: { body: [{ kind: "box", args: { width: "3" } }] } });
    expect(actor.args.name).toBe("hero");
    expect(actor.slots!.body.map((b) => [b.kind, b.args.width])).toEqual([["box", "3"]]);
    const emptied = GAME.make("actor", counter(), { slots: { body: [] } });
    expect(emptied.slots!.body).toEqual([]);
  });

  test("blocks made by one counter never share an id", () => {
    const next = counter();
    const blocks = [GAME.make("actor", next), GAME.make("polygon", next)];
    const all = blocks.flatMap((b) => [b, ...Object.values(b.slots!).flat()]);
    expect(new Set(ids(all)).size).toBe(all.length);
    expect(build(...blocks)[0].blocks).toHaveLength(2);
  });
});
