/** The name on the banner rises into place, as soon as its font is there. */
import gsap from "gsap";

export async function raiseTitle() {
  const title = document.querySelector<HTMLElement>(".hero h1");
  if (!title || !document.documentElement.classList.contains("live")) return;
  await document.fonts.ready;
  title.classList.add("shown");
  gsap.from(title.querySelectorAll("b, span > i"), {
    yPercent: 115,
    duration: 1.3,
    ease: "power3.out",
    stagger: 0.18,
    delay: 0.15,
  });
}
