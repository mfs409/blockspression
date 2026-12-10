import { readdirSync, readFileSync } from "node:fs";
import { join, normalize, relative, dirname } from "node:path";
import { describe, expect, test } from "vitest";

/**
 * The three layers of the package and the rules between them. The language is
 * the program model, the block definitions, the editing operations, block
 * text, the expression language and the file format; it imports nothing but
 * itself. The runner protocol is how the editor and a host's runner talk, and
 * imports only itself and the language. The editor draws and edits blocks on
 * a canvas, and imports only itself, the protocol and the language. None of
 * them knows what any particular set of blocks builds.
 */

/** The folder the package's code is in. */
const SOURCE = join(__dirname, "..", "src");

/** Every source file under a folder, as paths from the source folder. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|vue)$/.test(entry.name) ? [relative(SOURCE, path)] : [];
  });
}

/** Every file, so that an import can be resolved to one. */
const FILES = new Set(sourceFiles(SOURCE));

/** The files a file imports by a relative path, as paths from the source folder. */
function importsOf(file: string): string[] {
  const text = readFileSync(join(SOURCE, file), "utf8");
  const found = new Set<string>();
  for (const m of text.matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']*)["']/g)) {
    const target = normalize(join(dirname(file), m[1]));
    const resolved = [`${target}.ts`, join(target, "index.ts"), target].find((c) => FILES.has(c));
    if (resolved) found.add(resolved);
  }
  return [...found].sort();
}

/** Whether a file is in the language. */
const inLanguage = (file: string) => file.startsWith("language/");

/** Whether a file is in the runner protocol. */
const inRunner = (file: string) => file.startsWith("runner/");

/** Every import that leaves the layer of the file that has it, as "from -> to". */
function leaks(layer: (file: string) => boolean, allowed: (file: string) => boolean): string[] {
  return [...FILES].filter(layer).flatMap((file) => importsOf(file).filter((t) => !allowed(t)).map((t) => `${file} -> ${t}`)).sort();
}

describe("the layers of the package", () => {
  test("every file is in the language, the runner protocol or the editor", () => {
    for (const file of FILES) expect(inLanguage(file) || inRunner(file) || file.startsWith("ui/"), file).toBe(true);
  });

  test("the language imports only the language", () => {
    expect(leaks(inLanguage, inLanguage)).toEqual([]);
  });

  test("the runner protocol imports only itself and the language", () => {
    expect(leaks(inRunner, (t) => inRunner(t) || inLanguage(t))).toEqual([]);
  });

  test("the editor imports only itself, the protocol and the language", () => {
    const outside = [...FILES].filter((f) => f.startsWith("ui/")).flatMap((f) => importsOf(f)).filter((t) => !inLanguage(t) && !inRunner(t) && !t.startsWith("ui/"));
    expect(outside).toEqual([]);
  });

  test("the editor has no Vue components in it", () => {
    for (const file of FILES) expect(file.endsWith(".vue"), file).toBe(false);
  });
});
