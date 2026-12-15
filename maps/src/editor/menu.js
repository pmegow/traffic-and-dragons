// editor/menu.js — TOPBAR FILE MENU with nested submenus (I/O, Appearance) and left-side checkboxes for active states.
// Keyboard & pointer friendly: click opens/closes, hovering a submenu opens it cleanly, Escape or outside click closes.

export function wireMenu(root) {
  if (!root) return { close() {} };
  const trigger = root.querySelector(":scope > .menu-btn");
  const panel = root.querySelector(":scope > .menu-panel");
  const subs = [...root.querySelectorAll(".submenu")];

  function closeSubmenus(except = null) {
    for (const s of subs) {
      const keep = s === except;
      s.classList.toggle("open", keep);
      const btn = s.querySelector(":scope > .submenu-btn");
      if (btn) btn.setAttribute("aria-expanded", String(keep));
    }
  }

  function setOpen(open) {
    root.classList.toggle("open", open);
    if (trigger) trigger.setAttribute("aria-expanded", String(open));
    if (panel) panel.hidden = !open;
    if (!open) closeSubmenus();
  }

  const close = () => setOpen(false);

  if (trigger) {
    trigger.addEventListener("click", e => {
      e.stopPropagation();
      setOpen(panel.hidden);
    });
  }

  for (const s of subs) {
    const btn = s.querySelector(":scope > .submenu-btn");
    s.addEventListener("pointerenter", () => closeSubmenus(s));
    if (btn) {
      btn.addEventListener("click", e => {
        e.stopPropagation();
        closeSubmenus(s.classList.contains("open") ? null : s);
      });
    }
  }

  // Close the menu after activating a non-checkbox command item (I/O actions); keep open for checkbox toggles
  if (panel) {
    panel.addEventListener("click", e => {
      const btn = e.target.closest("button.menu-item");
      if (btn) close();
    });
  }

  document.addEventListener("pointerdown", e => {
    if (!panel.hidden && !root.contains(e.target)) close();
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !panel.hidden) {
      e.preventDefault();
      close();
      if (trigger) trigger.focus();
    }
  });

  return { close, open: () => setOpen(true) };
}
