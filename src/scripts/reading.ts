import { invite } from "../content/sections";

/** The parts that work without the 3D watch: close views, notes and the clocks of the world. */
export function startReading() {
  const views = [...document.querySelectorAll<HTMLElement>(".closeup")];
  let shown = 0;
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-step]")) {
    button.addEventListener("click", () => {
      shown = (shown + Number(button.dataset.step) + views.length) % views.length;
      views.forEach((v, i) => v.classList.toggle("on", i === shown));
    });
  }

  for (const card of document.querySelectorAll<HTMLAnchorElement>("[data-note]")) {
    const sheet = document.querySelector<HTMLDialogElement>(`#note-${card.dataset.note}`)!;
    card.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      sheet.showModal();
    });
    sheet.addEventListener("click", (e) => e.target === sheet && sheet.close());
  }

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
