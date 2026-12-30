import { invite } from "../content/sections";

/** The parts that work without the 3D watch: the row of parts, the menu of the specifications, the clocks of the world and the form. */
export function startReading() {
  const slides = document.querySelector<HTMLElement>(".slides");
  if (slides) {
    const buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-slide]")];
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const ends = () => {
      const left = slides.scrollLeft;
      buttons[0]!.disabled = left < 2;
      buttons[1]!.disabled = left > slides.scrollWidth - slides.clientWidth - 2;
    };
    for (const b of buttons) {
      b.addEventListener("click", () => slides.scrollBy({ left: Number(b.dataset.slide) * slides.clientWidth * 0.8, behavior: calm.matches ? "auto" : "smooth" }));
    }
    slides.addEventListener("scroll", ends, { passive: true });
    window.addEventListener("resize", ends);
    ends();
  }

  // The menu beside the specifications marks the group that is being read.
  const marks = [...document.querySelectorAll<HTMLAnchorElement>(".spec-menu a")];
  const reading = new IntersectionObserver((seen) => {
    const now = seen.find((s) => s.isIntersecting)?.target.id;
    if (!now) return;
    for (const m of marks) {
      if (m.hash === `#${now}`) m.setAttribute("aria-current", "true");
      else m.removeAttribute("aria-current");
    }
  }, { rootMargin: "-30% 0px -69% 0px" });
  for (const group of document.querySelectorAll(".spec-group")) reading.observe(group);

  const clocks = [...document.querySelectorAll<HTMLElement>("[data-zone]")].map((el) => {
    const zone = el.dataset.zone!;
    return {
      el, time: el.querySelector("time")!, small: el.querySelector("small")!,
      hours: new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" }),
      offset: new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" }),
    };
  });
  const tell = () => {
    const now = new Date();
    for (const { el, time, small, hours, offset } of clocks) {
      time.textContent = hours.format(now);
      const hour = Number(time.textContent.slice(0, 2));
      const day = hour >= 6 && hour < 18;
      el.classList.toggle("day", day);
      const name = offset.formatToParts(now).find((p) => p.type === "timeZoneName")?.value ?? "";
      small.textContent = `${name} · ${day ? invite.day : invite.night}`;
    }
    setTimeout(tell, 60_000 - (Date.now() % 60_000) + 50);
  };
  if (clocks.length) tell();

  // Coming from a service or a brand, the form already knows what it is about.
  const form = document.querySelector<HTMLFormElement>(".inquiry");
  if (!form) return;
  const topic = form.querySelector<HTMLSelectElement>("[name=topic]")!;
  const wanted = new URLSearchParams(location.search).get("topic");
  if ([...topic.options].some((o) => o.value === wanted)) topic.value = wanted!;
  form.querySelector("button")!.disabled = false;
  form.addEventListener("submit", (e) => {
    e.preventDefault(); // there is no destination yet, and what was typed must not leave the page
    form.querySelector("[role=status]")!.textContent = form.dataset.result!;
  });
}
