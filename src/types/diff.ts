export type LineOp = "equal" | "insert" | "delete";

export type Line = {
  op: LineOp;
  /** For "equal" lines, the Before side. */
  text: string;
  /** After text of an "equal" line, present only when it differs from `text`
   *  (an ignore option made the two lines match). */
  b_text?: string;
};

export type Hunk = {
  a_start: number;
  a_lines: number;
  b_start: number;
  b_lines: number;
  lines: Line[];
};

export type DiffResult = {
  hunks: Hunk[];
};
