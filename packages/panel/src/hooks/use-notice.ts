import { useCallback, useRef, useState } from "react";
import { CLOSING_MS, type Notice } from "#components/notice-bar";

/**
 * A tab's notice: shown until closed or replaced. Its close eases out on a timer, not
 * transitionend: that doesn't fire with reduced motion. `onClose`: where focus goes, the button it
 * was on going.
 */
export const useNotice = (onClose: () => void) => {
  const [notice, setNotice] = useState<Notice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const notify = (next: Notice) => {
    clearTimeout(timer.current);
    setNotice(next);
  };
  const close = () => {
    clearTimeout(timer.current);
    setNotice((shown) => shown && { ...shown, closing: true });
    timer.current = setTimeout(() => setNotice(null), CLOSING_MS);
    onClose();
  };
  // At once. Stable: ref callbacks use it.
  const clear = useCallback(() => {
    clearTimeout(timer.current);
    setNotice(null);
  }, []);
  return { notice, notify, close, clear };
};
