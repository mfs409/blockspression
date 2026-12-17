import { describe, expect, test } from "vitest";
import { BlockFlag, carryViewState, createBlock, dropBlocks, insertBlocks, moveIntoNewHolder, setArg, setFlag, takeBlock, takeOutOfHolder, unfoldTo } from "../src/language/edit";
import { blocksToWrap, blocksWithin, canHold, canHoldInScript, canStartNamedScript, canStartScript, childBlocks, findBlock } from "../src/language/program";
import { namesGiven } from "../src/language/names";
import { GAME, blk, build, ids } from "./helpers/game";

/**
 * The operations on a program whose blocks hold other blocks in slots: finding
 * a block and the slot it is in, what fits where, and putting blocks in,
 * taking them out, and wrapping them.
 */

/** An actor with a circle for a body, and a collectable behavior that sets a variable when it is collected. */
const hero = () => {
  const actor = blk("a", "actor", { name: "hero" }, [blk("k", "circle")]);
  actor.slots!.behaviors = [blk("c", "collectable", {}, [blk("n", "set", { name: "n", value: "1" })])];
  return actor;
};

describe("finding blocks", () => {
  test("a block is found with the slot of its parent that it is in, and a block at the top of a script has none", () => {
    const program = build(hero());
    expect(findBlock(program, "k")).toMatchObject({ slotId: "body", parent: { id: "a" }, index: 0 });
    expect(findBlock(program, "n")).toMatchObject({ slotId: "collected", parent: { id: "c" } });
    expect(findBlock(program, "a")).toMatchObject({ slotId: null, parent: null });
    expect(findBlock(program, "nope")).toBeUndefined();
  });

  test("the blocks inside a block are those of all its slots, in the order of its slots", () => {
    expect(ids(childBlocks(hero()))).toEqual(["k", "c"]);
    expect(ids(blocksWithin([hero()]))).toEqual(["a", "k", "c", "n"]);
  });
});

describe("what fits where", () => {
  test("a block fits a slot that takes its kind and whose contents fit as well", () => {
    expect(canHold(GAME, [blk("k", "circle")], "actor", "body")).toBe(true);
    expect(canHold(GAME, [blk("k", "chase")], "actor", "body")).toBe(false);
    const wrong = blk("c", "collectable");
    wrong.slots!.collected = [blk("k", "circle")];
    expect(canHold(GAME, [wrong], "actor", "behaviors")).toBe(false);
  });

  test("a script takes the kinds the rules give it, and a global script the kinds they give global scripts", () => {
    expect(canHoldInScript(GAME, [hero()], { id: "s1", name: "build", blocks: [] })).toBe(true);
    expect(canHoldInScript(GAME, [blk("k", "circle")], { id: "s1", name: "build", blocks: [] })).toBe(false);
    expect(canHoldInScript(GAME, [blk("s", "set")], { id: "s2", blocks: [] })).toBe(true);
    expect(canHoldInScript(GAME, [hero()], { id: "s2", blocks: [] })).toBe(false);
  });

  test("blocks can start a script only if one takes them all, and a global one only if the rules give global scripts those", () => {
    expect(canStartNamedScript(GAME, [hero(), blk("s", "set")])).toBe(true);
    expect(canStartNamedScript(GAME, [blk("k", "circle")])).toBe(false);
    expect(canStartNamedScript(GAME, [])).toBe(false);
    expect(canStartScript(GAME, [blk("s", "set"), blk("t", "set")])).toBe(true);
    expect(canStartScript(GAME, [hero()])).toBe(false);
  });
});

describe("putting blocks in", () => {
  test("blocks go into a slot at a place, after what was before it, and the program given is not changed", () => {
    const program = build(hero());
    const next = insertBlocks(GAME, program, { parentId: "a", slotId: "behaviors", index: 1 }, [blk("ch", "chase")]);
    expect(ids(findBlock(next, "a")!.block.slots!.behaviors)).toEqual(["c", "ch"]);
    expect(ids(program[0].blocks[0].slots!.behaviors)).toEqual(["c"]);
    expect(() => insertBlocks(GAME, program, { parentId: "a", slotId: "nope", index: 0 }, [blk("x", "chase")])).toThrow(/no such block and slot/);
    expect(() => insertBlocks(GAME, program, { parentId: "zz", slotId: "body", index: 0 }, [blk("x", "chase")])).toThrow();
  });

  test("blocks put at the end go to the end of build, and a new script is global when a global script takes the blocks", () => {
    const program = build(blk("s", "set"));
    expect(ids(insertBlocks(GAME, program, { end: true }, [hero()])[0].blocks)).toEqual(["s", "a"]);
    const global = insertBlocks(GAME, program, { newScript: true }, [blk("t", "set")]);
    expect(global[1].name).toBeUndefined();
    const named = insertBlocks(GAME, program, { newScript: true }, [hero()]);
    expect(named[1].name).toBe("script1");
  });

  test("a made block starts with what its slots start with, and ids no block has", () => {
    const made = createBlock(GAME, build(hero()), "actor");
    expect(made.slots!.body.map((b) => b.kind)).toEqual(["circle"]);
    expect(made.id).toBe("b1");
  });
});

describe("taking blocks out and wrapping them", () => {
  test("a block is taken out with what is inside it, and the rest stays where it was", () => {
    const { program, blocks } = takeBlock(build(hero(), blk("s", "set")), "a");
    expect(ids(blocks)).toEqual(["a"]);
    expect(ids(program[0].blocks)).toEqual(["s"]);
    expect(takeBlock(build(hero()), "nope").blocks).toEqual([]);
  });

  test("a holder is opened to the contents of all its slots, in order, which take its place", () => {
    const out = takeOutOfHolder(build(hero()), "a");
    expect(ids(out[0].blocks)).toEqual(["k", "c"]);
  });

  test("a holder dropped above blocks wraps those that one of its slots takes, from where it was dropped to the end, and the first slot that takes them all", () => {
    const polygon = blk("pg", "polygon", {}, [blk("p1", "point"), blk("p2", "point")]);
    const at = { parentId: "pg", slotId: "points", index: 0 };
    expect(ids(blocksToWrap(GAME, build(polygon), at, [blk("r", "repeatPoints")]))).toEqual(["p1", "p2"]);
    expect(ids(blocksToWrap(GAME, build(polygon), { ...at, index: 1 }, [blk("r", "repeatPoints")]))).toEqual(["p2"]);
    // an actor holds circles, boxes and polygons, not points, so it wraps nothing here
    expect(blocksToWrap(GAME, build(polygon), at, [blk("a", "actor")])).toEqual([]);
    const wrapped = dropBlocks(GAME, build(polygon), { ...at, index: 1 }, [blk("r", "repeatPoints")]);
    expect(ids(findBlock(wrapped, "pg")!.block.slots!.points)).toEqual(["p1", "r"]);
    expect(ids(findBlock(wrapped, "r")!.block.slots!.do)).toEqual(["p2"]);
  });

  test("a holder dropped among statements wraps the statements after it", () => {
    const wrapped = dropBlocks(GAME, build(blk("r", "repeatDo", {}, [blk("a1", "actor"), blk("a2", "actor")])), { parentId: "r", slotId: "do", index: 0 }, [blk("w", "repeatDo")]);
    expect(ids(findBlock(wrapped, "w")!.block.slots!.do)).toEqual(["a1", "a2"]);
    expect(ids(findBlock(wrapped, "r")!.block.slots!.do)).toEqual(["w"]);
  });

  test("a holder that already holds something, and several blocks at once, wrap nothing", () => {
    const program = build(blk("r", "repeatDo", {}, [blk("a1", "actor")]));
    const at = { parentId: "r", slotId: "do", index: 0 };
    expect(blocksToWrap(GAME, program, at, [blk("w", "repeatDo", {}, [blk("a3", "actor")])])).toEqual([]);
    expect(blocksToWrap(GAME, program, at, [blk("w", "repeatDo"), blk("v", "repeatDo")])).toEqual([]);
    expect(blocksToWrap(GAME, program, { newScript: true }, [blk("w", "repeatDo")])).toEqual([]);
  });

  test("blocks are moved into a new holder's slot, in the place of the first, and the others are taken from where they were", () => {
    const program = build(blk("a1", "actor"), blk("s", "set"), blk("a2", "actor"));
    const out = moveIntoNewHolder(program, ["a1", "a2"], blk("r", "repeatDo"), "do");
    expect(ids(out[0].blocks)).toEqual(["r", "s"]);
    expect(ids(findBlock(out, "r")!.block.slots!.do)).toEqual(["a1", "a2"]);
    expect(() => moveIntoNewHolder(program, ["a1"], blk("r", "repeatDo"), "nope")).toThrow(/no slot/);
    expect(() => moveIntoNewHolder(program, ["zz"], blk("r", "repeatDo"), "do")).toThrow(/no block/);
  });
});

describe("changing a block", () => {
  test("a field, and a flag, are set on a copy; a flag turned off is not there at all", () => {
    const program = build(hero());
    expect(findBlock(setArg(program, "a", "x", "9"), "a")!.block.args.x).toBe("9");
    expect(program[0].blocks[0].args.x).toBe("0");
    const hidden = setFlag(program, "a", BlockFlag.Hidden, true);
    expect(findBlock(hidden, "a")!.block.hidden).toBe(true);
    expect("hidden" in findBlock(setFlag(hidden, "a", BlockFlag.Hidden, false), "a")!.block).toBe(false);
  });

  test("whatever hides a block is opened: the blocks around it that are folded, through any slot", () => {
    const program = build(hero());
    program[0].blocks[0].collapsed = true;
    program[0].blocks[0].slots!.behaviors[0].collapsed = true;
    const opened = unfoldTo(program, "n");
    expect(findBlock(opened, "a")!.block.collapsed).toBeUndefined();
    expect(findBlock(opened, "c")!.block.collapsed).toBeUndefined();
  });

  test("what the editor keeps only for display is carried from one program to another, through slots", () => {
    const current = build(hero());
    current[0].blocks[0].slots!.behaviors[0].collapsed = true;
    const restored = carryViewState(build(hero()), current);
    expect(findBlock(restored, "c")!.block.collapsed).toBe(true);
  });
});

describe("the names a program gives", () => {
  test("the names given in a namespace are those of the fields of that kind, each once, in order", () => {
    const program = build(blk("a1", "actor", { name: "hero" }), blk("a2", "actor", { name: "coin" }), blk("a3", "actor", { name: "hero" }), blk("a4", "actor", { name: "" }));
    expect(namesGiven(GAME, program, "actor")).toEqual(["hero", "coin"]);
    expect(namesGiven(GAME, program, "variable")).toEqual([]);
    expect(namesGiven(GAME, build(blk("s", "set", { name: "x" })), "variable")).toEqual(["x"]);
  });

  test("a block inside a slot that provides a name is offered it first, and a block outside is not", () => {
    const program = build(hero(), blk("a2", "actor", { name: "coin" }));
    expect(namesGiven(GAME, program, "actor", "n")).toEqual(["collector", "hero", "coin"]);
    expect(namesGiven(GAME, program, "actor", "a2")).toEqual(["hero", "coin"]);
    expect(namesGiven(GAME, program, "variable", "n")).toEqual(["n"]);
  });

  test("the names of scripts are the program's own, and build is not among them", () => {
    const program = [...build(), { id: "s2", name: "enemy", blocks: [] }, { id: "s3", blocks: [] }];
    expect(namesGiven(GAME, program, "script")).toEqual(["enemy"]);
  });
});
