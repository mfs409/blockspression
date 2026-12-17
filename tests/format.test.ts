import { describe, expect, test } from "vitest";
import { parseProject, serializeProject, validateProgram } from "../src/language/format";
import { GAME, blk, build } from "./helpers/game";

/**
 * Saving a program, and checking one that was read from a file: blocks in
 * slots, what each slot takes, and the older layout that has to be made into
 * slots by whoever knows what its blocks were.
 */

/** A program with an actor that has a circle for a body and a collectable behavior with something to do when collected. */
const actorProgram = () => {
  const actor = blk("a", "actor", { name: "hero", x: "2" }, [blk("k", "circle", { radius: "2" })]);
  actor.slots!.behaviors = [blk("c", "collectable", {}, [blk("n", "set", { name: "n", value: "1" })])];
  return build(actor);
};

describe("a project as a file", () => {
  test("it is written with the version of the layout, and read back as the same program", () => {
    const program = actorProgram();
    const text = serializeProject(program);
    expect(JSON.parse(text).blocks).toBe(2);
    expect(parseProject(GAME, text).program).toEqual(program);
  });

  test("the files a project carries are written only when there are some", () => {
    expect("files" in JSON.parse(serializeProject(actorProgram()))).toBe(false);
    expect(parseProject(GAME, serializeProject(actorProgram(), { "a.png": "AA==" })).files).toEqual({ "a.png": "AA==" });
  });

  test("a file of the first version needs a way to be made into slots, and is made into the program it gives", () => {
    const older = JSON.stringify({ blocks: 1, program: [{ id: "s1", name: "build", blocks: [{ id: "x", kind: "something" }] }] });
    expect(() => parseProject(GAME, older)).toThrow(/newer version/);
    const upgraded = parseProject(GAME, older, undefined, () => actorProgram());
    expect(upgraded.program[0].blocks[0].id).toBe("a");
    // what the upgrade gives is checked like any program
    expect(() => parseProject(GAME, older, undefined, () => [{ id: "s1", name: "build", blocks: [blk("k", "circle")] }])).toThrow(/belongs inside another block/);
  });

  test("a file that is not JSON, or from a version this does not know, is refused", () => {
    expect(() => parseProject(GAME, "{")).toThrow(/not a valid block program file/);
    expect(() => parseProject(GAME, JSON.stringify({ blocks: 9, program: [] }))).toThrow(/newer version/);
  });

  test("a slot that a file leaves out is an empty one, so that every block has all of its slots", () => {
    const program = actorProgram();
    delete program[0].blocks[0].slots!.behaviors;
    const read = parseProject(GAME, JSON.stringify({ blocks: 2, program }));
    expect(read.program[0].blocks[0].slots).toEqual({ body: expect.any(Array), behaviors: [] });
    expect(Object.keys(read.program[0].blocks[0].slots!)).toEqual(["body", "behaviors"]);
  });
});

describe("checking a program", () => {
  const check = (program: unknown) => () => validateProgram(GAME, program);

  test("a good program has nothing wrong with it", () => {
    expect(check(actorProgram())).not.toThrow();
  });

  test("a block is checked against the slot it is in: kind, fields and what is deeper", () => {
    const program = actorProgram();
    program[0].blocks[0].slots!.body = [blk("k", "chase")];
    expect(check(program)).toThrow(/chase block cannot go in the body of a actor block/);
    const unknown = actorProgram();
    unknown[0].blocks[0].slots!.body[0].kind = "nope";
    expect(check(unknown)).toThrow(/unknown kind "nope"/);
    const field = actorProgram();
    field[0].blocks[0].slots!.body[0].args.size = "3";
    expect(check(field)).toThrow(/has no field "size"/);
    const wrongKind = actorProgram();
    (wrongKind[0].blocks[0].args as Record<string, unknown>).visible = "yes"; // cast: a file may hold anything
    expect(check(wrongKind)).toThrow(/"visible" must be true or false/);
    const choice = actorProgram();
    choice[0].blocks[0].slots!.body[0].args.color = "lava";
    expect(check(choice)).toThrow(/"color" must be one of red, blue/);
  });

  test("slots must be an object of lists, and a block cannot have a slot its kind lacks", () => {
    const program = actorProgram();
    (program[0].blocks[0] as unknown as { slots: unknown }).slots = []; // cast: a file may hold anything
    expect(check(program)).toThrow(/slots must be an object/);
    const extra = actorProgram();
    extra[0].blocks[0].slots!.nope = [];
    expect(check(extra)).toThrow(/has no slot "nope"/);
    const notList = actorProgram();
    (notList[0].blocks[0].slots as Record<string, unknown>).body = "x"; // cast: a file may hold anything
    expect(check(notList)).toThrow(/body of a actor block must be a list/);
    const noSlots = actorProgram();
    noSlots[0].blocks[0].slots!.body[0].slots = { inside: [] };
    expect(check(noSlots)).toThrow(/circle block has no slot "inside"/);
  });

  test("an id may be used once, in any slot, and a program has at most so many blocks, nested so deep", () => {
    const twice = actorProgram();
    twice[0].blocks[0].slots!.behaviors[0].id = "k";
    expect(check(twice)).toThrow(/the id is used twice/);
    let deep = blk("d0", "repeatDo");
    for (let i = 1; i < 14; i++) deep = blk(`d${i}`, "repeatDo", {}, [deep]);
    expect(check(build(deep))).toThrow(/nested too deeply/);
  });

  test("the eye and the power switch are flags only on a block that the set says may have them", () => {
    const hidden = actorProgram();
    hidden[0].blocks[0].hidden = true;
    expect(check(hidden)).not.toThrow(); // an actor may be hidden
    const circle = actorProgram();
    circle[0].blocks[0].slots!.body[0].hidden = true;
    expect(check(circle)).toThrow(/cannot be hidden/);
    const disabled = actorProgram();
    disabled[0].blocks[0].disabled = true;
    expect(check(disabled)).toThrow(/cannot be disabled/);
  });

  test("a script takes only what the rules give it: global scripts one kind, and no block that belongs inside another", () => {
    expect(check([{ id: "s1", name: "build", blocks: [] }, { id: "s2", blocks: [blk("s", "set")] }])).not.toThrow();
    expect(check([{ id: "s1", name: "build", blocks: [] }, { id: "s2", blocks: [blk("a", "actor")] }])).toThrow(/cannot be in a global script/);
    expect(check([{ id: "s1", name: "build", blocks: [blk("k", "circle")] }])).toThrow(/belongs inside another block/);
  });

  test("a program is scripts with ids, one called build, and names that are unique and made like variable names", () => {
    expect(check("x")).toThrow(/list of scripts/);
    expect(check([])).toThrow(/needs a script called "build"/);
    expect(check([{ id: "s1", name: "build", blocks: [] }, { id: "s1", name: "f", blocks: [] }])).toThrow(/used by another script/);
    expect(check([{ id: "s1", name: "build", blocks: [] }, { id: "s2", name: "f", blocks: [] }, { id: "s3", name: "f", blocks: [] }])).toThrow(/name is used by another script/);
    expect(check([{ id: "s1", name: "build", blocks: [] }, { id: "s2", name: "1f", blocks: [] }])).toThrow(/name uses letters/);
    expect(check([{ id: "s1", name: "build", inputs: "w", blocks: [] }])).toThrow(/build has no inputs/);
  });
});
