import { useCallback, useRef, type RefObject } from "react";
import { ROW } from "./log-rows.tsx";

/**
 * New rows followed while the list is scrolled to the bottom and in chronological order.
 * `followRows`: a ref callback on the rows, new per row count, so React calls it once they're
 * committed. `track`: watches the list's scrolls; returns its undo.
 */
export const useFollow = (
  listRef: RefObject<HTMLDivElement | null>,
  rowCount: number,
  chronological: boolean
) => {
  const atBottom = useRef(true);
  // Where following scrolled to: its scroll event may come after more rows, and isn't the user's.
  const followedTo = useRef(-1);
  const followRows = useCallback(
    (element: HTMLDivElement | null) => {
      const list = listRef.current;
      if (!element || !list || !atBottom.current || !rowCount || !chronological) return;
      list.scrollTop = list.scrollHeight;
      followedTo.current = list.scrollTop;
    },
    [listRef, rowCount, chronological]
  );
  // Stable: the list's ref callback uses it.
  const track = useCallback((element: HTMLElement) => {
    const onScroll = () => {
      if (element.scrollTop == followedTo.current) return;
      atBottom.current = element.scrollTop + element.clientHeight >= element.scrollHeight - ROW;
    };
    element.addEventListener("scroll", onScroll, { passive: true });
    return () => element.removeEventListener("scroll", onScroll);
  }, []);
  return { followRows, track };
};
