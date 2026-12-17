/**
 * How the editor and a runner talk. The editor sends the whole program every
 * time, with a version number, and the runner answers for that version with
 * diagnostics. Assets travel apart from the program. Every message is plain
 * data, so the runner may be an object in the same page, a frame, or another
 * window.
 */

import type { Diagnostic } from "../language/diagnostics";
import type { Program } from "../language/types";

/** What a program message asks the runner to do with the program */
export enum RunMode {
  /** Only say what is wrong with it, without running it or showing anything */
  Check = "check",
  /** Check it, and if it is fine, run it and show the result */
  Run = "run",
}

/** The kinds of message the editor sends */
export enum ToRunnerType {
  /** A program to check or run */
  Program = "program",
  /** An asset, new or changed */
  Asset = "asset",
  /** An asset that the project no longer has */
  RemoveAsset = "removeAsset",
  /** Stop whatever is running */
  Stop = "stop",
}

/** The whole program, to check or to run */
export interface ProgramMessage {
  type: ToRunnerType.Program;
  /** Counts up with every program sent; the answer carries it back */
  version: number;
  /** Check only, or check and run */
  mode: RunMode;
  /** The whole program, not an edit to the last one */
  program: Program;
}

/** An asset, sent once and again only when it changes */
export interface AssetMessage {
  type: ToRunnerType.Asset;
  /** What fields of the program call it */
  name: string;
  /** Which of the host's asset kinds it is */
  assetKind: string;
  /** Its bytes; sent as a transferable buffer, so the sender loses them */
  data: ArrayBuffer;
}

/** An asset to forget */
export interface RemoveAssetMessage {
  type: ToRunnerType.RemoveAsset;
  /** The asset's name */
  name: string;
}

/** Stop running, and leave the view as it is or empty */
export interface StopMessage {
  type: ToRunnerType.Stop;
}

/** Everything the editor may send */
export type ToRunner = ProgramMessage | AssetMessage | RemoveAssetMessage | StopMessage;

/** The kinds of message a runner sends */
export enum FromRunnerType {
  /** The runner has started and may be sent messages */
  Ready = "ready",
  /** The answer to a program message */
  Result = "result",
  /** Something went wrong while a program was running */
  Runtime = "runtime",
}

/** What the runner did with a program that was fine */
export enum RunOutcome {
  /** It was not running, and now is */
  Started = "started",
  /** It was running, and began again from the start */
  Restarted = "restarted",
  /** It was running, and the change was made without starting again */
  Patched = "patched",
  /** The program ran as before: nothing in it changed what happens */
  Unchanged = "unchanged",
  /**
   * It was running, and what is fixed for the whole run (the launch script)
   * changed, so it began again from scratch: the runner says so, then starts
   * over, and says `Ready` when it has
   */
  Relaunched = "relaunched",
  /** It was not run, though it was fine: the message asked only for a check */
  NotRun = "notRun",
  /** It was not run because it has errors; what ran before keeps running */
  Kept = "kept",
}

/** The runner is ready */
export interface ReadyMessage {
  type: FromRunnerType.Ready;
}

/** The answer to the program message of this version */
export interface ResultMessage {
  type: FromRunnerType.Result;
  /** The version of the program message this answers */
  version: number;
  /** What is wrong, and what might be; none at all means the program is fine */
  diagnostics: readonly Diagnostic[];
  /** What was done with the program */
  outcome: RunOutcome;
  /**
   * The names the runner knows, by namespace, for the menus of fields that
   * pick a name. When it is there, the editor offers these in place of the
   * names it finds in the program, which is how a runner with its own scoping
   * rules says what is visible.
   */
  names?: Readonly<Record<string, readonly string[]>>;
}

/** A problem that came up while running, in the same shape as the others */
export interface RuntimeMessage {
  type: FromRunnerType.Runtime;
  /** The version of the program that was running */
  version: number;
  /** What went wrong, by block */
  diagnostics: readonly Diagnostic[];
}

/** Everything a runner may send */
export type FromRunner = ReadyMessage | ResultMessage | RuntimeMessage;

/** Where the editor shows the runner's view */
export enum Placement {
  /** Beside the editor, taking a share of the page */
  Docked = "docked",
  /** Out of the way, still running, with a way to bring it back */
  Collapsed = "collapsed",
  /** Over the whole page */
  FullScreen = "fullScreen",
  /** In a window of its own */
  PoppedOut = "poppedOut",
}

/** One end of the conversation, as the editor sees it */
export interface RunnerPort {
  /**
   * Send a message. Buffers in `transfer` are handed over, not copied.
   *
   * @param message What to send.
   * @param transfer The buffers inside the message to hand over.
   */
  send(message: ToRunner, transfer?: ArrayBuffer[]): void;
  /**
   * Be told of every message the runner sends.
   *
   * @param listener Called with each message.
   */
  listen(listener: (message: FromRunner) => void): void;
}

/**
 * A runner the editor can place on the page. The host provides one, and the
 * editor decides where its view goes.
 */
export interface RunnerLink {
  /** The conversation with the runner */
  readonly port: RunnerPort;
  /**
   * Show the runner's view in a new place. The runner may start again to do
   * so, and says `Ready` when it has.
   *
   * @param placement Where it should be.
   * @param container The element to fill, for a docked or full screen view.
   */
  place(placement: Placement, container?: HTMLElement): void;
  /** Let the runner go, and everything it holds. */
  close(): void;
}
