/**
 * Everything the site says about the company.
 *
 * DUMMY CONTENT: the tagline, brand summaries and profiles, About, Services and contact details were
 * made up at the owner's request so the layout reads as finished. Replace them before publishing.
 * A `null` still shows as a visible TODO(...) mark.
 */
type Open = string | null;

export const company = {
  name: "PPC",
  /** One short line under the name. */
  tagline: "Watches, chosen with care." as Open,
  description: "Company profile: our brands, our services, and how to reach us.",
  /** Search engines are kept out until the content is real and the owner decides to publish. */
  indexable: false,
};

/** The sitemap: header, footer and sitemap.xml are all built from this list. */
export const pages = [
  { href: "/", label: "Home" },
  { href: "/brands", label: "Our Brands" },
  { href: "/about", label: "About Us" },
  { href: "/services", label: "Services" },
  { href: "/contact", label: "Contact & Inquiries" },
] as const;

export interface Brand {
  /** Address of its page: /brands/<slug>. */
  slug: string;
  name: string;
  /** One sentence for the cards. */
  summary: Open;
  /** Paragraphs for its own page. */
  profile: readonly string[] | null;
  picture: { src: string; alt: string } | null;
  /** Watch on its card, from the front. Not cleared for publication; see docs/image-credits.md. */
  card: { src: string; alt: string } | null;
  /** Maker and model of the watch on the card, as named on the maker's own page. */
  shown?: { maker: string; model: string };
  /** The watch of the 3D film belongs to this brand. */
  watch?: true;
}

export const brands: readonly Brand[] = [
  { slug: "brand-1", name: "Aurelle", summary: "One watch, shown in 3D down to the last wheel.", profile: ["This brand makes watches with calendars that keep their own count.", "One of them is shown on this site in three dimensions, part by part."], picture: { src: "/product/studio.webp", alt: "The watch on a dark polished floor" }, card: { src: "/photos/brand-1-watch.webp", alt: "A white gold watch with a blue dial and a blue leather strap, from the front" }, shown: { maker: "Patek Philippe", model: "Grand Complications 5327G-001" }, watch: true },
  { slug: "brand-2", name: "Norvane", summary: "Calendar watches in a round case.", profile: ["This brand keeps to round cases and calm dials.", "Its watches are made to be worn every day and kept for years."], picture: null, card: { src: "/photos/brand-2-watch.webp", alt: "A rose gold watch with a cream dial and a dark brown strap, from the front" }, shown: { maker: "Patek Philippe", model: "Grand Complications 5327R-001" } },
  { slug: "brand-3", name: "Caldewell", summary: "Dials worked by hand.", profile: ["This brand treats the dial as a small picture.", "Engraving and colour turn each watch into its own story."], picture: null, card: { src: "/photos/brand-3-watch.webp", alt: "A rose gold watch with an engraved fox and crow on the dial, from the front" }, shown: { maker: "Patek Philippe", model: "Complications 5249R-001" } },
];

export const brandWords = {
  title: "Our brands",
  intro: "Each brand has a page of its own, with its story and its products.",
  all: "All brands",
  open: "View brand",
  profile: "About the brand",
  products: "Products",
  soon: "Product pages are being prepared.",
  film: "Watch the 3D film",
  specs: "Specifications",
  others: "Other brands",
};

export const about = {
  title: "About us",
  intro: "A small house for people who like to look closely." as Open,
  story: { label: "Our story", text: ["PPC began with a few friends and a shared habit of turning watches over to see the back.", "Today we bring together brands we enjoy explaining, and we take the time to show how each watch is made."] as readonly string[] | null },
  vision: { label: "Vision", text: "A place where a watch is understood before it is chosen." as Open },
  mission: { label: "Mission", text: "To show each watch clearly, answer plainly, and stay close after the sale." as Open },
  team: {
    label: "Our team",
    people: [
      { name: "Alex Sample", role: "Director" },
      { name: "Sam Example", role: "Client advisor" },
      { name: "Robin Placeholder", role: "Watchmaker" },
    ] as readonly { name: Open; role: Open }[],
  },
};

export const services = {
  title: "Services",
  intro: "Help with choosing a watch, and with keeping it well." as Open,
  ask: "Ask about this service",
  items: [
    { id: "service-1", name: "SERVICE 1", text: "We talk about how you wear a watch, then show a few that suit it." },
    { id: "service-2", name: "SERVICE 2", text: "Sizing and fitting of the strap, so the watch sits well on the wrist." },
    { id: "service-3", name: "SERVICE 3", text: "Care and servicing, arranged and followed up by us." },
    { id: "service-4", name: "SERVICE 4", text: "Help finding the right watch as a gift, with time to decide." },
  ] as readonly { id: string; name: string; text: Open }[],
  steps: {
    label: "How we work",
    items: [
      { name: "Write to us", text: "Tell us what you are looking for." },
      { name: "Meet", text: "We arrange a time and have the watches ready." },
      { name: "Follow up", text: "We stay in touch for fitting and care." },
    ] as readonly { name: Open; text: Open }[],
  },
};

export const contact = {
  title: "Contact & inquiries",
  intro: "Tell us which brand or service it is about, and how to reach you.",
  call: { label: "Contact & Inquiries", lines: ["Have a question?", "Write to us."], link: "Get in touch" },
  details: [
    { id: "address", label: "Address", value: "1 Example Street, Jakarta 10000", href: null },
    { id: "email", label: "Email", value: "hello@example.com", href: "mailto:hello@example.com" },
    { id: "phone", label: "Phone", value: "+62 000 0000 0000", href: null },
    { id: "hours", label: "Opening hours", value: "Monday to Friday, 09.00 to 17.00", href: null },
  ] as readonly { id: string; label: string; value: Open; href: Open }[],
  form: {
    label: "Send an inquiry",
    name: "Name",
    email: "Email",
    topic: "What is it about?",
    general: "Something else",
    message: "Message",
    send: "Send inquiry",
    /** There is nowhere to send it yet, so the form says so instead of pretending. */
    notice: "Preview: this form is not connected yet.",
    result: "Nothing was sent. The form will work once it has a destination.",
  },
};

export const footerWords = {
  sitemap: "Sitemap",
  brands: "Our brands",
  watch: "The watch",
  contact: "Contact",
};
