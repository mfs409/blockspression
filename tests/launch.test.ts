import { describe, expect, test } from "vitest";
import { BlockSet } from "../src/language/commands";
import { type BlockDefinitions, checkDefinitions } from "../src/language/definitions";
import { insertBlocks, removeScript, setScriptInputs, setScriptName } from "../src/language/edit";
import { parseProject, serializeProject, validateProgram } from "../src/language/format";
import { namesGiven } from "../src/language/names";
import { acceptsInScript, createEmptyProgram, findLaunchIndex, isBlank, scriptKind, withLaunch } from "../src/language/program";
import { LAUNCH, ScriptKind } from "../src/language/types";
import { blk, build, gameDefinitions } from "./helpers/game";

/**
 * The launch script: what a host fixes once for the whole run, which every
 * program of such a host has, which takes only the blocks the rules give it,
 * and which no block runs.
 */

/** The game's definitions with a block that only the launch script takes. */
function withSettings(): BlockDefinitions {
  const d = gameDefinitions();
  return {
    ...d,
    blocks: [...d.blocks, { id: "settings", word: "settings", category: "control", fields: [{ id: "debug", label: "debug", type: { kind: "flag" }, default: false }] }],
    palette: [...d.palette, { id: "settings", label: "settings", variants: ["settings"] }],
    rules: { ...d.rules, launch: { accepts: ["settings"] } },
  };
}

const SET = new BlockSet(withSettings());

/** A settings block. */
const settings = (id: string) => SET.with("settings", id, { debug: true });

describe("the launch script", () => {
  test("the rules for it are checked: what it takes must exist, and it must take something", () => {
    expect(checkDefinitions(withSettings())).toEqual([]);
    const d = withSettings();
    expect(checkDefinitions({ ...d, rules: { ...d.rules, launch: { accepts: ["ghost"] } } })).toContain("the launch script accepts unknown block ghost");
    expect(checkDefinitions({ ...d, rules: { ...d.rules, launch: { accepts: [] } } })).toContain("the rules have a launch script but it accepts no blocks");
  });

  test("it takes the blocks the rules give it, and build and named scripts do not take them", () => {
    expect(SET.acceptsInScript(ScriptKind.Launch, "settings")).toBe(true);
    expect(SET.acceptsInScript(ScriptKind.Launch, "actor")).toBe(false);
    expect(SET.acceptsInScript(ScriptKind.Build, "settings")).toBe(false);
    expect(SET.acceptsInScript(ScriptKind.Named, "settings")).toBe(false);
    expect(acceptsInScript(SET, { id: "x", name: LAUNCH, blocks: [] }, "settings")).toBe(true);
    expect(scriptKind({ id: "x", name: LAUNCH, blocks: [] })).toBe(ScriptKind.Launch);
  });

  test("a new program has one, and a program from before it was there is given one", () => {
    expect(createEmptyProgram(true).map((s) => s.name)).toEqual(["build", "launch"]);
    expect(createEmptyProgram().map((s) => s.name)).toEqual(["build"]);
    const old = build();
    const made = withLaunch(SET, old);
    expect(made.map((s) => s.name)).toEqual(["build", "launch"]);
    expect(new Set(made.map((s) => s.id)).size).toBe(2);
    expect(withLaunch(SET, made)).toBe(made);
    expect(withLaunch(new BlockSet(gameDefinitions()), old)).toBe(old);
    expect(isBlank(createEmptyProgram(true))).toBe(true);
  });

  test("a file without one is read with one, and a file may have blocks in it", () => {
    const text = serializeProject(build(blk("a", "actor")), {});
    const read = parseProject(SET, text);
    expect(read.program.map((s) => s.name)).toEqual(["build", "launch"]);
    const program = createEmptyProgram(true);
    program[1].blocks.push(settings("l1"));
    expect(parseProject(SET, serializeProject(program, {})).program[1].blocks.map((b) => b.id)).toEqual(["l1"]);
  });

  test("a host with no launch script does not allow the name, and no script has inputs for it", () => {
    const program = [...build(), { id: "s2", name: LAUNCH, blocks: [] }];
    expect(() => validateProgram(new BlockSet(gameDefinitions()), program)).toThrow(/not a name a script may have/);
    expect(() => validateProgram(SET, program)).not.toThrow();
    expect(() => validateProgram(SET, [...build(), { id: "s2", name: LAUNCH, inputs: "a", blocks: [] }])).toThrow(/launch has no inputs/);
  });

  test("blocks that only it takes are refused in build, and accepted in it", () => {
    expect(() => validateProgram(SET, [{ id: "s1", name: "build", blocks: [settings("l1")] }, { id: "s2", name: LAUNCH, blocks: [] }])).toThrow(/belongs inside another block/);
    expect(() => validateProgram(SET, [{ id: "s1", name: "build", blocks: [] }, { id: "s2", name: LAUNCH, blocks: [settings("l1")] }])).not.toThrow();
    const program = createEmptyProgram(true);
    const next = insertBlocks(SET, program, { scriptId: program[findLaunchIndex(program)].id, index: 0 }, [settings("l1")]);
    expect(next[1].blocks.map((b) => b.id)).toEqual(["l1"]);
  });

  test("it cannot be removed, renamed or given inputs, no script may take its name, and no `use` can name it", () => {
    const program = createEmptyProgram(true);
    expect(() => removeScript(program, "s2")).toThrow(/cannot be removed/);
    expect(() => setScriptName(program, "s2", "other")).toThrow(/cannot be renamed/);
    expect(() => setScriptInputs(program, "s2", "a")).toThrow(/no inputs/);
    const more = [...program, { id: "s3", name: "helper", blocks: [] }];
    expect(() => setScriptName(more, "s3", LAUNCH)).toThrow(/every program has/);
    expect(namesGiven(SET, more, "script")).toEqual(["helper"]);
  });
});
