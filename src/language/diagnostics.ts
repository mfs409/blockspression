/**
 * What a check or a run says about a program: a list of diagnostics, each
 * pointing at the block (and field) it is about. An empty list, or one with
 * nothing worse than a warning, means the program is fine.
 */

/** How serious a diagnostic is */
export enum Severity {
  /** The program cannot be used as it is */
  Error = "error",
  /** The program works, but something is probably not what was meant */
  Warning = "warning",
  /** Not a problem: something the runner found out about the block */
  Info = "info",
}

/** One thing to say about a block of a program */
export interface Diagnostic {
  /** The block it is about, which the editor marks */
  blockId: string;
  /** The field it is about, when it is about one field of the block */
  fieldId?: string;
  /** How serious it is */
  severity: Severity;
  /** Text for a message, for the person who is editing */
  message: string;
}

/**
 * Does this list hold anything that stops a program from being used? A
 * program with only warnings is still fine.
 *
 * @param diagnostics What a check or a run reported.
 */
export function hasErrors(diagnostics: readonly Diagnostic[]): boolean {
  return diagnostics.some((d) => d.severity === Severity.Error);
}
