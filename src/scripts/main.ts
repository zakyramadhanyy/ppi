import { watch } from "../content/watch";

const root = document.documentElement;

for (const button of document.querySelectorAll<HTMLButtonElement>(".action")) {
  button.addEventListener("click", () => {
    const note = button.parentElement?.querySelector(".note");
    if (note) note.textContent = watch.actionNote;
  });
}

/** Back to the plain page: same words, still pictures. */
export function rest() {
  root.classList.remove("live");
  root.removeAttribute("style");
}

if (root.classList.contains("live")) {
  // Three.js arrives after the first words are on screen.
  requestAnimationFrame(() =>
    setTimeout(() => {
      import("./experience").then(({ start }) => start(rest)).catch((error: unknown) => {
        console.warn("The animated page is unavailable; showing still pictures.", error);
        rest();
      });
    }),
  );
}
