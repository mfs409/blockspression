/**
 * Where the guide's card goes on the page: in a fixed resting place, and
 * wherever a person has dragged it, kept on the page.
 */

/** How big something is, in CSS pixels */
export interface Size {
  /** How wide it is. */
  width: number;
  /** How tall it is. */
  height: number;
}

/** Where the card goes */
export interface CardPlace {
  /** How far the card is from the left edge of the page. */
  left: number;
  /** How far the card is from the top edge of the page. */
  top: number;
}

/**
 * Where the card rests until a person drags it: against the right edge of the
 * page, halfway down. It stays there from step to step, so that the only thing
 * that moves is the ring round what a step points at.
 *
 * @param card How big the card is.
 * @param view How big the page's visible part is.
 * @param gap How much room to leave between the card and the edge of the page.
 */
export function restingPlace(card: Size, view: Size, gap: number): CardPlace {
  return keepOnPage({ left: view.width - card.width - gap, top: (view.height - card.height) / 2 }, card, view, gap);
}

/**
 * Keep a card or a button that a person moved on the page, such as after the
 * window got smaller.
 *
 * @param place Where it is.
 * @param size How big it is.
 * @param view How big the page's visible part is.
 * @param gap The room to keep between it and the page's edge.
 * @returns The nearest place that is all on the page, or the top left corner when it does not fit.
 */
export function keepOnPage(place: CardPlace, size: Size, view: Size, gap: number): CardPlace {
  const clamp = (v: number, room: number) => Math.max(gap, Math.min(v, room - gap));
  return { left: clamp(place.left, view.width - size.width), top: clamp(place.top, view.height - size.height) };
}
