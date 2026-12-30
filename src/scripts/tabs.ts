/** Pictures that share one place, with a row of names below. They change by themselves until the visitor chooses. */
const REST = 6000;

export function startTabs() {
  const moving = document.documentElement.classList.contains("live");
  for (const box of document.querySelectorAll<HTMLElement>(".tabs")) {
    const names = [...box.querySelectorAll<HTMLButtonElement>("[role=tab]")];
    const panels = [...box.querySelectorAll<HTMLElement>("[role=tabpanel]")];
    let shown = 0;
    let timer = 0;
    let own = false;
    const show = (i: number) => {
      shown = (i + names.length) % names.length;
      names.forEach((n, k) => {
        n.setAttribute("aria-selected", String(k === shown));
        n.tabIndex = k === shown ? 0 : -1;
      });
      panels.forEach((p, k) => {
        p.classList.toggle("on", k === shown);
        p.inert = k !== shown;
      });
    };
    const stop = () => {
      own = true;
      clearTimeout(timer);
      box.classList.remove("running");
    };
    const next = () => {
      show(shown + 1);
      timer = window.setTimeout(next, REST);
    };
    names.forEach((n, i) => {
      n.addEventListener("click", () => {
        stop();
        show(i);
      });
      n.addEventListener("keydown", (e) => {
        const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        stop();
        show(i + step);
        names[shown]!.focus();
      });
    });
    show(0);
    if (!moving) continue;
    box.addEventListener("focusin", stop);
    new IntersectionObserver(([seen]) => {
      clearTimeout(timer);
      const run = seen!.isIntersecting && !own;
      box.classList.toggle("running", run);
      if (run) timer = window.setTimeout(next, REST);
    }, { threshold: 0.5 }).observe(box);
  }
}
