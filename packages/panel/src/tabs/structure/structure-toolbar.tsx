import { ExpandCollapse } from "#components/expand-collapse";
import { SearchBox, searchRest, searchStrip, type Search } from "#components/search-box";
import { Tip } from "#components/tip";
import { Button } from "#components/ui/button";
import { CheckIcon, NoSymbolIcon } from "#icons";

// `createPane`'s button ref callback: a prop of its own, as the React Compiler takes an object
// holding a ref for a ref.
type ButtonRef = (element: HTMLElement | null) => void;

/** The document's header bar: its search, the panes' toggles, clear, expand and collapse. */
export const StructureToolbar = ({
  searching,
  nodeShown,
  nodeButton,
  onNodeToggle,
  decorationsShown,
  decorationsButton,
  onDecorationsToggle,
  canClear,
  onClear,
  onExpand,
  onCollapse,
}: {
  searching: Search;
  nodeShown: boolean;
  nodeButton: ButtonRef;
  onNodeToggle: () => void;
  decorationsShown: boolean;
  decorationsButton: ButtonRef;
  onDecorationsToggle: () => void;
  canClear: boolean;
  onClear: () => void;
  onExpand: () => void;
  onCollapse: () => void;
}) => (
  <div className={searchStrip}>
    <h3 className="shrink-0 font-medium">Structure</h3>
    <SearchBox
      search={searching}
      label="Search the structure"
      placeholder="Search text, node names, params"
    />
    <span className={searchRest}>
      <Tip label="Show the selected node's detail and JSON (or double-click a node)">
        <Button
          ref={nodeButton}
          variant="ghost"
          size="xs"
          aria-pressed={nodeShown}
          onClick={onNodeToggle}
          className="aria-pressed:bg-foreground/10 aria-pressed:shadow-[inset_0_-2px_0_var(--color-ring)]"
        >
          {nodeShown && <CheckIcon />}
          Node
        </Button>
      </Tip>
      <Tip label="Show the editor's decorations: widgets, attributes, shapes and wrappers">
        {/* On: the decorations' badge gradient, and a check (not by colour alone). Forced
            colours drop the gradient: the pressed style is theirs. */}
        <Button
          ref={decorationsButton}
          variant="ghost"
          size="xs"
          aria-pressed={decorationsShown}
          onClick={onDecorationsToggle}
          className="aria-pressed:bg-linear-to-r aria-pressed:from-violet-600 aria-pressed:to-purple-700 aria-pressed:text-white aria-pressed:hover:text-white forced-colors:bg-none"
        >
          {decorationsShown && <CheckIcon />}
          Decorations
        </Button>
      </Tip>
      <Tip label="Clear the selection and its outline in the page">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Clear the selection"
          disabled={!canClear}
          onClick={onClear}
        >
          <NoSymbolIcon />
        </Button>
      </Tip>
      <ExpandCollapse onExpand={onExpand} onCollapse={onCollapse} />
    </span>
  </div>
);
