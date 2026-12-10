import { describe, expect, test } from "vitest";
import { type BlockDefinitions, BlockRole, checkDefinitions } from "../src/language/definitions";
import { type Diagnostic, Severity, hasErrors } from "../src/language/diagnostics";
import { FromRunnerType, RunMode, RunOutcome, ToRunnerType, type ToRunner, type FromRunner } from "../src/runner/protocol";

/**
 * The block definitions a host hands over, the check that they hang together,
 * and the messages between the editor and a runner.
 */

/** A small, complete set: a game with a hero, a repeat and scripts. */
function gameDefinitions(): BlockDefinitions {
  return {
    categories: [
      { id: "code", label: "Code", token: "cat-code" },
      { id: "actors", label: "Actors", token: "cat-actors" },
    ],
    blocks: [
      { id: "set", word: "set", hint: "Gives a variable a value", category: "code", role: BlockRole.Set, defines: ["name"], fields: [{ id: "name", label: "name", type: { kind: "var" }, default: "x" }, { id: "value", label: "to", type: { kind: "expr" }, default: "0" }] },
      { id: "repeat", word: "repeat", hint: "Does the blocks inside again", category: "code", role: BlockRole.Repeat, holds: ["set", "repeat", "use", "hero", "platform"], fields: [{ id: "times", label: "times", type: { kind: "expr" }, default: "3" }] },
      { id: "use", word: "use", hint: "Runs a script", category: "code", role: BlockRole.Use, runs: { script: "script", values: "values" }, fields: [{ id: "script", label: "script", type: { kind: "text" }, default: "" }, { id: "values", label: "with", type: { kind: "text" }, default: "" }] },
      { id: "hero", word: "hero", hint: "The player", category: "actors", fields: [{ id: "image", label: "image", type: { kind: "asset", assetKind: "image" }, default: "" }, { id: "flying", label: "flying", type: { kind: "flag" }, default: false }] },
      { id: "platform", word: "platform", hint: "Something to stand on", category: "actors", fields: [{ id: "style", label: "style", type: { kind: "choice", options: [{ value: "grass", label: "grass" }, { value: "stone", label: "stone" }] }, default: "grass" }], starter: [] },
    ],
    assetKinds: [{ id: "image", label: "Image", extensions: [".png", ".jpg"] }],
    rules: { entry: "build", namedScripts: true, globalScripts: true },
  };
}

describe("checking block definitions", () => {
  test("a complete set has nothing wrong with it", () => {
    expect(checkDefinitions(gameDefinitions())).toEqual([]);
  });

  test("a repeated id is found among categories, block types, fields and asset kinds", () => {
    const d = gameDefinitions();
    const problems = checkDefinitions({
      ...d,
      categories: [...d.categories, d.categories[0]],
      blocks: [...d.blocks, d.blocks[3]],
      assetKinds: [...d.assetKinds, d.assetKinds[0]],
    });
    expect(problems).toEqual(expect.arrayContaining(["category code is listed twice", "block hero is listed twice", "asset kind image is listed twice"]));
    const twice = { ...d.blocks[0], fields: [d.blocks[0].fields[0], d.blocks[0].fields[0]] };
    expect(checkDefinitions({ ...d, blocks: [twice, ...d.blocks.slice(1)] })).toContain("set.name is listed twice");
  });

  test("names that do not exist are found", () => {
    const d = gameDefinitions();
    const [set, repeat, use, hero, platform] = d.blocks;
    expect(checkDefinitions({ ...d, blocks: [set, repeat, use, { ...hero, category: "nowhere" }, platform] })).toContain("block hero is in unknown category nowhere");
    expect(checkDefinitions({ ...d, blocks: [set, { ...repeat, holds: ["ghost"] }, use, hero, platform] })).toContain("block repeat holds unknown block ghost");
    const badAsset = { ...hero, fields: [{ ...hero.fields[0], type: { kind: "asset" as const, assetKind: "sound" } }] };
    expect(checkDefinitions({ ...d, blocks: [set, repeat, use, badAsset, platform] })).toContain("hero.image names unknown asset kind sound");
  });

  test("a default that does not suit its field is found", () => {
    const d = gameDefinitions();
    const [set, repeat, use, hero, platform] = d.blocks;
    const flag = { ...hero, fields: [{ ...hero.fields[1], default: "no" }] };
    expect(checkDefinitions({ ...d, blocks: [set, repeat, use, flag, platform] })).toContain("hero.flying is a flag, so its default must be true or false");
    const text = { ...set, fields: [{ ...set.fields[0], default: false }] };
    expect(checkDefinitions({ ...d, blocks: [text, repeat, use, hero, platform] })).toContain("set.name needs a text default");
    const choice = { ...platform, fields: [{ ...platform.fields[0], default: "lava" }] };
    expect(checkDefinitions({ ...d, blocks: [set, repeat, use, hero, choice] })).toContain("platform.style defaults to a value that is not an option");
  });

  test("a role may belong to one block only, and a script rule needs the block for it", () => {
    const d = gameDefinitions();
    const [set, repeat, use, hero, platform] = d.blocks;
    expect(checkDefinitions({ ...d, blocks: [set, repeat, use, { ...hero, role: BlockRole.Use }, platform] })).toContain("blocks use and hero both have the role use");
    expect(checkDefinitions({ ...d, blocks: [set, repeat, hero, platform] })).toContain("the rules allow namedScripts but no block has the role use");
    expect(checkDefinitions({ ...d, blocks: [set, repeat, use, { ...hero, role: BlockRole.Else }, platform] })).toContain("a block has the role else but none has the role if");
  });

  test("what a block defines and runs must be fields it has", () => {
    const d = gameDefinitions();
    const [set, repeat, use, hero, platform] = d.blocks;
    expect(checkDefinitions({ ...d, blocks: [{ ...set, defines: ["value"] }, repeat, use, hero, platform] })).toContain("set defines value, which is not one of its variable fields");
    expect(checkDefinitions({ ...d, blocks: [set, repeat, { ...use, runs: { script: "script", values: "args" } }, hero, platform] })).toContain("use runs by field args, which it does not have");
    expect(checkDefinitions({ ...d, blocks: [set, repeat, { ...use, runs: undefined }, hero, platform] })).toContain("block use has the role use but does not say which fields name the script and its values");
    expect(checkDefinitions({ ...d, blocks: [set, repeat, use, { ...hero, runs: use.runs }, platform] })).toContain("block hero says what it runs but does not have the role use");
  });

  test("a starter must hold only what its block may hold, however deep", () => {
    const d = gameDefinitions();
    const [set, repeat, use, hero, platform] = d.blocks;
    const fine = { ...repeat, starter: [{ kind: "repeat", inner: [{ kind: "hero" }] }] };
    expect(checkDefinitions({ ...d, blocks: [set, fine, use, hero, platform] })).toEqual([]);
    const outsider = { ...repeat, starter: [{ kind: "repeat", inner: [{ kind: "ghost" }] }] };
    expect(checkDefinitions({ ...d, blocks: [set, outsider, use, hero, platform] })).toContain("repeat/repeat starts with unknown block ghost");
    const notHeld = { ...hero, starter: [{ kind: "set" }] };
    expect(checkDefinitions({ ...d, blocks: [set, repeat, use, notHeld, platform] })).toContain("hero starts with set, which it does not hold");
  });

  test("rules that cannot be met are found", () => {
    const d = gameDefinitions();
    expect(checkDefinitions({ ...d, rules: { entry: "build", namedScripts: false, globalScripts: true } })).toContain("the rules have an entry script but no named scripts");
    expect(checkDefinitions({ ...d, rules: { namedScripts: false, globalScripts: false } })).toContain("the rules allow no script at all");
  });
});

describe("diagnostics and runner messages", () => {
  const error: Diagnostic = { blockId: "b1", fieldId: "times", severity: Severity.Error, message: "not a number" };
  const warning: Diagnostic = { blockId: "b2", severity: Severity.Warning, message: "never reached" };

  test("only an error stops a program", () => {
    expect(hasErrors([])).toBe(false);
    expect(hasErrors([warning])).toBe(false);
    expect(hasErrors([warning, error])).toBe(true);
  });

  test("messages are plain data, so they survive being copied between frames", () => {
    const toRunner: ToRunner = { type: ToRunnerType.Program, version: 7, mode: RunMode.Run, program: [{ id: "s1", name: "build", blocks: [{ id: "b1", kind: "hero", args: { flying: true } }] }] };
    const fromRunner: FromRunner = { type: FromRunnerType.Result, version: 7, diagnostics: [error, warning], outcome: RunOutcome.Kept };
    expect(structuredClone(toRunner)).toEqual(toRunner);
    expect(structuredClone(fromRunner)).toEqual(fromRunner);
  });
});
