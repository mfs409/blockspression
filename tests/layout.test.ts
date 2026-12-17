import { describe, expect, test } from "vitest";
import { PartKind, acceptingPoints, blockOutline, hit, HitKind, layoutProgram } from "../src/ui/layout";
import { dropPlan, dropPlanAmong, formsOf } from "../src/ui/rules";
import type { Block } from "../src/language/types";
import { GAME, blk, build, ids } from "./helpers/game";

/**
 * The layout of blocks that hold others in slots: a strip that labels each slot
 * of a block that has several, one that labels a slot that has a label, the
 * bars around them, the points where blocks may be dropped, and the form a
 * palette entry takes where it lands.
 */

const measure = (t: string) => t.length * 0.1;
const lay = (blocks: Block[]) => layoutProgram(GAME, build(...blocks), { x: 1, y: 2, width: 8, measure });
const [byId] = [(l: ReturnType<typeof lay>, id: string) => l.blocks.find((b) => b.block.id === id)!];

/** An actor with a circle, and a collectable behavior with something to do when it is collected. */
const hero = () => {
  const actor = blk("a", "actor", {}, [blk("k", "circle")]);
  actor.slots!.behaviors = [blk("c", "collectable", {}, [blk("n", "set")])];
  return actor;
};

describe("the slots of a block", () => {
  test("a block with several slots has a strip for each, labeled, under its header, and the blocks inside are indented", () => {
    const l = lay([hero()]);
    const actor = byId(l, "a");
    expect(actor.slots.map((s) => s.slotId)).toEqual(["body", "behaviors"]);
    for (const slot of actor.slots) expect(slot.header).toBeDefined();
    expect(actor.slots.map((s) => s.parts.find((p) => p.kind === PartKind.Label)?.text)).toEqual(["body", "behaviors"]);
    expect(actor.slots[0].header!.y).toBeCloseTo(actor.rows.at(-1)!.y + actor.rows.at(-1)!.h);
    expect(byId(l, "k").bounds.x).toBeGreaterThan(actor.bounds.x);
    expect(byId(l, "k").bounds.y).toBeGreaterThan(actor.slots[0].header!.y);
    expect(actor.slots[1].header!.y).toBeGreaterThan(byId(l, "k").bounds.y);
    expect(actor.footer!.y).toBeGreaterThan(byId(l, "c").bounds.y);
  });

  test("a slot with a label of its own has a strip even when it is the only one, and a slot with none has no strip", () => {
    const collectable = byId(lay([blk("c", "collectable")]), "c");
    expect(collectable.slots).toHaveLength(1);
    expect(collectable.slots[0].header).toBeDefined();
    expect(collectable.slots[0].parts.find((p) => p.kind === PartKind.Label)!.text).toBe("when collected");
    const repeat = byId(lay([blk("r", "repeatDo")]), "r");
    expect(repeat.slots).toHaveLength(1);
    expect(repeat.slots[0].header).toBeUndefined();
  });

  test("an empty slot shows a gap to drop into, as wide as the block, and a block with nothing in it has no slots", () => {
    const repeat = byId(lay([blk("r", "repeatDo")]), "r");
    expect(repeat.slots[0].empty!.h).toBeGreaterThan(0);
    expect(repeat.slots[0].empty!.x + repeat.slots[0].empty!.w).toBeCloseTo(repeat.bounds.x + repeat.bounds.w);
    expect(byId(lay([blk("k", "circle")]), "k").slots).toEqual([]);
  });

  test("a folded block is only its button: its slots are not laid out", () => {
    const actor = hero();
    actor.collapsed = true;
    const l = lay([actor]);
    expect(l.blocks.map((b) => b.block.id)).toEqual(["a"]);
    expect(l.blocks[0].slots).toEqual([]);
  });

  test("the block is colored by the token of its category", () => {
    const l = lay([hero()]);
    expect(byId(l, "a").token).toBe("cat-actors");
    expect(byId(l, "k").token).toBe("cat-parts");
    expect(byId(l, "n").token).toBe("cat-control");
  });

  test("a numbered slot numbers its blocks, until a block that holds others could make some of them", () => {
    const numbers = (points: Block[]) => {
      const polygon = blk("pg", "polygon");
      polygon.slots!.points = points;
      return lay([polygon]).blocks.filter((b) => b.block.kind === "point" && b.parts.some((p) => p.kind === PartKind.Number)).map((b) => b.parts.find((p) => p.kind === PartKind.Number)!.text);
    };
    expect(numbers([blk("a", "point"), blk("b", "point")])).toEqual(["p1", "p2"]);
    expect(numbers([blk("a", "point"), blk("r", "repeatPoints")])).toEqual([]);
  });
});

describe("the outline of a block with several slots", () => {
  test("it is one polygon that goes around the header and each strip, and leaves the gaps out", () => {
    const actor = byId(lay([hero()]), "a");
    const sharp = blockOutline(actor, 0)!;
    // the header, then each slot's strip and gap, then the bar underneath: two corners for every step in the right edge
    expect(sharp).toHaveLength(2 * (1 + 2 * 2 + 1) + 2);
    const xs = sharp.map((p) => p.x);
    const right = actor.bounds.x + actor.bounds.w;
    expect(Math.max(...xs)).toBeCloseTo(right);
    // the gaps are cut in to the spine's edge
    expect(xs.some((x) => Math.abs(x - (actor.slots[0].spine.x + actor.slots[0].spine.w)) < 1e-9)).toBe(true);
  });

  test("a block with one slot is the same C as ever: eight corners", () => {
    expect(blockOutline(byId(lay([blk("r", "repeatDo", {}, [blk("a", "actor")])]), "r"), 0)).toHaveLength(8);
    expect(blockOutline(byId(lay([blk("k", "circle")]), "k"))).toBeUndefined();
  });
});

describe("what is under a pointer", () => {
  test("the frame of a block, its strips and its bars, answer as the block, and a button on a strip answers as that button", () => {
    const l = lay([hero()]);
    const actor = byId(l, "a");
    const middle = (r: { x: number; y: number; w: number; h: number }) => [r.x + r.w - 0.02, r.y + r.h / 2] as const;
    expect(hit(l, ...middle(actor.slots[1].header!))).toEqual({ kind: HitKind.Block, blockId: "a" });
    expect(hit(l, ...middle(actor.footer!))).toEqual({ kind: HitKind.Block, blockId: "a" });
  });
});

describe("where blocks may be dropped", () => {
  test("every slot has a drop point before each block and after the last, naming the block and the slot", () => {
    const l = lay([hero()]);
    const inBody = l.dropPoints.filter((p) => "parentId" in p && p.parentId === "a" && p.slotId === "body");
    expect(inBody.map((p) => p.index)).toEqual([0, 1]);
    expect(l.dropPoints.filter((p) => "parentId" in p && p.parentId === "a" && p.slotId === "behaviors")).toHaveLength(2);
    expect(l.dropPoints.filter((p) => "scriptId" in p).map((p) => p.index)).toEqual([0, 1]);
  });

  test("only the points whose slot takes the blocks, and what is in them, are offered", () => {
    const program = build(hero());
    const l = layoutProgram(GAME, program, { x: 1, y: 2, width: 8, measure });
    const slots = (blocks: Block[]) => new Set(acceptingPoints(GAME, l, program, blocks).map((p) => ("parentId" in p ? `${p.parentId}/${p.slotId}` : p.scriptId)));
    expect(slots([blk("x", "circle")])).toEqual(new Set(["a/body"]));
    expect(slots([blk("x", "chase")])).toEqual(new Set(["a/behaviors"]));
    expect(slots([blk("x", "set")])).toEqual(new Set(["s1", "c/collected"]));
    expect(slots([blk("x", "polygon")])).toEqual(new Set(["a/body"]));
  });
});

describe("the form a palette entry takes where it lands", () => {
  const program = build(blk("pg", "polygon", {}, [blk("p1", "point")]), blk("r", "repeatDo"));
  const l = layoutProgram(GAME, program, { x: 1, y: 2, width: 8, measure });
  const point = (parent: string, slot: string) => l.dropPoints.find((p) => "parentId" in p && p.parentId === parent && p.slotId === slot && p.index === 0)!;
  const forms = GAME.entry("repeat")!.variants.map((kind) => [blk("n", kind)]);

  test("a repeat is the points form among points and the statements form among statements, and names which when there is a choice", () => {
    const among = point("pg", "points");
    const inPoints = dropPlanAmong(GAME, l, program, forms, { x: among.x, y: among.y }, true, undefined, 0.1);
    expect(inPoints.snap).toMatchObject({ parentId: "pg", slotId: "points" });
    expect(inPoints.blocks![0].kind).toBe("repeatPoints");
    const statements = point("r", "do");
    const inStatements = dropPlanAmong(GAME, l, program, forms, { x: statements.x, y: statements.y }, true, undefined, 0.1);
    expect(inStatements.snap).toMatchObject({ parentId: "r", slotId: "do" });
    expect(inStatements.blocks![0].kind).toBe("repeatDo");
  });

  test("one form is not named, nothing lands outside the workspace, and open space starts a script only for blocks a script takes", () => {
    const among = point("pg", "points");
    expect("blocks" in dropPlan(GAME, l, program, [blk("n", "point")], { x: among.x, y: among.y }, true, undefined, 0.1)).toBe(false);
    expect(dropPlan(GAME, l, program, [blk("n", "point")], { x: among.x, y: among.y }, false, undefined, 0.1)).toEqual({});
    expect(dropPlan(GAME, l, program, [blk("n", "actor")], { x: 90, y: 90 }, true, undefined, 0.1)).toEqual({ newScript: true });
    expect(dropPlan(GAME, l, program, [blk("n", "point")], { x: 90, y: 90 }, true, undefined, 0.1)).toEqual({});
  });

  test("blocks taken out may be put back as any form of their entry that has the same slots, if what is inside fits", () => {
    const [own, ...others] = formsOf(GAME, [blk("r", "repeatDo")]);
    expect(own[0].kind).toBe("repeatDo");
    expect(others.map((f) => f[0].kind)).toEqual(["repeatPoints"]);
    expect(formsOf(GAME, [blk("r", "repeatDo"), blk("q", "repeatDo")])).toHaveLength(1);
    expect(formsOf(GAME, [blk("k", "circle")])).toHaveLength(1);
    const full = blk("r", "repeatDo", {}, [blk("a", "actor")]);
    const asPoints = formsOf(GAME, [full])[1];
    expect(acceptingPoints(GAME, l, program, asPoints).some((p) => "parentId" in p && p.parentId === "pg")).toBe(false);
    const asEmpty = formsOf(GAME, [blk("r", "repeatDo")])[1];
    expect(acceptingPoints(GAME, l, program, asEmpty).some((p) => "parentId" in p && p.parentId === "pg")).toBe(true);
  });
});

describe("a program of blocks laid out has all of its blocks once", () => {
  test("every block is laid out, outer ones before the ones inside them", () => {
    const l = lay([hero(), blk("s", "set")]);
    expect(ids(l.blocks.map((b) => b.block))).toEqual(["a", "k", "c", "n", "s"]);
  });
});
