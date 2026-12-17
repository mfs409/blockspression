import { RESERVED } from "./expr";
import { type BlockSet, canDisable, canHide } from "./commands";
import { VARIABLE_NAME, inputNames } from "./names";
import { acceptsInScript, allBlocks, withLaunch } from "./program";
import { BUILD, type Block, LAUNCH, type Program, type Script, ScriptKind } from "./types";

/**
 * Saving and loading programs:
 * - The file format (JSON)
 * - Checks for making sure a program read from outside (a saved file, say) is
 *   safe to run
 */

/** The program file format version */
const VERSION = 2;
/** The most blocks a program may have, counting those inside others */

const MAX_BLOCKS = 5000;

/** The deepest blocks may be inside one another (a top-level block is 0) */
const MAX_DEPTH = 12;

/** The most characters a field may hold */
const MAX_TEXT = 200;

/**
 * Throw an Error, naming the block, unless `block` is valid.
 *
 * Valid means the block has a known kind, is in a place its kind is allowed to
 * be inside a holder, only has fields appropriate for its kind, each of its
 * fields is the right type, and flags make sense. Whether a block may be at the
 * top of its script is checked with the script, not here.
 *
 * This recurses to the blocks within it, too.
 *
 * @param blockSet The block kinds.
 * @param block What was read from the file.  Untrusted type.
 * @param place Where the block is, as the kind of the block that holds it and
 *              the slot it is in: null for a block at the top of a script,
 *              which has no parent.
 * @param depth How many blocks this one is inside.
 * @param seen The ids found so far, to refuse an id used twice (and to count
 *             the blocks).
 */
function check(blockSet: BlockSet, block: unknown, place: { parent: string; slot: string } | null, depth: number, seen: Set<string>): asserts block is Block {
  if (typeof block !== "object" || block === null || Array.isArray(block)) throw new Error("a block must be an object");
  const b = block as Record<string, unknown>;
  if (typeof b.id !== "string" || !b.id) throw new Error("a block has no id");
  const at = `block "${b.id}"`;
  if (seen.has(b.id)) throw new Error(`${at}: the id is used twice`);
  seen.add(b.id);
  if (seen.size > MAX_BLOCKS) throw new Error(`the program has more than ${MAX_BLOCKS} blocks`);
  if (depth > MAX_DEPTH) throw new Error(`${at}: blocks are nested too deeply`);
  if (typeof b.kind !== "string") throw new Error(`${at}: no kind`);
  const def = blockSet.type(b.kind);
  if (!def) throw new Error(`${at}: unknown kind "${b.kind}"`);
  if (place !== null && !blockSet.accepts(place.parent, place.slot, b.kind)) throw new Error(`${at}: a ${def.word} block cannot go in the ${place.slot} of a ${place.parent} block`);

  const args = b.args;
  if (typeof args !== "object" || args === null || Array.isArray(args)) throw new Error(`${at}: args must be an object`);
  for (const [key, value] of Object.entries(args)) {
    const param = def.fields.find((p) => p.id === key);
    if (!param) throw new Error(`${at}: a ${def.word} block has no field "${key}"`);
    if (param.type.kind === "flag") {
      if (typeof value !== "boolean") throw new Error(`${at}: "${key}" must be true or false`);
    } else {
      if (typeof value !== "string") throw new Error(`${at}: "${key}" must be text`);
      if (value.length > MAX_TEXT) throw new Error(`${at}: "${key}" is too long`);
      if (param.type.kind === "choice" && !param.type.options.some((o) => o.value === value)) {
        throw new Error(`${at}: "${key}" must be one of ${param.type.options.map((o) => o.value).join(", ")}`);
      }
    }
  }

  if (b.collapsed !== undefined && typeof b.collapsed !== "boolean") throw new Error(`${at}: collapsed must be true or false`);
  if (b.hidden !== undefined) {
    if (typeof b.hidden !== "boolean") throw new Error(`${at}: hidden must be true or false`);
    if (!canHide(def)) throw new Error(`${at}: a ${def.word} block makes no shape of its own, so it cannot be hidden`);
  }
  if (b.disabled !== undefined) {
    if (typeof b.disabled !== "boolean") throw new Error(`${at}: disabled must be true or false`);
    if (!canDisable(def)) throw new Error(`${at}: a ${def.word} block does not change what is inside it, so it cannot be disabled`);
  }
  const slots = def.slots ?? [];
  if (b.slots !== undefined) {
    if (typeof b.slots !== "object" || b.slots === null || Array.isArray(b.slots)) throw new Error(`${at}: slots must be an object`);
    for (const id of Object.keys(b.slots)) if (!slots.some((s) => s.id === id)) throw new Error(`${at}: a ${def.word} block has no slot "${id}"`);
  }
  // a slot that is not there is an empty one, so that every block has all of its slots
  const given = (b.slots ?? {}) as Record<string, unknown>;
  const complete: Record<string, unknown> = {};
  for (const slot of slots) {
    const list = given[slot.id] ?? [];
    if (!Array.isArray(list)) throw new Error(`${at}: the ${slot.id} of a ${def.word} block must be a list`);
    for (const child of list) check(blockSet, child, { parent: b.kind, slot: slot.id }, depth + 1, seen);
    complete[slot.id] = list;
  }
  if (slots.length) b.slots = complete;
}

/**
 * Throws an Error, naming the script or block, if the program is not one that
 * can be run
 * - It must be a list of scripts
 * - Each script has an id (a short piece of text), used by no other script
 * - Each script's fold, if it has one, is true or false (a place that an older
 *   version saved is not looked at, and is dropped when a file is read)
 * - A script with no name (a global script) has one or more blocks, all of
 *   kinds that a global script takes, and no inputs
 * - A named script has a name made like a variable name, used by no other
 *   script, and inputs that are names (and none for `build`)
 * - There is exactly one `build`
 * - The blocks must be valid
 *
 * @param blockSet The block kinds.
 * @param program What was read from the file.  Untrusted type.
 */
export function validateProgram(blockSet: BlockSet, program: unknown): asserts program is Program {
  if (!Array.isArray(program)) throw new Error("a program must be a list of scripts");
  const seen = new Set<string>();
  const names = new Set<string>();
  const scriptIds = new Set<string>();
  program.forEach((entry: unknown, i) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) throw new Error(`script ${i + 1} must be an object`);
    const { id, name, inputs, collapsed, blocks } = entry as Record<string, unknown>;
    const at = typeof name === "string" ? `script "${name}"` : `script ${i + 1}`;
    if (typeof id !== "string" || !id || id.length > MAX_TEXT) throw new Error(`${at}: a script needs an id`);
    if (scriptIds.has(id)) throw new Error(`${at}: the id "${id}" is used by another script`);
    scriptIds.add(id);
    if (name !== undefined) {
      if (typeof name !== "string" || !VARIABLE_NAME.test(name) || name.length > MAX_TEXT) throw new Error(`${at}: a name uses letters, digits and _, and starts with a letter`);
      if (RESERVED.has(name)) throw new Error(`${at}: "${name}" is built in to expressions, so it cannot be a name`);
      if (names.has(name)) throw new Error(`${at}: the name is used by another script`);
      names.add(name);
    }
    if (inputs !== undefined) {
      if (name === undefined || name === BUILD || name === LAUNCH) throw new Error(`${at}: ${name === undefined ? "a global script" : name} has no inputs`);
      if (typeof inputs !== "string" || inputs.length > MAX_TEXT) throw new Error(`${at}: inputs must be text, like "w, h"`);
      try {
        inputNames(inputs);
      } catch (e) {
        throw new Error(`${at}: inputs: ${(e as Error).message}`);
      }
    }
    if (!Array.isArray(blocks) || (name === undefined && !blocks.length)) throw new Error(`${at}: blocks must be a list${name === undefined ? " with at least one block" : ""}`);
    if (collapsed !== undefined && typeof collapsed !== "boolean") throw new Error(`${at}: collapsed must be true or false`);
    for (const block of blocks) check(blockSet, block, null, 0, seen);
    // every block is valid now, so each kind is known: say where it may not be
    if (name === LAUNCH && !blockSet.defs.rules.launch) throw new Error(`${at}: "${LAUNCH}" is not a name a script may have`);
    const valid = { id, name, blocks } as Script;
    for (const block of valid.blocks) {
      if (acceptsInScript(blockSet, valid, block.kind)) continue;
      const def = blockSet.type(block.kind)!;
      const global = valid.name === undefined && blockSet.acceptsInScript(ScriptKind.Named, block.kind);
      throw new Error(global ? `block "${block.id}": a ${def.word} block cannot be in a global script` : `block "${block.id}": a ${def.word} block belongs inside another block`);
    }
  });
  if (!names.has(BUILD)) throw new Error(`a program needs a script called "${BUILD}"`);
}

/** The end of a saved project's file name. */
export const PROJECT_EXTENSION = ".cadfly";

/** The file name that Save offers. */
export const PROJECT_FILE_NAME = `design${PROJECT_EXTENSION}`;

/**
 * Is this the name of a project file? It ends in `.cadfly`, in any case, and
 * has something before it.
 *
 * @param name A file name.
 */
export function isProjectFileName(name: string): boolean {
  return name.length > PROJECT_EXTENSION.length && name.toLowerCase().endsWith(PROJECT_EXTENSION);
}

/**
 * The data files a project carries besides its program, by name, each as text
 * (CADFly's are STL files, written in base64). The block language only carries
 * them: what a file is, and which are sound, is for whoever reads the project
 * to say.
 */
export type ProjectFiles = Record<string, string>;

/** A saved project: the program, and the files that go with it */
export interface Project {
  /** The scripts, each a column of blocks */
  program: Program;
  /** The files the program uses, by name */
  files: ProjectFiles;
}

/**
 * A project as file text: JSON, indented. The files are left out when there are
 * none.
 *
 * @param program The scripts.
 * @param files The files the program uses (default: none).
 */
export function serializeProject(program: Program, files: ProjectFiles = {}): string {
  return JSON.stringify({ blocks: VERSION, program, ...(Object.keys(files).length ? { files } : {}) }, null, 2);
}

/**
 * Is this the program of a file from an older version, which was a list of
 * blocks and not a list of scripts? Such a list has blocks (which have a `kind`)
 * where a script (which has `blocks`) belongs.
 *
 * @param program The `program` part of a file.
 */
function isOldLayout(program: unknown): boolean {
  return Array.isArray(program) && program.length > 0 && program.every((entry) => typeof entry === "object" && entry !== null && "kind" in entry && !("blocks" in entry));
}

/**
 * Make sure that these are files that a project could carry: an object that
 * gives each file's text. Throws an Error if not. This is all the block language
 * can know about them, so a reader that knows more says so with its own check.
 *
 * @param files What was read from the file.
 */
export function checkProjectFiles(files: unknown): asserts files is ProjectFiles {
  if (typeof files !== "object" || files === null || Array.isArray(files)) throw new Error("files must be an object of names and data");
  for (const [name, data] of Object.entries(files)) if (typeof data !== "string") throw new Error(`file "${name}": the data must be text`);
}

/**
 * Parse and validate a saved project. Throws Error with a readable message.
 *
 * @param blockSet The block kinds.
 * @param text The text of the file.
 * @param checkFiles Make sure the project's files are sound, or throw an Error
 *                   that says what is wrong. Default: that they are text.
 * @param upgrade Make the program of a file from the first version, which kept
 *                the blocks inside a block as one list, into a program of this
 *                version. A file of the first version is refused without it.
 */
export function parseProject(blockSet: BlockSet, text: string, checkFiles: (files: unknown) => asserts files is ProjectFiles = checkProjectFiles, upgrade?: (program: unknown) => unknown): Project {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("not a valid block program file");
  }
  const version = typeof data === "object" && data !== null ? (data as { blocks?: unknown }).blocks : undefined;
  if (version !== VERSION && !(version === 1 && upgrade)) throw new Error("not a block program file (or from a newer version)");
  const { files = {} } = data as { files?: unknown };
  let { program } = data as { program?: unknown };
  if (version === 1) program = upgrade!(program);
  if (isOldLayout(program)) {
    throw new Error("this file was saved by an older version of CADFly, which kept its blocks in a different layout, so this version cannot open it");
  }
  validateProgram(blockSet, program);
  checkFiles(files);
  // `expanded` and `at` are no longer things a block has, and `at` is no longer a thing a script has (the editor places the scripts); a file that still carries them is loaded without them
  for (const block of allBlocks(program)) {
    delete (block as { expanded?: unknown }).expanded;
    delete (block as { at?: unknown }).at;
  }
  for (const script of program) delete (script as { at?: unknown }).at;
  // a file from before the host had a launch script is still a program of the host
  return { program: withLaunch(blockSet, program), files };
}
