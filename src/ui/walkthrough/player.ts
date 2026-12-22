/**
 * Plays a walkthrough over a page: a card with the guide's words and the
 * buttons Back, Next and Close, and a ring round what the step points at. The
 * card and the ring sit above the page and let every touch through except the
 * card's own, so the student can do the step while the guide waits. The card
 * rests at the edge of the page and does not follow the ring, and it can be
 * dragged out of the way. Close folds the guide into a small button that
 * stays where the card was, and pressing it brings the guide back at the same
 * step. The ring follows the target when the window is resized, the page
 * scrolls or the page changes, and the page can say that something it drew has
 * moved. When a person presses what a step points at, the guide goes on to the
 * next step. The layer the guide is on is the custom property
 * `--walkthrough-layer` (default 2000), so that a page can keep its own
 * messages above it.
 */
import { type PageRect, el } from "../dom";
import { type CardPlace, keepOnPage, restingPlace } from "./placement";
import type { GuideLook, WalkthroughScript } from "./script";

/** What the player needs from the page it plays over */
export interface WalkthroughHost {
  /**
   * Where something is on the page right now.
   *
   * @param target The name a step points at.
   * @returns Undefined when it is not on the page (a closed palette, say), and then the guide just talks.
   */
  locate(target: string): PageRect | undefined;
  /**
   * A step that points at something has begun: bring it into sight if the page
   * has to scroll or open something for that. Called once for each step, and
   * not again when the person moves the card or the window changes.
   *
   * @param target The name the step points at.
   */
  reveal?(target: string): void;
}

/** The room left between the card and what it points at, and between the card and the page's edge, in CSS pixels */
const GAP = 12;

/** The width of the card, in CSS pixels, if the page is wide enough */
const CARD_WIDTH = 320;

/** The size of the least a finger can hit, in CSS pixels */
const TOUCH = 44;

/** How far a press may move and still be a press and not a drag, in CSS pixels */
const DRAG_SLOP = 6;

/** The player of one walkthrough. It starts on the first step, and `dispose` takes it off the page. */
export class WalkthroughPlayer {
  /** The layer over the page that holds the card and the ring. */
  private readonly root = el("div", "position:fixed;inset:0;z-index:var(--walkthrough-layer,2000);pointer-events:none");
  /** The ring round what is pointed at. */
  private readonly ring = el("div", "position:fixed;box-sizing:border-box;border:3px solid var(--focus);border-radius:8px;box-shadow:0 0 0 2px var(--chip-text);pointer-events:none;display:none");
  /** The card. */
  private readonly card = el("div", `position:fixed;box-sizing:border-box;width:min(${CARD_WIDTH}px,calc(100vw - ${2 * GAP}px));padding:12px;border-radius:10px;background:var(--chip);color:var(--chip-text);box-shadow:0 4px 18px #0006;pointer-events:auto;font:16px/1.4 system-ui,sans-serif`);
  /** What is left of the guide when it is folded up: a button that brings it back. */
  private readonly tab = this.button("Guide");
  /** The picture on the button, when the guide has one. */
  private readonly tabPicture = el("img", "display:none");
  /** Where the person dragged the card or the button to, if they did, which is then kept instead of the place that suits the step. */
  private moved: CardPlace | undefined;
  /** Is the guide folded up into the button? */
  private folded = false;
  /** The guide's picture, when it has one. */
  private readonly picture = el("img", "flex:none;align-self:flex-start");
  /** The guide's name and the place in the walkthrough. */
  private readonly heading = el("div", "font-size:13px;opacity:.75;margin-bottom:4px");
  /** The words of the step, which a screen reader reads out when they change. */
  private readonly words = el("p", "margin:0 0 10px");
  /** Goes back a step. */
  private readonly back = this.button("Back");
  /** Goes on a step, and on the last step finishes. */
  private readonly next = this.button("Next");
  /** Which step is shown, counting from zero. */
  private index = 0;
  /** Tells the player that something changed on the page, for the ring to follow. */
  private readonly watcher: MutationObserver;
  /** Is a redraw already waiting for the next frame? */
  private waiting = false;
  /** Has the player been taken off the page? */
  private disposed = false;
  /** Did the press that is down now begin on what the step points at? */
  private pressedTarget = false;
  /** A press began: was it on what the step points at, and not on the guide? */
  private readonly onDown = (e: PointerEvent) => {
    this.pressedTarget = !this.folded && !this.root.contains(e.target as Node) && this.isOnTarget(e.clientX, e.clientY);
  };
  /** A press ended: if it began on the target, whether it ended there or a block was dragged from it, go on. */
  private readonly onUp = () => {
    if (!this.pressedTarget) return;
    this.pressedTarget = false;
    this.advanceSoon();
  };
  /** A press with the keyboard (a click that no pointer made) on the target: go on. */
  private readonly onKey = (e: MouseEvent) => {
    if (e.detail !== 0 || this.folded || !(e.target instanceof Element) || this.root.contains(e.target)) return;
    const box = e.target.getBoundingClientRect();
    if (this.isOnTarget(box.left + box.width / 2, box.top + box.height / 2)) this.advanceSoon();
  };
  /** The redraw that the page's own events ask for, kept so that it can be removed. */
  private readonly onChange = () => this.refresh();

  /**
   * Put the guide on the page, at the first step.
   *
   * @param script What to say.
   * @param host The page, which says where things are.
   * @param parent What to put the guide in (default: the page's body).
   */
  constructor(
    private readonly script: WalkthroughScript,
    private readonly host: WalkthroughHost,
    parent: HTMLElement = document.body,
  ) {
    this.root.setAttribute("role", "region");
    this.root.setAttribute("aria-label", script.title);
    const close = this.button("Close", true);
    close.onclick = () => this.fold(false);
    this.back.onclick = () => this.go(this.index - 1);
    this.next.onclick = () => (this.index >= this.script.steps.length - 1 ? this.fold(true) : this.go(this.index + 1));
    this.card.title = "Drag to move";
    this.card.style.touchAction = "none";
    this.card.style.cursor = "grab";
    this.card.style.userSelect = "none";
    this.card.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.fold(false);
    });
    this.dragging(this.card, this.card, () => {}, (e) => e.target instanceof HTMLButtonElement);
    this.tab.setAttribute("aria-label", `Show the guide: ${script.title}`);
    this.tab.style.cssText += ";position:fixed;display:none;pointer-events:auto;touch-action:none;gap:10px;align-items:center;padding:4px 14px;box-shadow:0 4px 18px #0006;background:var(--chip);color:var(--chip-text);border-color:var(--accent)";
    this.tab.prepend(this.tabPicture);
    this.dragging(this.tab, this.tab, () => this.unfold());
    // a key press on the button (a press with a pointer is handled above, where it is told from a drag)
    this.tab.addEventListener("click", (e) => e.detail === 0 && this.unfold());
    this.words.setAttribute("role", "status");
    const buttons = el("div", "display:flex;gap:8px;justify-content:flex-end");
    buttons.append(close, this.back, this.next);
    const text = el("div", "flex:1;min-width:0");
    text.append(this.heading, this.words, buttons);
    this.card.style.display = "flex";
    this.card.style.gap = "10px";
    this.card.append(this.picture, text);
    this.root.append(this.ring, this.card, this.tab);
    parent.append(this.root);
    window.addEventListener("resize", this.onChange);
    window.addEventListener("scroll", this.onChange, true);
    document.addEventListener("pointerdown", this.onDown, true);
    document.addEventListener("pointerup", this.onUp, true);
    document.addEventListener("click", this.onKey, true);
    this.watcher = new MutationObserver((records) => {
      // the player's own changes must not ask for another redraw
      if (records.some((r) => !this.root.contains(r.target))) this.schedule();
    });
    this.watcher.observe(document.body, { subtree: true, childList: true, attributes: true });
    this.show();
  }

  /** Which step is shown, counting from zero. */
  get step(): number {
    return this.index;
  }

  /**
   * Go to a step. A step that does not exist is ignored.
   *
   * @param index The step, counting from zero.
   */
  go(index: number) {
    if (index < 0 || index >= this.script.steps.length) return;
    this.index = index;
    this.show();
  }

  /** Put the ring and the card where they belong now, such as after the page drew something in a new place. */
  refresh() {
    if (this.disposed) return;
    const view = { width: window.innerWidth, height: window.innerHeight };
    if (this.folded) {
      this.ring.style.display = "none";
      this.put(this.tab, this.moved ?? { left: view.width, top: view.height }, view);
      return;
    }
    const step = this.script.steps[this.index];
    const target = step.point === undefined ? undefined : this.host.locate(step.point);
    const visible = target !== undefined && target.width > 0 && target.height > 0;
    const wasShown = this.ring.style.display === "block";
    this.ring.style.display = visible ? "block" : "none";
    if (visible && !wasShown) this.pulse();
    if (visible) {
      const pad = 4;
      this.ring.style.left = `${target.left - pad}px`;
      this.ring.style.top = `${target.top - pad}px`;
      this.ring.style.width = `${target.width + 2 * pad}px`;
      this.ring.style.height = `${target.height + 2 * pad}px`;
    }
    const size = { width: this.card.offsetWidth, height: this.card.offsetHeight };
    this.put(this.card, this.moved ?? restingPlace(size, view, GAP), view);
  }

  /**
   * Is a point on what the current step points at?
   *
   * @param x Across the page, in CSS pixels.
   * @param y Down the page, in CSS pixels.
   */
  private isOnTarget(x: number, y: number): boolean {
    const step = this.script.steps[this.index];
    if (step.point === undefined || step.advance === false) return false;
    const r = this.host.locate(step.point);
    return r !== undefined && x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height;
  }

  /** Go on to the next step once the page has handled the press, so that what the press opened is there to be pointed at. Does nothing on the last step. */
  private advanceSoon() {
    const from = this.index;
    setTimeout(() => {
      if (!this.disposed && !this.folded && this.index === from) this.go(from + 1);
    }, 0);
  }

  /** Make the ring swell and glow without stopping, to draw the eye, unless the person asked for less motion. */
  private pulse() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !this.ring.animate) return;
    this.ring.getAnimations().forEach((a) => a.cancel());
    this.ring.animate(
      [
        { transform: "scale(1)", boxShadow: "0 0 0 2px var(--chip-text), 0 0 0 0 var(--focus)" },
        { transform: "scale(1.1)", boxShadow: "0 0 0 2px var(--chip-text), 0 0 14px 6px var(--focus)" },
        { transform: "scale(1)", boxShadow: "0 0 0 2px var(--chip-text), 0 0 0 0 var(--focus)" },
      ],
      { duration: 1100, iterations: Infinity, easing: "ease-in-out" },
    );
  }

  /** Take the guide off the page. It can not be used afterwards. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.watcher.disconnect();
    window.removeEventListener("resize", this.onChange);
    window.removeEventListener("scroll", this.onChange, true);
    document.removeEventListener("pointerdown", this.onDown, true);
    document.removeEventListener("pointerup", this.onUp, true);
    document.removeEventListener("click", this.onKey, true);
    this.root.remove();
  }

  /** Show the current step's words, buttons and look, then place them. */
  private show() {
    const step = this.script.steps[this.index];
    if (step.point !== undefined) this.host.reveal?.(step.point);
    const look: GuideLook | undefined = (step.speaker === undefined ? undefined : this.script.guides[step.speaker]) ?? this.script.guides.default;
    this.picture.style.display = look?.image ? "block" : "none";
    if (look?.image) {
      this.picture.src = look.image;
      this.picture.alt = "";
      this.picture.style.width = `${look.width ?? 64}px`;
      this.picture.style.height = `${look.height ?? 64}px`;
      this.picture.style.imageRendering = look.pixelated ? "pixelated" : "auto";
    }
    this.tabPicture.style.display = look?.image ? "block" : "none";
    if (look?.image) {
      this.tabPicture.src = look.image;
      this.tabPicture.alt = "";
      this.tabPicture.style.width = `${(look.width ?? 64) / 2}px`;
      this.tabPicture.style.height = `${(look.height ?? 64) / 2}px`;
      this.tabPicture.style.imageRendering = look.pixelated ? "pixelated" : "auto";
    }
    const place = `Step ${this.index + 1} of ${this.script.steps.length}`;
    this.heading.textContent = look ? `${look.name}, ${place.toLowerCase()}` : place;
    this.words.textContent = step.say;
    this.back.disabled = this.index === 0;
    this.back.style.opacity = this.back.disabled ? ".4" : "1";
    this.next.textContent = this.index === this.script.steps.length - 1 ? "Done" : "Next";
    this.refresh();
  }

  /** Redraw at the next frame, once, however many changes ask for it. */
  private schedule() {
    if (this.waiting || this.disposed) return;
    this.waiting = true;
    requestAnimationFrame(() => {
      this.waiting = false;
      this.refresh();
    });
  }

  /**
   * Fold the guide up into its button, where the card was. After the last step
   * the guide starts again from the first one when it is brought back.
   *
   * @param finished Whether the last step was done.
   */
  private fold(finished: boolean) {
    const at = this.card.getBoundingClientRect();
    this.moved ??= { left: at.left, top: at.top };
    this.folded = true;
    if (finished) this.index = 0;
    this.card.style.display = "none";
    this.tab.style.display = "flex";
    this.tab.textContent = finished ? "Again" : "Guide";
    this.tab.prepend(this.tabPicture);
    this.show();
    this.tab.focus();
  }

  /** Bring the guide back from its button, at the step it was left on. */
  private unfold() {
    this.folded = false;
    this.tab.style.display = "none";
    this.card.style.display = "flex";
    this.show();
    this.next.focus();
  }

  /**
   * Put the card or the button at a place, kept on the page.
   *
   * @param element The card or the button.
   * @param place Where to put it.
   * @param view How big the page's visible part is.
   */
  private put(element: HTMLElement, place: CardPlace, view: { width: number; height: number }) {
    const at = keepOnPage(place, { width: element.offsetWidth, height: element.offsetHeight }, view, GAP);
    element.style.left = `${at.left}px`;
    element.style.top = `${at.top}px`;
  }

  /**
   * Let an element be dragged by a pointer, and pressed when the pointer
   * hardly moves. What it is dragged to is kept as where the guide goes.
   *
   * @param handle What the pointer presses on.
   * @param moves What moves with it.
   * @param pressed What to do when it is pressed and not dragged (default: nothing).
   * @param skip Says whether a press is not for dragging, such as one on a button inside the card (default: none are).
   */
  private dragging(handle: HTMLElement, moves: HTMLElement, pressed?: () => void, skip: (e: PointerEvent) => boolean = () => false) {
    handle.addEventListener("pointerdown", (down) => {
      if (down.button !== 0 || skip(down)) return;
      const start = moves.getBoundingClientRect();
      let dragged = false;
      handle.setPointerCapture(down.pointerId);
      const move = (e: PointerEvent) => {
        if (!dragged && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < DRAG_SLOP) return;
        dragged = true;
        this.moved = { left: start.left + e.clientX - down.clientX, top: start.top + e.clientY - down.clientY };
        this.refresh();
      };
      const end = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", end);
        handle.removeEventListener("pointercancel", end);
        if (!dragged) pressed?.();
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", end);
      handle.addEventListener("pointercancel", end);
    });
  }

  /**
   * A button for the card, big enough for a finger.
   *
   * @param label What it says.
   * @param quiet Whether it is a quiet button, with no fill, for what is not the main thing to do (default: no).
   */
  private button(label: string, quiet = false): HTMLButtonElement {
    const b = el("button", `min-height:${TOUCH}px;min-width:${TOUCH}px;padding:0 14px;border-radius:8px;border:1px solid ${quiet ? "var(--block-chip-line)" : "var(--accent)"};background:${quiet ? "none" : "var(--accent)"};color:${quiet ? "var(--chip-text)" : "var(--block-words)"};font:inherit;cursor:pointer`, label);
    b.type = "button";
    return b;
  }
}
