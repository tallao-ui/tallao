// tallao-ux: the checks that run inside the page. Injected with addInitScript; the engine
// (inspect.mjs) calls window.__ux.<check>(scopeSelector, ...) and gets plain data back.
// Every result carries the measured number, so a report line can be checked by hand.
(() => {
  const visible = (el) => {
    // the content of a closed <details> keeps a box but is not rendered (content-visibility)
    if (el.checkVisibility && !el.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true, opacityProperty: true })) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  // A short, stable path to show where an element is: tag, id or first class, nth-of-type.
  const where = (el, scope) => {
    const parts = [];
    for (let n = el; n && n !== scope && n.nodeType === 1 && parts.length < 5; n = n.parentElement) {
      let p = n.tagName.toLowerCase();
      if (n.id) p += `#${n.id}`;
      else {
        const cls = [...n.classList].find((c) => !c.startsWith("svelte-"));
        if (cls) p += `.${cls}`;
      }
      parts.unshift(p);
    }
    return parts.join(" > ");
  };

  const text = (el) => (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);

  const rgb = (value) => {
    const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(value);
    if (!m) return null;
    const a = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return { key: `${Math.round(m[1])} ${Math.round(m[2])} ${Math.round(m[3])}`, a };
  };

  // The kit's own values, read where the components live (a ThemeScope can redefine them).
  function tokens(scope) {
    const cs = getComputedStyle(scope);
    const colors = new Set(["0 0 0", "255 255 255"]);
    const radii = new Set([0]);
    const durations = new Set([0]);
    const fonts = new Set();
    const probe = document.createElement("div");
    scope.appendChild(probe);
    const names = [];
    for (let i = 0; i < cs.length; i++) if (cs[i].startsWith("--ta-")) names.push(cs[i]);
    // getComputedStyle lists custom properties in Chromium; tokens.css is the fallback list
    for (const name of names) {
      const raw = cs.getPropertyValue(name).trim();
      if (/^\d+\s+\d+\s+\d+$/.test(raw)) colors.add(raw.split(/\s+/).join(" "));
      else if (/radius/.test(name)) {
        probe.style.borderTopLeftRadius = `var(${name})`;
        radii.add(parseFloat(getComputedStyle(probe).borderTopLeftRadius));
      } else if (/duration/.test(name)) {
        const ms = raw.endsWith("ms") ? parseFloat(raw) : parseFloat(raw) * 1000;
        if (Number.isFinite(ms)) durations.add(Math.round(ms));
      } else if (/font/.test(name)) fonts.add(raw.split(",")[0].trim().replace(/["']/g, "").toLowerCase());
    }
    probe.remove();
    return { colors, radii, durations, fonts, count: names.length };
  }

  /** Values that do not come from a --ta-* token: colours, radii, fonts and durations. */
  function conformance(sel) {
    const scope = document.querySelector(sel);
    if (!scope) return { error: "scope not found" };
    const t = tokens(scope);
    const found = new Map();
    const note = (prop, value, el) => {
      const k = `${prop}: ${value}`;
      const hit = found.get(k) ?? { prop, value, count: 0, at: where(el, scope) };
      hit.count++;
      found.set(k, hit);
    };
    const els = [...scope.querySelectorAll("*")].filter(visible);
    for (const el of els) {
      const cs = getComputedStyle(el);
      const colorProps = ["color", "background-color"];
      for (const side of ["top", "right", "bottom", "left"])
        if (parseFloat(cs.getPropertyValue(`border-${side}-width`)) > 0) colorProps.push(`border-${side}-color`);
      for (const prop of colorProps) {
        const v = cs.getPropertyValue(prop);
        // color-mix() of two tokens computes to color(srgb …): derived from the kit, not a raw value
        if (v.startsWith("color(")) continue;
        const c = rgb(v);
        if (c && c.a === 0) continue;
        if (!c || !t.colors.has(c.key)) note(prop.replace(/-(top|right|bottom|left)-/, "-"), v, el);
      }
      for (const corner of ["top-left", "top-right", "bottom-right", "bottom-left"]) {
        const v = cs.getPropertyValue(`border-${corner}-radius`);
        if (v.endsWith("%")) continue; // circles and pills
        const px = parseFloat(v);
        if (px > 0 && px < 999 && ![...t.radii].some((r) => Math.abs(r - px) < 0.5)) note("border-radius", v, el);
      }
      if (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
        const first = cs.fontFamily.split(",")[0].trim().replace(/["']/g, "").toLowerCase();
        if (t.fonts.size && !t.fonts.has(first)) note("font-family", cs.fontFamily, el);
      }
      for (const prop of ["transition-duration", "animation-duration"])
        for (const part of cs.getPropertyValue(prop).split(",")) {
          const s = part.trim();
          const ms = s.endsWith("ms") ? parseFloat(s) : parseFloat(s) * 1000;
          if (ms > 0.5 && ![...t.durations].some((d) => Math.abs(d - ms) < 1)) note(prop, s, el);
        }
    }
    return { tokens: t.count, elements: els.length, offToken: [...found.values()].sort((a, b) => b.count - a.count) };
  }

  const INTERACTIVE =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [role="menuitem"], [role="option"], [role="slider"], [tabindex]:not([tabindex="-1"])';

  /** Interactive elements smaller than 44px (fingers) or 24px (WCAG 2.5.8, unless spaced out). */
  function targets(sel) {
    const scope = document.querySelector(sel);
    if (!scope) return { error: "scope not found" };
    const els = [...scope.querySelectorAll(INTERACTIVE)].filter(visible).filter((el) => !el.disabled);
    const boxes = els.map((el) => ({ el, r: el.getBoundingClientRect() }));
    const out = [];
    for (const { el, r } of boxes) {
      // a link inside running text is exempt (WCAG 2.5.8 "inline")
      if (el.tagName === "A" && el.closest("p, li") && el.closest("p, li").textContent.trim().length > text(el).length + 10) continue;
      // a native input inside its <label> takes the label's box
      const label = el.closest("label");
      const box = label && /^(INPUT)$/.test(el.tagName) ? label.getBoundingClientRect() : r;
      const w = Math.round(box.width);
      const h = Math.round(box.height);
      if (w >= 44 && h >= 44) continue;
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      let near = Infinity;
      for (const o of boxes)
        if (o.el !== el && !o.el.contains(el) && !el.contains(o.el))
          near = Math.min(near, Math.hypot(o.r.left + o.r.width / 2 - cx, o.r.top + o.r.height / 2 - cy));
      const small = w < 24 || h < 24;
      out.push({
        level: small && near < 24 ? "error" : "warn",
        at: where(el, scope),
        name: text(el),
        size: `${w}x${h}`,
        nearest: Number.isFinite(near) ? Math.round(near) : null,
      });
    }
    return { checked: els.length, small: out };
  }

  /** Content wider than the viewport (sideways scroll on a phone), outside any scroller. */
  function overflow(sel) {
    const scope = document.querySelector(sel);
    if (!scope) return { error: "scope not found" };
    const vw = document.documentElement.clientWidth;
    const out = [];
    const scrolls = (el) => {
      for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
        const o = getComputedStyle(n).overflowX;
        if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") return n.contains(scope) ? false : true;
      }
      return false;
    };
    const hits = [];
    // An invisible element (opacity 0, visibility hidden) still widens the page: when the page
    // scrolls sideways, those count too. A closed <details> or display:none has no box and does not.
    const pageScrolls = document.documentElement.scrollWidth > vw + 1;
    for (const el of scope.querySelectorAll("*")) {
      const shown = visible(el);
      if (!shown && !(pageScrolls && el.getClientRects().length && el.checkVisibility?.({ contentVisibilityAuto: true }) !== false)) continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.right > vw + 1 && !scrolls(el)) hits.push({ el, right: r.right, hidden: !shown });
    }
    // keep the outermost offenders only: a wide table, not each of its cells
    const set = new Set(hits.map((h) => h.el));
    const top = hits.filter((h) => { for (let n = h.el.parentElement; n && n !== scope; n = n.parentElement) if (set.has(n)) return false; return true; });
    for (const h of top) out.push({ at: where(h.el, scope), right: Math.round(h.right), viewport: vw, hidden: h.hidden });
    const wideCount = hits.length;
    return { page: document.documentElement.scrollWidth, viewport: vw, wide: out.slice(0, 12), total: wideCount };
  }

  /** Is there a visible focus indicator on the element that has focus now? */
  function focusState(sel) {
    const scope = document.querySelector(sel);
    const el = document.activeElement;
    if (!scope || !el || el === scope || el === document.body || !scope.contains(el)) return { inside: false };
    const cs = getComputedStyle(el);
    const outline = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 1 && (rgb(cs.outlineColor)?.a ?? 1) > 0;
    const shadow = cs.boxShadow !== "none";
    // some widgets draw the ring on a wrapper (:focus-within)
    let wrapped = false;
    for (let n = el.parentElement, i = 0; n && i < 3 && !wrapped; n = n.parentElement, i++) {
      const p = getComputedStyle(n);
      wrapped = (p.outlineStyle !== "none" && parseFloat(p.outlineWidth) >= 1) || (n.matches(":focus-within") && p.boxShadow !== "none" && p.boxShadow.includes("0px 0px 0px"));
    }
    return { inside: true, at: where(el, scope), name: text(el), ring: outline || shadow || wrapped, outline: `${cs.outlineStyle} ${cs.outlineWidth}`, shadow: cs.boxShadow.slice(0, 60) };
  }

  const STILL = /^(opacity|color|backgroundColor|borderColor|outlineColor|fill|stroke|boxShadow|filter|visibility|textShadow|caretColor)$/;

  /** Animations still running under reduced motion (the kit says everything rests). */
  function motion(sel) {
    const scope = document.querySelector(sel);
    if (!scope) return { error: "scope not found" };
    const out = [];
    for (const a of document.getAnimations()) {
      const target = a.effect?.target;
      if (!target || !scope.contains(target) || a.playState !== "running") continue;
      const timing = a.effect.getComputedTiming();
      if (timing.duration <= 50) continue;
      // fading or changing colour is not motion (WCAG 2.3.3): the kit's spinner pulses on purpose
      const props = new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k)).filter((p) => !["offset", "easing", "composite", "computedOffset"].includes(p)));
      if (props.size && [...props].every((p) => STILL.test(p))) continue;
      out.push({ at: where(target, scope), name: a.animationName ?? a.transitionProperty ?? a.id ?? "animation", ms: Math.round(timing.duration), loops: timing.iterations === Infinity });
    }
    return { running: out };
  }

  /** Text expanded by 40% (Spanish and Portuguese run longer than English): what gets cut off? */
  function expand(sel) {
    const scope = document.querySelector(sel);
    if (!scope) return { error: "scope not found" };
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    let n = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const s = node.textContent;
      if (!/[A-Za-zÀ-ÿ]{2}/.test(s) || node.parentElement?.closest("script, style, code, pre")) continue;
      const extra = Math.ceil(s.trim().length * 0.4);
      node.textContent = s.replace(/\s*$/, (end) => " " + "ñ".repeat(Math.max(1, extra - 1)) + end);
      n++;
    }
    return n;
  }

  // text for screen readers only (1px box, clipped): its overflow is the point
  const srOnly = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return (r.width <= 1 && r.height <= 1) || cs.clipPath === "inset(50%)" || cs.clip === "rect(0px, 0px, 0px, 0px)";
  };

  function clipped(sel) {
    const scope = document.querySelector(sel);
    if (!scope) return { error: "scope not found" };
    const out = [];
    for (const el of scope.querySelectorAll("*")) {
      if (!visible(el) || !el.textContent.trim() || srOnly(el)) continue;
      const cs = getComputedStyle(el);
      const hidesX = cs.overflowX === "hidden" || cs.overflowX === "clip";
      const hidesY = cs.overflowY === "hidden" || cs.overflowY === "clip";
      const ellipsis = cs.textOverflow === "ellipsis" || cs.webkitLineClamp !== "none";
      if (hidesX && el.scrollWidth > el.clientWidth + 1 && !ellipsis) out.push({ at: where(el, scope), lost: `${el.scrollWidth - el.clientWidth}px wide` });
      else if (hidesY && el.scrollHeight > el.clientHeight + 1 && !ellipsis && cs.display !== "inline") out.push({ at: where(el, scope), lost: `${el.scrollHeight - el.clientHeight}px tall` });
    }
    return out.filter((o) => !out.some((p) => p !== o && o.at.startsWith(p.at + " > "))).slice(0, 12);
  }

  window.__ux = { conformance, targets, overflow, focusState, motion, expand, clipped, INTERACTIVE };
})();
