/**
 * A walkthrough is a short script of steps that a guide says to a student, one
 * at a time, each of which may point at something on the page. It is plain data
 * (JSON), so that it can be written by a teacher, shipped with a book and
 * translated, and the words are the only thing in it that a student reads.
 * What a name in `point` means is up to the page that plays the script.
 */

/** One step of a walkthrough */
export interface WalkthroughStep {
  /** What the guide says, as plain text. */
  say: string;
  /** What the guide points at, as a name that the page knows (default: nothing, and the guide just talks). */
  point?: string;
  /** Does the guide go on to the next step by itself when the person presses what it points at (default: yes)? A step that points at something to look at, and not to press, says no. */
  advance?: boolean;
  /** Who says it, as a name that the page maps to a look for the guide (default: the page's own choice). */
  speaker?: string;
}

/** How a guide looks. Blockspression has no character of its own: the script brings the look of each one. */
export interface GuideLook {
  /** The guide's name, shown beside the words. */
  name: string;
  /** The address of the guide's picture, which is a web address (default: no picture, and the words are alone in the card). */
  image?: string;
  /** How wide the picture is shown, in CSS pixels (default: 64). */
  width?: number;
  /** How tall the picture is shown, in CSS pixels (default: 64). */
  height?: number;
  /** Is the picture pixel art, to be scaled without blurring (default: no)? */
  pixelated?: boolean;
}

/** A walkthrough: a title and the steps, in order */
export interface WalkthroughScript {
  /** What the walkthrough is about, which a screen reader announces as the name of the guide's region. */
  title: string;
  /** The steps, at least one. */
  steps: WalkthroughStep[];
  /** The guides that steps may name as their speaker, by that name. A step that names no speaker, or one that is not here, uses the guide named `default` if there is one. */
  guides: Record<string, GuideLook>;
}

/**
 * Read a walkthrough from the text of a JSON file, checking it as it goes.
 * A step needs words, and the other things in a step must be text if they are
 * there. Things that are not known are ignored, so that a later version of the
 * format can add to it.
 *
 * @param text The text of the file.
 * @param base The address of the file, which a guide's picture is taken relative to. Only `https` pictures are accepted, and `http` ones from this computer.
 * @returns The walkthrough.
 * @throws An error whose message says in plain words what is wrong.
 */
export function readWalkthrough(text: string, base: string): WalkthroughScript {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("The walkthrough is not a JSON file");
  }
  if (!isRecord(data)) throw new Error("The walkthrough must be an object with a title and steps");
  const { title, steps, guides } = data;
  if (typeof title !== "string" || title.trim() === "") throw new Error("The walkthrough needs a title");
  if (!Array.isArray(steps) || steps.length === 0) throw new Error("The walkthrough needs at least one step");
  return { title, steps: steps.map((s, i) => readStep(s, i + 1)), guides: readGuides(guides, base) };
}

/**
 * Read the guides.
 *
 * @param data The guides as they came from the file, if there are any.
 * @param base The address pictures are taken relative to.
 */
function readGuides(data: unknown, base: string): Record<string, GuideLook> {
  const guides: Record<string, GuideLook> = {};
  if (data === undefined) return guides;
  if (!isRecord(data)) throw new Error("guides must be an object");
  for (const [key, g] of Object.entries(data)) {
    if (!isRecord(g) || typeof g.name !== "string" || g.name.trim() === "") throw new Error(`Guide ${key} needs a name`);
    const look: GuideLook = { name: g.name };
    if (g.image !== undefined) look.image = pictureAddress(g.image, key, base);
    for (const size of ["width", "height"] as const) {
      const value = g[size];
      if (value === undefined) continue;
      if (typeof value !== "number" || !(value > 0) || value > MAX_PICTURE) throw new Error(`Guide ${key}: ${size} must be a number from 1 to ${MAX_PICTURE}`);
      look[size] = value;
    }
    if (g.pixelated !== undefined) {
      if (typeof g.pixelated !== "boolean") throw new Error(`Guide ${key}: pixelated must be true or false`);
      look.pixelated = g.pixelated;
    }
    guides[key] = look;
  }
  return guides;
}

/** The biggest a guide's picture may be shown, in CSS pixels, so that it cannot cover the page */
const MAX_PICTURE = 256;

/** The hosts that may be reached without encryption: this computer only. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * The full address of a guide's picture, which must be one that a page may
 * load: `https`, or `http` on this computer.
 *
 * @param value The address as it was written in the file.
 * @param guide The guide's key, for messages.
 * @param base The address of the file.
 */
function pictureAddress(value: unknown, guide: string, base: string): string {
  const bad = new Error(`Guide ${guide}: image must be a web address (https)`);
  if (typeof value !== "string") throw bad;
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    throw bad;
  }
  const local = url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname);
  if ((url.protocol !== "https:" && !local) || url.username || url.password) throw bad;
  return url.href;
}

/**
 * Read one step.
 *
 * @param data The step as it came from the file.
 * @param number Which step it is, counting from one, for messages.
 */
function readStep(data: unknown, number: number): WalkthroughStep {
  if (!isRecord(data)) throw new Error(`Step ${number} must be an object`);
  const { say, point, speaker, advance } = data;
  if (typeof say !== "string" || say.trim() === "") throw new Error(`Step ${number} needs words to say`);
  const step: WalkthroughStep = { say };
  for (const [name, value] of [["point", point], ["speaker", speaker]] as const) {
    if (value === undefined) continue;
    if (typeof value !== "string") throw new Error(`Step ${number}: ${name} must be text`);
    step[name] = value;
  }
  if (advance !== undefined) {
    if (typeof advance !== "boolean") throw new Error(`Step ${number}: advance must be true or false`);
    step.advance = advance;
  }
  return step;
}

/**
 * Is a value from a file an object that has named things in it?
 *
 * @param value Anything.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
