/**
 * Everything the site says about the company. `null` means the owner has not supplied it yet:
 * the page then shows a visible TODO(...) mark. Fill in the value here and the mark disappears.
 * Never replace a null with an estimate.
 */
type Open = string | null;

export const company = {
  name: "PPC",
  /** One short line under the name. */
  tagline: null as Open,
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
  /** The watch of the 3D film belongs to this brand. */
  watch?: true;
}

export const brands: readonly Brand[] = [
  { slug: "brand-1", name: "BRAND 1", summary: "One watch, shown in 3D down to the last wheel.", profile: null, picture: { src: "/stills/opening.webp", alt: "The watch from the front" }, watch: true },
  { slug: "brand-2", name: "BRAND 2", summary: null, profile: null, picture: null },
  { slug: "brand-3", name: "BRAND 3", summary: null, profile: null, picture: null },
];

export const brandWords = {
  title: "Our brands",
  intro: "Each brand has a page of its own, with its story and its products.",
  all: "All brands",
  open: "View brand",
  profile: "About the brand",
  products: "Products",
  film: "Watch the 3D film",
  others: "Other brands",
};

export const about = {
  title: "About us",
  intro: null as Open,
  teaser: { label: "About us", link: "More about us" },
  story: { label: "Our story", text: null as readonly string[] | null },
  vision: { label: "Vision", text: null as Open },
  mission: { label: "Mission", text: null as Open },
  team: {
    label: "Our team",
    people: [
      { name: null, role: null },
      { name: null, role: null },
      { name: null, role: null },
    ] as readonly { name: Open; role: Open }[],
  },
};

export const services = {
  title: "Services",
  intro: null as Open,
  link: "All services",
  ask: "Ask about this service",
  items: [
    { id: "service-1", name: "SERVICE 1", text: null },
    { id: "service-2", name: "SERVICE 2", text: null },
    { id: "service-3", name: "SERVICE 3", text: null },
    { id: "service-4", name: "SERVICE 4", text: null },
  ] as readonly { id: string; name: string; text: Open }[],
  steps: {
    label: "How we work",
    items: [
      { name: null, text: null },
      { name: null, text: null },
      { name: null, text: null },
    ] as readonly { name: Open; text: Open }[],
  },
};

export const contact = {
  title: "Contact & inquiries",
  intro: "Tell us which brand or service it is about, and how to reach you.",
  call: { label: "Contact & Inquiries", lines: ["Have a question?", "Write to us."], link: "Get in touch" },
  details: [
    { id: "address", label: "Address", value: null, href: null },
    { id: "email", label: "Email", value: null, href: null },
    { id: "phone", label: "Phone", value: null, href: null },
    { id: "hours", label: "Opening hours", value: null, href: null },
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
  contact: "Contact",
  text: "Preview with placeholder content. Not connected with any watchmaker.",
  top: "Back to top",
};
