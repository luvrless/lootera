"use client";
import { useEffect } from "react";
/** Opens every <select> on the site as our own list instead of the operating system's. The real select stays in place,
 *  so forms, labels, keyboard focus and validation keep working, and browsers without popovers fall back to the built-in list. */
export function SelectMenus() {
  useEffect(() => {
    if (!("popover" in HTMLElement.prototype)) return;
    let close: (() => void) | null = null, touchY = 0;
    const target = (e: Event) => { const s = (e.target as Element | null)?.closest?.("select"); return s && !s.multiple && !s.disabled ? s : null; };
    const open = (sel: HTMLSelectElement) => {
      close?.();
      const list = document.createElement("div"), items: HTMLElement[] = []; let done = false;
      list.popover = "manual"; list.className = "select-list"; list.tabIndex = -1; list.setAttribute("role", "listbox"); list.setAttribute("aria-label", sel.labels?.[0]?.textContent?.slice(0, 80) || sel.getAttribute("aria-label") || "Options");
      const end = (focus: boolean) => { if (done) return; done = true; close = null; list.remove(); sel.removeAttribute("data-open"); removeEventListener("resize", away); removeEventListener("pointerdown", outside, true); removeEventListener("scroll", scrolled, true); if (focus) sel.focus({ preventScroll: true }); };
      const outside = (e: Event) => { if (!list.contains(e.target as Node) && e.target !== sel) end(false); };
      const away = () => end(false), scrolled = (e: Event) => { if (e.target !== list) end(false); };
      const pick = (o: HTMLOptionElement) => { const changed = sel.value !== o.value; end(true); if (changed) { sel.value = o.value; sel.dispatchEvent(new Event("input", { bubbles: true })); sel.dispatchEvent(new Event("change", { bubbles: true })); } };
      let group: Element | null = null;
      for (const o of sel.options) {
        if (o.hidden || (o.disabled && !o.value)) continue;
        const g = o.parentElement instanceof HTMLOptGroupElement ? o.parentElement : null;
        if (g && g !== group) { const h = document.createElement("p"); h.className = "select-group"; h.textContent = g.label; list.append(h); }
        group = g;
        const b = document.createElement("button"); b.type = "button"; b.className = "select-item"; b.textContent = o.label; b.setAttribute("role", "option"); b.setAttribute("aria-selected", String(o.selected)); b.disabled = o.disabled; b.tabIndex = -1;
        b.addEventListener("click", () => pick(o)); b.addEventListener("pointermove", () => { if (document.activeElement !== b) b.focus({ preventScroll: true }); }); list.append(b); if (!o.disabled) items.push(b);
      }
      if (!items.length) return;
      let typed = "", timer = 0;
      list.addEventListener("keydown", (e) => {
        const i = items.indexOf(document.activeElement as HTMLElement), go = (n: number) => { e.preventDefault(); items[Math.max(0, Math.min(items.length - 1, n))].focus(); };
        if (e.key === "ArrowDown") go(i + 1); else if (e.key === "ArrowUp") go(i - 1); else if (e.key === "Home") go(0); else if (e.key === "End") go(items.length - 1);
        else if (e.key === "Tab") { e.preventDefault(); end(true); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(true); }
        else if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey) { typed += e.key.toLowerCase(); clearTimeout(timer); timer = window.setTimeout(() => { typed = ""; }, 700); items.find((x) => x.textContent!.toLowerCase().startsWith(typed))?.focus(); }
      });
      // Inside a window the list has to live in that window, because everything outside it is blocked.
      (sel.closest("dialog") ?? document.body).append(list);
      const r = sel.getBoundingClientRect(), below = innerHeight - r.bottom - 14, above = r.top - 14, up = below < 220 && above > below, w = Math.min(Math.max(r.width, 180), innerWidth - 16);
      list.style.width = `${w}px`; list.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`; list.style.maxHeight = `${Math.min(320, up ? above : below)}px`;
      if (up) list.style.bottom = `${innerHeight - r.top + 6}px`; else list.style.top = `${r.bottom + 6}px`;
      list.showPopover(); sel.setAttribute("data-open", ""); close = () => end(false);
      const now = items.find((x) => x.getAttribute("aria-selected") === "true") ?? items[0]; now.focus({ preventScroll: true }); list.scrollTop = now.offsetTop - list.clientHeight / 2 + now.offsetHeight / 2;
      addEventListener("resize", away); addEventListener("pointerdown", outside, true); addEventListener("scroll", scrolled, true);
    };
    const toggle = (s: HTMLSelectElement) => (s.hasAttribute("data-open") ? close?.() : open(s));
    const down = (e: MouseEvent) => { const s = target(e); if (s && e.button === 0) { e.preventDefault(); toggle(s); } };
    const start = (e: TouchEvent) => { touchY = e.touches[0]?.clientY ?? 0; };
    const tap = (e: TouchEvent) => { const s = target(e); if (s && Math.abs((e.changedTouches[0]?.clientY ?? 0) - touchY) < 10) { e.preventDefault(); toggle(s); } };
    const key = (e: KeyboardEvent) => { const s = target(e); if (s && (e.key === " " || e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "F4")) { e.preventDefault(); open(s); } };
    document.addEventListener("mousedown", down); document.addEventListener("touchstart", start, { passive: true }); document.addEventListener("touchend", tap, { passive: false }); document.addEventListener("keydown", key);
    return () => { close?.(); document.removeEventListener("mousedown", down); document.removeEventListener("touchstart", start); document.removeEventListener("touchend", tap); document.removeEventListener("keydown", key); };
  }, []);
  return null;
}
