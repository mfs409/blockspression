import type { BlockSet } from "./commands";
import { type ProvidedName, SCRIPT_NAMESPACE } from "./definitions";
import { RESERVED } from "./expr";
import { allBlocks } from "./program";
import { BUILD, type Block, LAUNCH, type Program } from "./types";

/**
 * The names a program is made of: what a variable or an input may be called,
 * and how a list of values or names is read from the text in a field.
 */

/** Variable names: letters, digits and _, starting with a letter */
export const VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Split "a, max(1, 2), c" at the commas that are not inside brackets (an empty
 * text is no values at all)
 */
export function splitValues(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (text[i] === "," && depth === 0) {
      out.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(text.slice(start).trim());
  return out.length === 1 && out[0] === "" ? [] : out;
}

/**
 * The names in the `inputs` of a script: "w, h". Throws an Error, in words that
 * can be shown, for a text that is not a name, a reserved word, or a name used
 * twice.
 */
export function inputNames(text: string): string[] {
  const names = splitValues(text);
  names.forEach((n) => {
    if (!VARIABLE_NAME.test(n)) throw new Error(`"${n}" is not a name: use letters, digits and _, starting with a letter, separated by commas`);
    if (RESERVED.has(n)) throw new Error(`"${n}" cannot be an input name`);
  });
  if (new Set(names).size !== names.length) throw new Error("an input name is used twice");
  return names;
}

/**
 * The names that a program gives in a namespace, each once, in the order they
 * appear: what a field that picks a name offers. A block gives a name with a
 * field of kind `name`, and the scripts of a program give the script names.
 * When the block that has the field is given, the names that the slots around
 * it provide come first.
 *
 * @param blockSet The block kinds.
 * @param program The program.
 * @param namespace The namespace.
 * @param blockId The block whose field will pick the name, if it is known.
 */
export function namesGiven(blockSet: BlockSet, program: Program, namespace: string, blockId?: string): string[] {
  if (namespace === SCRIPT_NAMESPACE) return program.flatMap((s) => (s.name !== undefined && s.name !== BUILD && s.name !== LAUNCH ? [s.name] : []));
  const provided = blockId === undefined ? [] : providedAround(blockSet, program, blockId).filter((p) => p.namespace === namespace).map((p) => p.name);
  const names = allBlocks(program).flatMap((b) => (blockSet.type(b.kind)?.fields ?? []).flatMap((f) => (f.type.kind === "name" && f.type.namespace === namespace ? [String(b.args[f.id] ?? f.default)] : [])));
  return [...new Set([...provided, ...names.filter((n) => n !== "")])];
}

/**
 * The names provided to a block by the slots it is inside of, outermost first.
 *
 * @param blockSet The block kinds.
 * @param program The program.
 * @param blockId The block.
 */
export function providedAround(blockSet: BlockSet, program: Program, blockId: string): ProvidedName[] {
  const search = (blocks: Block[], provided: ProvidedName[]): ProvidedName[] | undefined => {
    for (const b of blocks) {
      if (b.id === blockId) return provided;
      for (const [slotId, inside] of Object.entries(b.slots ?? {})) {
        const found = search(inside, [...provided, ...(blockSet.slot(b.kind, slotId)?.provides ?? [])]);
        if (found) return found;
      }
    }
    return undefined;
  };
  for (const script of program) {
    const found = search(script.blocks, []);
    if (found) return found;
  }
  return [];
}
