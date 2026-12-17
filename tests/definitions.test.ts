import { describe, expect, test } from "vitest";
import { type BlockDefinitions, type BlockTypeDef, SCRIPT_NAMESPACE, checkDefinitions, plainPalette } from "../src/language/definitions";
import { STATEMENTS, gameDefinitions } from "./helpers/game";
import { type Diagnostic, Severity, hasErrors } from "../src/language/diagnostics";
import { FromRunnerType, RunMode, RunOutcome, ToRunnerType, type ToRunner, type FromRunner } from "../src/runner/protocol";

/**
 * The block definitions a host hands over, the check that they hang together,
 * and the messages between the editor and a runner.
 */

/** The definitions with one block type changed. */
function changing(id: string, change: (b: BlockTypeDef) => BlockTypeDef): BlockDefinitions {
  const d = gameDefinitions();
  return { ...d, blocks: d.blocks.map((b) => (b.id === id ? change(b) : b)) };
}

describe("checking block definitions", () => {
  test("a complete set has nothing wrong with it", () => {
    expect(checkDefinitions(gameDefinitions())).toEqual([]);
  });

  test("a repeated id is found among categories, blocks, fields, slots, asset kinds and palette entries", () => {
    const d = gameDefinitions();
    const problems = checkDefinitions({
      ...d,
      categories: [...d.categories, d.categories[0]],
      blocks: [...d.blocks, d.blocks[0]],
      palette: [...d.palette, d.palette[0]],
      assetKinds: [...d.assetKinds, d.assetKinds[0]],
    });
    expect(problems).toEqual(expect.arrayContaining(["category control is listed twice", "block set is listed twice", "palette entry set is listed twice", "asset kind image is listed twice"]));
    expect(checkDefinitions(changing("point", (b) => ({ ...b, fields: [b.fields[0], b.fields[0]] })))).toContain("point.x is listed twice");
    expect(checkDefinitions(changing("actor", (b) => ({ ...b, slots: [b.slots![0], b.slots![0]] })))).toContain("actor/body is listed twice");
  });

  test("names that do not exist are found", () => {
    expect(checkDefinitions(changing("point", (b) => ({ ...b, category: "nowhere" })))).toContain("block point is in unknown category nowhere");
    expect(checkDefinitions(changing("actor", (b) => ({ ...b, slots: [{ id: "body", accepts: ["ghost"] }] })))).toContain("actor/body accepts unknown block ghost");
    expect(checkDefinitions(changing("box", (b) => ({ ...b, fields: [{ ...b.fields[1], type: { kind: "asset", assetKind: "sound" } }] })))).toContain("box.image names unknown asset kind sound");
  });

  test("a default that does not suit its field is found", () => {
    expect(checkDefinitions(changing("actor", (b) => ({ ...b, fields: [...b.fields.slice(0, 3), { ...b.fields[3], default: "yes" }] })))).toContain("actor.visible is a flag, so its default must be true or false");
    expect(checkDefinitions(changing("point", (b) => ({ ...b, fields: [{ ...b.fields[0], default: false }, b.fields[1]] })))).toContain("point.x needs a text default");
    expect(checkDefinitions(changing("circle", (b) => ({ ...b, fields: [b.fields[0], { ...b.fields[1], default: "lava" }] })))).toContain("circle.color defaults to a value that is not an option");
  });

  test("names and picks: scripts belong to the program, and a pick needs someone to give the names", () => {
    expect(checkDefinitions(changing("set", (b) => ({ ...b, fields: [{ ...b.fields[0], type: { kind: "name", namespace: SCRIPT_NAMESPACE } }, b.fields[1]] })))).toContain(`set.name gives names in the ${SCRIPT_NAMESPACE} namespace, which belongs to the program's scripts`);
    expect(checkDefinitions(changing("chase", (b) => ({ ...b, fields: [{ ...b.fields[0], type: { kind: "ref", namespace: "enemy" } }, b.fields[1]] })))).toContain("chase.target picks from namespace enemy, which no block gives names in");
  });

  test("limits and what a slot starts with must fit the slot, however deep", () => {
    expect(checkDefinitions(changing("polygon", (b) => ({ ...b, slots: [{ ...b.slots![0], min: 5, max: 4 }] })))).toContain("polygon/points needs at least 5 but allows at most 4");
    expect(checkDefinitions(changing("actor", (b) => ({ ...b, slots: [{ ...b.slots![0], fill: [{ kind: "circle" }, { kind: "box" }] }, b.slots![1]] })))).toContain("actor/body starts with 2 blocks but allows at most 1");
    expect(checkDefinitions(changing("actor", (b) => ({ ...b, slots: [{ ...b.slots![0], fill: [{ kind: "chase" }] }, b.slots![1]] })))).toContain("actor/body starts with chase, which it does not accept");
    expect(checkDefinitions(changing("actor", (b) => ({ ...b, slots: [{ ...b.slots![0], fill: [{ kind: "ghost" }] }, b.slots![1]] })))).toContain("actor/body starts with unknown block ghost");
    const fill = (starter: { kind: string; args?: Record<string, string | boolean>; slots?: Record<string, { kind: string }[]> }) => checkDefinitions(changing("actor", (b) => ({ ...b, slots: [{ ...b.slots![0], fill: [starter] }, b.slots![1]] })));
    expect(fill({ kind: "circle", args: { size: "2" } })).toContain("actor/body/circle sets unknown field size");
    expect(fill({ kind: "circle", args: { radius: true } })).toContain("actor/body/circle sets radius to the wrong kind of value");
    expect(fill({ kind: "circle", slots: { inside: [] } })).toContain("actor/body/circle fills unknown slot inside");
    expect(fill({ kind: "polygon", slots: { points: [{ kind: "circle" }] } })).toContain("actor/body/polygon/points starts with circle, which it does not accept");
  });

  test("view-only fields must exist", () => {
    expect(checkDefinitions(changing("actor", (b) => ({ ...b, editor: { viewOnly: ["shown"] } })))).toContain("actor lists view-only field shown, which it does not have");
  });

  test("rules that cannot be met are found", () => {
    const d = gameDefinitions();
    expect(checkDefinitions({ ...d, rules: { ...d.rules, accepts: [...STATEMENTS, "ghost"] } })).toContain("the scripts accept unknown block ghost");
    expect(checkDefinitions({ ...d, rules: { ...d.rules, globals: ["ghost"] } })).toContain("the global scripts accept unknown block ghost");
    expect(checkDefinitions({ ...d, rules: { named: false, accepts: [] } })).toContain("the rules allow no script at all");
    expect(checkDefinitions({ ...d, rules: { ...d.rules, accepts: [] } })).toContain("the rules have an entry script but it accepts no blocks");
    expect(checkDefinitions({ ...d, rules: { named: false, accepts: STATEMENTS, globals: ["set"] } })).toContain("the rules accept blocks in scripts, but there are none");
  });

  test("the palette: every entry must offer blocks that exist and can be dropped somewhere", () => {
    const d = gameDefinitions();
    const entry = (e: Partial<BlockDefinitions["palette"][number]>) => checkDefinitions({ ...d, palette: [...d.palette, { id: "extra", label: "extra", variants: ["point"], ...e }] });
    expect(entry({ variants: [] })).toContain("palette entry extra has no variants");
    expect(entry({ variants: ["ghost"] })).toContain("palette entry extra offers unknown block ghost");
    expect(entry({ tab: "nowhere" })).toContain("palette entry extra is in the tab of unknown category nowhere");
    expect(entry({ preset: { args: { size: "2" } } })).toContain("palette entry extra/point sets unknown field size");
    const orphan = checkDefinitions({ ...d, blocks: [...d.blocks, { id: "orphan", word: "orphan", category: "parts", fields: [] }], palette: [...d.palette, { id: "orphan", label: "orphan", variants: ["orphan"] }] });
    expect(orphan).toContain("palette entry orphan offers orphan, which nothing accepts");
  });

  test("a plain palette offers each block once, in order", () => {
    const d = gameDefinitions();
    expect(plainPalette(d.blocks).map((e) => e.variants)).toEqual(d.blocks.map((b) => [b.id]));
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
    const toRunner: ToRunner = { type: ToRunnerType.Program, version: 7, mode: RunMode.Run, program: [{ id: "s1", name: "build", blocks: [{ id: "b1", kind: "actor", args: { visible: true } }] }] };
    const fromRunner: FromRunner = { type: FromRunnerType.Result, version: 7, diagnostics: [error, warning], outcome: RunOutcome.Kept };
    expect(structuredClone(toRunner)).toEqual(toRunner);
    expect(structuredClone(fromRunner)).toEqual(fromRunner);
  });
});
