import type { ExtensionsInfo } from "@stesura/wordgard-dev-tools";
import { ExpandCollapse } from "#components/expand-collapse";
import { GuidePopover } from "#components/guide-popover";
import { IconButton } from "#components/icon-button";
import { SearchBox, searchRest, searchStrip, type Search } from "#components/search-box";
import { Tip } from "#components/tip";
import { Button } from "#components/ui/button";
import { KeyboardIcon, PlusCircleIcon } from "#icons";
import { EXTENSIONS_TREE } from "../../guides/guides.ts";

const counted = (n: number, noun: string) => `${n} ${noun}${n == 1 ? "" : "s"}`;

// `createPane`'s button ref callback: a prop of its own, as the React Compiler takes an object
// holding a ref for a ref.
type ButtonRef = (element: HTMLElement | null) => void;

/** The tree's header bar: its guide and search, the count, the views, and the panes' toggles. */
export const ExtensionsToolbar = ({
  searching,
  info,
  byFacet,
  onByFacet,
  onExpand,
  onCollapse,
  detailsShown,
  detailsButton,
  onDetailsToggle,
  keysShown,
  keysButton,
  onKeysToggle,
}: {
  searching: Search;
  info: ExtensionsInfo | null;
  byFacet: boolean;
  onByFacet: (on: boolean) => void;
  onExpand: () => void;
  onCollapse: () => void;
  detailsShown: boolean;
  detailsButton: ButtonRef;
  onDetailsToggle: () => void;
  keysShown: boolean;
  keysButton: ButtonRef;
  onKeysToggle: () => void;
}) => (
  <div className={searchStrip}>
    <h3 className="shrink-0 font-medium">Extensions</h3>
    <GuidePopover guide={EXTENSIONS_TREE} label="About the extensions" align="start" />
    <SearchBox
      search={searching}
      label="Search the extensions"
      placeholder="Search names and values"
    />
    <span className={searchRest}>
      <Tip label="Each facet, with its values in the order Wordgard gives them">
        <Button
          variant={byFacet ? "secondary" : "ghost"}
          size="xs"
          aria-pressed={byFacet}
          onClick={() => onByFacet(!byFacet)}
        >
          By facet
        </Button>
      </Tip>
      {/* The count goes with the buttons it counts for. */}
      <span className="flex shrink-0 items-center gap-1">
        {info && (
          <span className="whitespace-nowrap text-muted-foreground">
            {byFacet ? counted(info.facets.length, "facet") : counted(info.count, "extension")}
            {info.capped && ", some left out"}
          </span>
        )}
        <ExpandCollapse onExpand={onExpand} onCollapse={onCollapse} />
      </span>
      <IconButton
        ref={detailsButton}
        label="Extension details"
        pressed={detailsShown}
        onClick={onDetailsToggle}
      >
        <PlusCircleIcon />
      </IconButton>
      <IconButton ref={keysButton} label="Key bindings" pressed={keysShown} onClick={onKeysToggle}>
        <KeyboardIcon />
      </IconButton>
    </span>
  </div>
);
