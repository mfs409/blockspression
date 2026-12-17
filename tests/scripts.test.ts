import { describe, expect, test } from "vitest";
import { addScript, insertBlocks, moveScriptTo, removeScript, setScriptFold, setScriptInputs, setScriptName, takeBlock } from "../src/language/edit";
import { freshScriptName } from "../src/language/program";
import type { Program } from "../src/language/types";
import { GAME, blk, ids } from "./helpers/game";

/**
 * The operations on the scripts of a program: adding, removing, renaming,
 * giving inputs to, folding and moving them, and how the blocks taken out of
 * one script start another. Every operation returns a fresh program, even when
 * it changes nothing.
 */

/** Three scripts: build (a1, a2), a script `b` (b1) and a script `c` with an input (c1, c2). */
const three = (): Program => [
  { id: "s1", name: "build", blocks: [blk("a1", "set"), blk("a2", "set")] },
  { id: "s2", name: "b", blocks: [blk("b1", "set")] },
  { id: "s3", name: "c", inputs: "w", blocks: [blk("c1", "set"), blk("c2", "set")] },
];

/** The ids of the blocks of each script, in order. */
const columns = (p: Program) => p.map((s) => ids(s.blocks));

describe("adding and removing scripts", () => {
  test("a new script is empty, goes at the end with the next free id, and has inputs only if it is given some", () => {
    const p = three();
    const next = addScript(p, "d", " w , h ");
    expect(next[3]).toEqual({ id: "s4", name: "d", inputs: "w , h", blocks: [] });
    expect("inputs" in addScript(p, "e")[3]).toBe(false);
    expect(columns(p)).toEqual([["a1", "a2"], ["b1"], ["c1", "c2"]]); // the program given is not changed
  });

  test("a name that is not a name, a word that means something, or a name that is used is refused, and so are inputs that are not names", () => {
    const p = three();
    expect(() => addScript(p, "2x")).toThrow(/is not a name/);
    expect(() => addScript(p, "")).toThrow(/is not a name/);
    expect(() => addScript(p, "pi")).toThrow(/built in/);
    expect(() => addScript(p, "build")).toThrow(/name of a script that every program has/);
    expect(() => addScript(p, "b")).toThrow(/already a script called "b"/);
    expect(() => addScript(p, "ok", "w, w")).toThrow(/used twice/);
    expect(() => addScript(p, "ok", "w, 2h")).toThrow(/is not a name/);
  });

  test("a script is removed with its blocks, but build never is, and a script that is not there is an error", () => {
    expect(columns(removeScript(three(), "s2"))).toEqual([["a1", "a2"], ["c1", "c2"]]);
    expect(() => removeScript(three(), "s1")).toThrow(/cannot be removed/);
    expect(() => removeScript(three(), "s9")).toThrow(/no such script/);
  });

  test("a new script's name is the first of script1, script2, ... that no script has", () => {
    expect(freshScriptName(three())).toBe("script1");
    expect(freshScriptName(addScript(addScript(three(), "script1"), "script3"))).toBe("script2");
  });
});

describe("renaming a script and changing its inputs", () => {
  test("a script is renamed, to its own name too, but not onto the name of another, to a bad name, or if it is build or a global script", () => {
    expect(setScriptName(three(), "s2", "z")[1].name).toBe("z");
    expect(setScriptName(three(), "s2", "b")[1].name).toBe("b");
    expect(() => setScriptName(three(), "s2", "c")).toThrow(/already a script called "c"/);
    expect(() => setScriptName(three(), "s2", "build")).toThrow(/name of a script that every program has/);
    expect(() => setScriptName(three(), "s2", "1b")).toThrow(/is not a name/);
    expect(() => setScriptName(three(), "s1", "main")).toThrow(/cannot be renamed/);
    expect(() => setScriptName([{ id: "g1", blocks: [blk("g", "set")] }, ...three()], "g1", "x")).toThrow(/global script has no name/);
    expect(() => setScriptName(three(), "s8", "x")).toThrow(/no such script/);
  });

  test("the inputs of a script are changed or cleared, but build and a global script have none", () => {
    expect(setScriptInputs(three(), "s2", "x, y")[1].inputs).toBe("x, y");
    expect("inputs" in setScriptInputs(three(), "s3", "")[2]).toBe(false);
    expect(() => setScriptInputs(three(), "s2", "x, x")).toThrow(/used twice/);
    expect(() => setScriptInputs(three(), "s1", "x")).toThrow(/no inputs/);
    expect(() => setScriptInputs([{ id: "g1", blocks: [blk("g", "set")] }, ...three()], "g1", "x")).toThrow(/global script has no inputs/);
    expect(() => setScriptInputs(three(), "s10", "x")).toThrow(/no such script/);
  });
});

describe("folding and moving scripts", () => {
  test("a script is folded and opened again, leaving everything else as it was, and no fold is left behind when it is opened", () => {
    const p = three();
    const folded = setScriptFold(p, "s3", true);
    expect(folded[2]).toMatchObject({ collapsed: true });
    expect(folded[0]).toEqual(p[0]);
    const open = setScriptFold(folded, "s3", false);
    expect(open).toEqual(p);
    expect("collapsed" in open[2]).toBe(false);
  });

  test("a script that is not there changes nothing, but still gives a new program", () => {
    const p = three();
    const same = setScriptFold(p, "s9", true);
    expect(same).toEqual(p);
    expect(same).not.toBe(p);
    expect(moveScriptTo(p, "s9", 0)).toEqual(p);
  });

  test("a script goes before the script at that place among the scripts as they are now: 0 is first, and the number of scripts is last", () => {
    expect(moveScriptTo(three(), "s3", 0).map((s) => s.id)).toEqual(["s3", "s1", "s2"]);
    expect(moveScriptTo(three(), "s1", 3).map((s) => s.id)).toEqual(["s2", "s3", "s1"]);
    expect(moveScriptTo(three(), "s1", 2).map((s) => s.id)).toEqual(["s2", "s1", "s3"]);
  });

  test("a place just before or just after the script itself leaves it where it is", () => {
    for (const index of [1, 2]) expect(moveScriptTo(three(), "s2", index).map((s) => s.id)).toEqual(["s1", "s2", "s3"]);
  });
});

describe("taking blocks out of scripts and starting scripts with them", () => {
  test("taking the first block of a script leaves the script where it is, and the last block of a named script leaves it empty", () => {
    const first = takeBlock(three(), "a1");
    expect(columns(first.program)).toEqual([["a2"], ["b1"], ["c1", "c2"]]);
    expect(columns(takeBlock(three(), "b1").program)).toEqual([["a1", "a2"], [], ["c1", "c2"]]);
  });

  test("taking the last block of a global script removes the script", () => {
    const p: Program = [{ id: "g1", blocks: [blk("g", "set")] }, ...three()];
    expect(takeBlock(p, "g").program.map((s) => s.id)).toEqual(["s1", "s2", "s3"]);
  });

  test("blocks that a global script takes start a global script at the end, and any other blocks start a named one with a name nobody has", () => {
    const sets = [blk("x", "set"), blk("y", "set")];
    const global = insertBlocks(GAME, three(), { newScript: true }, sets);
    expect(global[3]).toEqual({ id: "s4", blocks: sets });
    const named = insertBlocks(GAME, three(), { newScript: true }, [blk("p", "actor")]);
    expect(named[3]).toMatchObject({ id: "s4", name: "script1" });
  });

  test("blocks put at the end of the program go to the end of build wherever build is, and a program with no build gets one", () => {
    const p = [...three()].reverse();
    const next = insertBlocks(GAME, p, { end: true }, [blk("z", "set")]);
    expect(columns(next)).toEqual([["c1", "c2"], ["b1"], ["a1", "a2", "z"]]);
    const none: Program = [{ id: "s1", name: "f", blocks: [] }];
    expect(insertBlocks(GAME, none, { end: true }, [blk("z", "set")]).at(-1)).toMatchObject({ id: "s2", name: "build", blocks: [{ id: "z" }] });
  });

  test("blocks put into a script go before the block at that place, and a script that is not there is an error", () => {
    const next = insertBlocks(GAME, three(), { scriptId: "s1", index: 1 }, [blk("z", "set")]);
    expect(ids(next[0].blocks)).toEqual(["a1", "z", "a2"]);
    expect(() => insertBlocks(GAME, three(), { scriptId: "s8", index: 0 }, [blk("z", "set")])).toThrow(/no such script/);
  });
});
