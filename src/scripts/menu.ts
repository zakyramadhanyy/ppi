/** The header: a list under Our Brands, by mouse, touch and keyboard; a full sheet on small screens. */
export function startMenu() {
  const bar = document.querySelector<HTMLElement>(".bar")!;
  const sheet = bar.querySelector<HTMLButtonElement>(".menu-button")!;
  const triggers = [...bar.querySelectorAll<HTMLAnchorElement>("[data-panel]")];
  const small = matchMedia("(max-width: 860px)");
  let leaving = 0;

  const show = (active: HTMLElement | null) => {
    clearTimeout(leaving);
    for (const t of triggers) t.setAttribute("aria-expanded", String(t === active));
    bar.classList.toggle("open", active !== null);
  };
  const toggleSheet = (open: boolean) => {
    bar.classList.toggle("sheet", open);
    sheet.setAttribute("aria-expanded", String(open));
    sheet.textContent = (open ? sheet.dataset.close : sheet.dataset.open)!;
    show(null);
  };

  for (const trigger of triggers) {
    trigger.setAttribute("role", "button");
    trigger.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse" && !small.matches) show(trigger);
    });
    trigger.addEventListener("click", (e) => {
      // Under the mouse the list is open already, so a click goes on to the page of all brands.
      if (!small.matches && (e as PointerEvent).pointerType === "mouse") return;
      e.preventDefault();
      e.stopPropagation();
      show(trigger.getAttribute("aria-expanded") === "true" ? null : trigger);
    });
    trigger.addEventListener("keydown", (e) => {
      if (e.key !== " ") return;
      e.preventDefault();
      trigger.click();
    });
  }
  bar.addEventListener("pointerleave", () => {
    if (!small.matches) leaving = window.setTimeout(show, 180, null);
  });
  bar.addEventListener("pointerenter", () => clearTimeout(leaving));
  bar.addEventListener("focusout", (e) => {
    if (!small.matches && e.relatedTarget && !bar.contains(e.relatedTarget as Node)) show(null);
  });
  bar.addEventListener("click", (e) => {
    if ((e.target as Element).closest("a:not([data-panel])")) toggleSheet(false);
  });
  sheet.addEventListener("click", () => toggleSheet(!bar.classList.contains("sheet")));
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const active = triggers.find((t) => t.getAttribute("aria-expanded") === "true");
    const back = active ?? (bar.classList.contains("sheet") ? sheet : null);
    if (active) show(null);
    else toggleSheet(false);
    if (back && bar.contains(document.activeElement)) back.focus();
  });
  small.addEventListener("change", () => toggleSheet(false));
  show(null);
}
