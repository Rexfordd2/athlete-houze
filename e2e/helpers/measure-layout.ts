/**
 * Honest layout measurement, shared by the accessibility specs and
 * `scripts/measure-overflow.ts`.
 *
 * `body { overflow-x: hidden }` in `globals.css`, plus the `overflow-x-hidden`
 * wrappers the mobile-safety QA checks require, mean
 * `documentElement.scrollWidth` reads clean whether or not something is
 * actually clipped. A document-level scroll check therefore cannot tell a page
 * that lays out from a page that hides its mistakes. This walks the rendered
 * boxes instead and reports what really extends past the viewport, ignoring
 * deliberate scroll containers and the rows they exist to carry, alongside
 * interactive controls below the 44px target size.
 */
import type { Page } from "@playwright/test";

export interface LayoutOffender {
  label: string;
  detail: string;
}

export interface LayoutMeasurement {
  /** Boxes visibly extending past the viewport, ignoring the document clip. */
  overflow: LayoutOffender[];
  /** Standalone controls shorter than 44px. */
  targets: LayoutOffender[];
  /** Controls a scoped `overflow: hidden` ancestor has cut out of view. */
  clipped: LayoutOffender[];
  /** What a document-level check would have reported, for comparison. */
  docOverflow: number;
}

/*
 * Kept as source text rather than a closure on purpose. Both callers run
 * through transpilers that rewrite named functions through a `__name` helper
 * which does not exist in the page, so a normal callback throws on the first
 * evaluate.
 */
const MEASURE_SCRIPT = `(() => {
  function describe(el) {
    var tag = el.tagName.toLowerCase();
    var id = el.id ? "#" + el.id : "";
    var cls = typeof el.className === "string" && el.className
      ? "." + el.className.trim().split(/\\s+/).slice(0, 4).join(".")
      : "";
    var text = (el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 40);
    return (tag + id + cls + (text ? ' "' + text + '"' : "")).slice(0, 180);
  }

  function insideScroller(el) {
    var node = el.parentElement;
    while (node && node !== document.body) {
      if (/(auto|scroll)/.test(getComputedStyle(node).overflowX)) return true;
      node = node.parentElement;
    }
    return false;
  }

  function offscreenUntilFocused(el) {
    var node = el;
    while (node && node !== document.body) {
      if (node.classList && node.classList.contains("sr-only")) return true;
      node = node.parentElement;
    }
    return false;
  }

  /*
   * What is left of a box after every scoped \`overflow: hidden\` ancestor has
   * cut into it. \`body\` and \`html\` are deliberately not walked: a
   * document-wide clip is the thing being worked around, while a clip on a
   * carousel or a rounded panel is a design decision that genuinely hides the
   * overhang from the viewer.
   */
  function visibleBox(el) {
    var box = el.getBoundingClientRect();
    var left = box.left;
    var right = box.right;
    var top = box.top;
    var bottom = box.bottom;
    var node = el.parentElement;
    while (node && node !== document.body && node !== document.documentElement) {
      var style = getComputedStyle(node);
      if (/(hidden|clip)/.test(style.overflowX) || /(hidden|clip)/.test(style.overflowY)) {
        var clip = node.getBoundingClientRect();
        if (/(hidden|clip)/.test(style.overflowX)) {
          left = Math.max(left, clip.left);
          right = Math.min(right, clip.right);
        }
        if (/(hidden|clip)/.test(style.overflowY)) {
          top = Math.max(top, clip.top);
          bottom = Math.min(bottom, clip.bottom);
        }
      }
      node = node.parentElement;
    }
    return { left: left, right: right, top: top, bottom: bottom };
  }

  var viewport = document.documentElement.clientWidth;
  var overflow = [];
  var seen = new Set();

  var all = document.querySelectorAll("body *");
  for (var i = 0; i < all.length; i += 1) {
    var el = all[i];
    var style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") continue;
    // A scroll container is a deliberate choice, not a clipped control, and so
    // is the wide row a scroll container exists to carry.
    if (/(auto|scroll)/.test(style.overflowX)) continue;
    if (insideScroller(el)) continue;

    var box = visibleBox(el);
    if (box.right - box.left <= 0 || box.bottom - box.top <= 0) continue;
    // Ignore anything positioned off-canvas on purpose (screen-reader text).
    if (box.right <= 0) continue;

    var past = Math.round(box.right - viewport);
    if (past <= 1) continue;

    // Report the outermost offender only; a clipped child of a clipped parent
    // is the same defect reported twice.
    var ancestor = el.parentElement;
    var nested = false;
    while (ancestor) {
      if (seen.has(ancestor)) { nested = true; break; }
      ancestor = ancestor.parentElement;
    }
    seen.add(el);
    if (nested) continue;

    overflow.push({ label: describe(el), detail: past + "px past the viewport" });
  }

  var targets = [];
  var clipped = [];
  var controls = document.querySelectorAll(
    "a[href], button, select, input:not([type=hidden]), textarea, summary, [role=button]"
  );
  for (var j = 0; j < controls.length; j += 1) {
    var control = controls[j];
    var controlStyle = getComputedStyle(control);
    if (controlStyle.display === "none" || controlStyle.visibility === "hidden") continue;
    // A skip link is deliberately 1px tall and off-canvas until it is focused.
    if (offscreenUntilFocused(control)) continue;
    var controlBox = control.getBoundingClientRect();
    if (controlBox.width === 0 && controlBox.height === 0) continue;

    /*
     * A control a clip has cut away is the defect \`overflow-x-hidden\` gets
     * used to paper over, so it is reported separately from a control that is
     * simply too small. A control inside a scroll container is exempt: it is
     * off screen because the strip has not been scrolled to it, which is what
     * the strip is for.
     */
    if (insideScroller(control)) continue;
    var controlVisible = visibleBox(control);
    var visibleWidth = controlVisible.right - controlVisible.left;
    var visibleHeight = controlVisible.bottom - controlVisible.top;
    if (visibleWidth < controlBox.width - 1 || visibleHeight < controlBox.height - 1) {
      clipped.push({
        label: describe(control),
        detail:
          Math.round(controlBox.width) + "x" + Math.round(controlBox.height) +
          " reduced to " + Math.max(0, Math.round(visibleWidth)) + "x" +
          Math.max(0, Math.round(visibleHeight)),
      });
      continue;
    }

    // WCAG 2.5.8 exempts a link inside a sentence of text.
    if (controlStyle.display === "inline" && control.tagName === "A") continue;
    if (controlBox.height >= 43.5) continue;
    targets.push({
      label: describe(control),
      detail: Math.round(controlBox.height) + "px tall",
    });
  }

  var doc = document.documentElement;
  return {
    overflow: overflow,
    targets: targets,
    clipped: clipped,
    docOverflow: doc.scrollWidth - doc.clientWidth,
  };
})()`;

export async function measureLayout(page: Page): Promise<LayoutMeasurement> {
  return page.evaluate(MEASURE_SCRIPT) as Promise<LayoutMeasurement>;
}

export function formatOffenders(
  kind: string,
  offenders: readonly LayoutOffender[],
): string[] {
  return offenders.map((item) => `${kind}: ${item.detail} — ${item.label}`);
}
