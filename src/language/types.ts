
/**
 * The types that define a block program: `Block`, `Script` (a column of blocks:
 * `build`, a named script, or a group of globals), `Program` (a list of scripts),
 * and the other types the rest of the language is written in.
 */

/** A place in the workspace, in meters from its top left */
export interface Point {
  /** How far across, from the left */
  x: number;
  /** How far down, from the top */
  y: number;
}

/**
 * A block of a program holds a kind and the values in its fields. A block may
 * hold more blocks, in its slots (an extrude holds the flat shape it extrudes).
 */
export interface Block {
  /** Unique within the program; it is how a block is pointed at */
  id: string;

  /** Which block type this is */
  kind: string;

  /**
   * What was typed or chosen in the block's fields, by parameter id. Numbers
   * are kept as the text typed ("width / 4"), so they round-trip exactly; a
   * flag is a boolean.
   */
  args: Record<string, string | boolean>;

  /**
   * The blocks held in each of this block's slots, in order, by slot id. A block
   * whose type has slots always has all of them here (a slot with nothing in it
   * holds an empty list), and in the order the type gives them. A block whose
   * type has no slots has no `slots`.
   */
  slots?: Record<string, Block[]>;

  /** The older layout kept the blocks inside a block here, as one list: a block never has it now, and this keeps the two layouts from being mixed up */
  inner?: never;

  /**
   * The eye on the block: it is built (its problems show) but contributes
   * nothing to the picture, the export or the block around it
   */
  hidden?: boolean;

  /**
   * The power switch of a block that changes what is inside it (transform,
   * round, fillet, ...): while true it does nothing, and the shapes inside it
   * pass through as they were.
   */
  disabled?: boolean;

  /** Should this block display just its header, or the full block? */
  collapsed?: boolean;
}

/** The name of the script that every program has, and that runs by itself */
export const BUILD = "build";

/**
 * The name of the script that holds what is fixed once for the whole run
 * (the settings a game starts with), for a host whose rules have one. It is
 * not run as a function: a change to it starts the runner over from scratch.
 */
export const LAUNCH = "launch";

/** What a script is, which decides what it may hold and what may be done to it */
export enum ScriptKind {
  /** A script with no name, which only gives values to variables */
  Global = "global",
  /** The script named `build`, which runs by itself */
  Build = "build",
  /** The script named `launch`, which holds what is fixed for the whole run */
  Launch = "launch",
  /** A script with a name of its own, which `use` blocks run */
  Named = "named",
}

/**
 * A column of blocks that connect one to the next, and run one after another,
 * from the first to the last. There are three kinds of script, told apart by
 * `name`:
 *
 * - A *global script* has no name and can only hold `set` blocks.  These define
 *   global variables.  They must have at least one block.
 * - A *named script* has a `name` and (optionally) `inputs`. A `use` block
 *   runs it. It may hold any legal top-level block,
 *   and it can be empty.
 * - `build` is the named script called "build". Every program has exactly one.
 *   It has no inputs, it cannot be removed (though it may be empty), and it
 *   runs by itself.
 */
export interface Script {
  /**
   * Unique among the scripts of a program (s1, s2, ...), and never changes.
   * Unlike the name, which may be edited, or absent, and which a person reads,
   * the id is only for pointing at the script: it is how an operation says
   * which script it means, and it stays right when
   * other scripts are added, removed or moved. Blocks have their own ids (b1,
   * b2, ...), and the two do not share a namespace.
   */
  id: string;

  /**
   * What the script is called (no name means a global script). Names
   * are unique in a program, and are made like variable names.
   */
  name?: string;

  /**
   * The names of the inputs of a named script, in order, as text: "w, h". Each
   * is a variable inside the script, set by the `use` that runs it. Never set
   * for a global script or for `build`.
   */
  inputs?: string;

  /** Should the details of this script be hidden? */
  collapsed?: boolean;

  /**
   * The blocks, from top to bottom. A global script has at least one; a named
   * script may have none.
   */
  blocks: Block[];
}

/**
 * A block program is a list of scripts
 *
 * What happens when it runs:
 * 1. The global scripts run, each on its own, starting with no variables. What
 *    they set is the variables that every script can see (the globals). A
 *    global may use another global only from the same script, below the block
 *    that sets it. Two global scripts may not set the same name.
 * 2. `build` runs, seeing the globals. A `set` inside any named script gives a
 *    variable that only that script (and the blocks inside it) can see.
 * 3. A `use` block runs the named script it names, which sees the globals, its
 *    own inputs and its own variables, and nothing of the script that used it.
 *
 * A program with nothing in it is a single, empty `build` script.
 */
export type Program = Script[];

/** Why the program stopped, and where */
export interface Problem {
  /** The block the problem is with, which is marked in red */
  blockId: string;
  /** Text for an error message */
  message: string;
}
