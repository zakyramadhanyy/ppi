import { startReading } from "./reading";
import { startMenu } from "./menu";
import { startTabs } from "./tabs";
import { startToday } from "./today";
import { raiseTitle } from "./title";

const root = document.documentElement;

startMenu();
startReading();
startToday();
startTabs();
raiseTitle();

/** Back to the plain page: same words, still pictures. */
export function rest() {
  root.classList.remove("live", "cutting");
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
