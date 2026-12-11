// State fields and their changes.

import type { SetChangeDetail, SetVerdict } from "./sets.ts";

export type FieldChange = {
  /** Identifies the change in its field's history, for `fieldChange` and `logField`. */
  seq: number;
  /** The transaction's `Transaction.time`. */
  time: number;
  /** Its index in the transaction log, when it is there. */
  log: number | null;
  /** The value it set, truncated. */
  preview: string | null;
  /** When the field holds a set before and after. */
  set: SetVerdict | null;
};

/** The value a change set; with what it added and dropped, for a set. */
export type FieldChangeDetail = { value: unknown; set: SetChangeDetail | null };

export type FieldInfo = {
  /** Its place among the state's fields (in extension order). */
  index: number;
  /** From `wordgardDevtools({fields})`, else "field #n". */
  name: string;
  named: boolean;
  preview: string | null;
  /** Changes seen while watched or recorded (the last ones kept). */
  changes: number;
  last: FieldChange | null;
};

export type FieldsInfo = {
  /** Changes are being tracked: the Fields tab is shown or the log records. */
  tracking: boolean;
  fields: FieldInfo[];
};

export type FieldDetail = FieldInfo & {
  value: unknown;
  /** Oldest first. */
  history: FieldChange[];
};
