/** Words of the ordinary sections of Home come up line by line as they are scrolled to, and the banner drifts behind the page. */
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(ScrollTrigger, SplitText);

// The film speaks through its own timeline, and a closed tab has no lines to measure yet.
const WORDS = ":is(main .cover, main ~ section) :is(h2, h3, .kicker, .say):not([role=tabpanel] *)";

export function reveal() {
  const context = gsap.context(() => {
    for (const el of document.querySelectorAll<HTMLElement>(WORDS)) {
      SplitText.create(el, {
        type: "lines",
        mask: "lines",
        linesClass: "rise",
        aria: "none",
        autoSplit: true,
        onSplit: ({ lines }) => gsap.from(lines, {
          yPercent: 115,
          duration: 1.1,
          ease: "power3.out",
          stagger: 0.09,
          scrollTrigger: { trigger: el, start: "top 90%", once: true },
        }),
      });
    }
    gsap.to(".hero .banner", {
      yPercent: 18,
      ease: "none",
      scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
    });
  });
  return () => context.revert();
}
