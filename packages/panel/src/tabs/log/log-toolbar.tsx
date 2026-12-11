import { SLOW_MS } from "@stesura/wordgard-dev-tools";
import { GuidePopover } from "#components/guide-popover";
import { Tip } from "#components/tip";
import { Button } from "#components/ui/button";
import { ClipboardDocumentIcon, NoSymbolIcon, PauseIcon, RecordIcon } from "#icons";
import { LOG_DECORATIONS } from "../../guides/guides.ts";
import { SettingBox } from "./log-filters.tsx";
import { isSlow, slowText } from "./log-format.ts";
import { flushesChecked, type LogSource, type LogView } from "./log-source.ts";

/**
 * The Log's toolbar: record or pause, the counts, clear, copy as repro, the decorations' check
 * and the recording settings. Wraps when narrow: the settings go under the rest, at the right.
 */
export const LogToolbar = ({
  source,
  view,
  shownCount,
  onClear,
  onCopy,
}: {
  source: LogSource;
  view: LogView;
  /** The rows the filters leave. */
  shownCount: number;
  onClear: () => void;
  onCopy: () => void;
}) => {
  const { rows } = view;
  const slowCount = rows.filter(isSlow).length;
  const checked = view.decorations ? flushesChecked(rows) : null;
  return (
    <div className="flex min-h-7 shrink-0 flex-wrap items-center gap-x-2 border-b bg-strip px-2 text-xs">
      <Button
        variant={view.recording ? "secondary" : "ghost"}
        size="xs"
        aria-pressed={view.recording}
        onClick={() => void source.record(!view.recording)}
      >
        {view.recording ? <PauseIcon /> : <RecordIcon className="text-destructive" />}
        {view.recording ? "Pause" : "Record"}
      </Button>
      <span className="whitespace-nowrap text-muted-foreground" aria-live="polite">
        {shownCount != rows.length && `${shownCount} of `}
        {rows.length} transaction{rows.length == 1 ? "" : "s"}
        {view.size > 0 && rows.length >= view.size && ` (the last ${view.size} kept)`}
        {slowCount > 0 && (
          <span className={slowText}>
            {" "}
            · {slowCount} over {SLOW_MS} ms
          </span>
        )}
      </span>
      <Button variant="ghost" size="xs" disabled={!rows.length} onClick={onClear}>
        <NoSymbolIcon /> Clear
      </Button>
      <Tip label="Copy a Node script that replays these transactions on plain Wordgard, to report a bug">
        <Button variant="ghost" size="xs" disabled={!rows.length} onClick={onCopy}>
          <ClipboardDocumentIcon /> Copy as repro
        </Button>
      </Tip>
      {checked && checked.checked < checked.flushes && (
        <span className="whitespace-nowrap text-muted-foreground" aria-live="polite">
          decorations checked for {checked.checked} of {checked.flushes} flushes
        </span>
      )}
      {/* Takes the free space: an auto margin here would share it with the settings'. */}
      <span className="grow" />
      <span className="flex min-h-[27px] items-center gap-0.5">
        <Tip label="Check what each flush did to the decoration sources: wasted rebuilds, sets not mapped. Calls every source twice per flush.">
          <Button
            variant="ghost"
            size="xs"
            aria-pressed={view.decorations}
            onClick={() => void source.setDecorations(!view.decorations)}
            className="aria-pressed:bg-foreground/10 aria-pressed:shadow-[inset_0_-2px_0_var(--color-ring)]"
          >
            Decorations
          </Button>
        </Tip>
        <GuidePopover guide={LOG_DECORATIONS} label="About decorations in the Log" />
      </span>
      <span className="ml-auto flex min-h-[27px] items-center gap-2">
        <SettingBox
          source={source}
          setting="selectPointer"
          on={view.selectPointer}
          label="record select.pointer"
          tip="Record selections made with the pointer (clicks and drags in the editor)"
        />
        <SettingBox
          source={source}
          setting="focusChanges"
          on={view.focusChanges}
          label="record focus"
          tip="Record focus changes: the empty transactions Wordgard dispatches when the editor gains or loses focus (clicking in the in-page panel takes it)"
        />
      </span>
    </div>
  );
};
