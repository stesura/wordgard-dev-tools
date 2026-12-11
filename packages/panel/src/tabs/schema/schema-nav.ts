import type { KeyboardEvent } from "react";
import { scrollInto } from "#lib/dom.ts";
import { listMove } from "#lib/tree.ts";

/** Scrolls to a card, below its section's sticky bar, and all of it when it fits. */
export const scrollToCard = (container: HTMLElement, card: Element) => {
  const heading = card.closest("[data-list]")?.querySelector("[data-heading]");
  const inset = heading instanceof HTMLElement ? heading.offsetHeight : 0;
  scrollInto(container, card, inset);
  const view = container.getBoundingClientRect();
  const shown = card.getBoundingClientRect();
  const below = shown.bottom - view.bottom;
  if (below > 0) container.scrollTop += Math.min(below + 8, shown.top - view.top - inset);
};

/** The card an event's target is in, by its `data-type`. */
export const cardOf = (target: EventTarget) =>
  target instanceof Element ? target.closest("[data-type]")?.getAttribute("data-type") : null;

const focus = (event: KeyboardEvent, element: HTMLElement) => {
  event.preventDefault();
  element.focus({ preventScroll: true });
};

/**
 * Up and Down (Home, End) move between the cards, across the sections, from a card or anything in
 * it; Right and Left move through a card: the card, then its links and tags. Enter on a card shows
 * its JSON. Escape anywhere in the list closes the JSON (not a popup's, which bubbles here
 * through React).
 */
export const onCardKey = (
  event: KeyboardEvent<HTMLElement>,
  {
    paneOpen,
    closePane,
    showJSON,
  }: {
    paneOpen: boolean;
    closePane: () => void;
    showJSON: (card: string) => void;
  }
) => {
  const current = event.target;
  if (!(current instanceof HTMLElement) || !event.currentTarget.contains(current)) return;
  if (event.key == "Escape" && paneOpen) {
    event.preventDefault();
    closePane();
    return;
  }
  const card = current.closest("[data-type]");
  if (!(card instanceof HTMLElement)) return;
  if (event.key == "Enter" && current == card) {
    event.preventDefault();
    showJSON(card.getAttribute("data-type") ?? "");
    return;
  }
  if (event.key == "ArrowRight" || event.key == "ArrowLeft") {
    const items = [card, ...card.querySelectorAll("[data-card-item]")].filter(
      (item) => item instanceof HTMLElement
    );
    const next = items[items.indexOf(current) + (event.key == "ArrowRight" ? 1 : -1)];
    if (next) focus(event, next);
    return;
  }
  const cards = [...event.currentTarget.querySelectorAll("[data-type]")].filter(
    (other) => other instanceof HTMLElement
  );
  const next = cards[listMove(event.key, cards.indexOf(card), cards.length) ?? -1];
  if (!next) return;
  focus(event, next);
  scrollToCard(event.currentTarget, next);
};
