/**
 * The page script, the app's shell: the fonts, the theme and the components,
 * the app bar's mode picker, and the PWA. The service worker keeps the shell
 * so the app starts offline. Each page's content waits in a template until
 * it's the page shown, so the others' components never start up, and comes
 * out a part at a time, so a big page never holds the page up for long.
 */
import "@fontsource-variable/figtree";
import "@fontsource-variable/geist-mono";
import "@timmo001/groundwork-tokens/themes.css";
import "./index.css";
import "@timmo001/groundwork-ui";
import { connectPwa } from "@timmo001/groundwork-pwa/view";
import { pageTheme } from "@timmo001/groundwork-tokens/page";
import { on, viewTransitionStyles } from "@timmo001/groundwork-ui";
import config from "../pwa.config.ts";
import { phCards, phGear, phStorefront } from "./icons.ts";
import { themeDocuments, themeModes, themeSettings, themes } from "./theme.ts";

const theme = pageTheme({
  ...themeSettings,
  themes,
  documents: themeDocuments,
});

// Each app bar link leads with its page's icon, as each page's heading does
const navIcons = {
  cards: phCards,
  browse: phStorefront,
  settings: phGear,
} satisfies Readonly<Record<string, string>>;

for (const link of document.querySelectorAll("gw-app-bar a[data-nav]")) {
  const nav = link.getAttribute("data-nav");
  const icon = Object.entries(navIcons).find(([name]) => name === nav)?.[1];

  if (icon !== undefined) link.parentElement?.setAttribute("icon", icon);
}

const themePicker = document.querySelector("gw-theme-picker");

const showTheme = () => {
  if (themePicker === null) return;

  const { mode, theme: current } = theme.state();

  // A Darker pick stored from elsewhere shows as plain Dark
  themePicker.mode = mode === "darker" ? "dark" : mode;
  themePicker.theme = current;
};

theme.subscribe(showTheme);

showTheme();

if (themePicker !== null) {
  on(themePicker, "mode", (event) => {
    const mode = themeModes.find((entry) => entry === event.detail.mode);

    if (mode !== undefined) theme.setMode(mode);
  });
}

if (theme.state().mode === "darker") theme.setMode("dark");

connectPwa(config);

// Each page swaps as Groundwork's pages do: going deeper, such as from Browse
// into a section or from My cards into a card, slides forward, coming back
// out slides back, and a page beside it fades through
document.adoptedStyleSheets = [
  ...document.adoptedStyleSheets,
  viewTransitionStyles,
];

const depthOf = (url: string | null | undefined) =>
  url === undefined || url === null
    ? 0
    : new URL(url).pathname.split("/").filter(Boolean).length;

addEventListener("pageswap", (event) => {
  if (!(event instanceof PageSwapEvent)) return;

  const to = depthOf(event.activation?.entry.url);
  const from = depthOf(location.href);

  if (to === from) return;

  event.viewTransition?.types.add(to > from ? "gw-forward" : "gw-back");
});

/**
 * The app's own pages, by path, each with its section, the app bar link it
 * sits under and its code. Browse is the home page, so anything else falls
 * back to it.
 */
const pages = [
  {
    matches: (path: string) => path.startsWith("/cards/"),
    section: "card",
    nav: "cards",
    load: () => import("./editor.ts"),
  },
  {
    matches: (path: string) => path === "/cards",
    section: "cards",
    nav: "cards",
    load: () => import("./cards.ts"),
  },
  {
    matches: (path: string) => path === "/settings",
    section: "settings",
    nav: "settings",
    load: () => import("./settings.ts"),
  },
  {
    matches: (path: string) => path === "/export",
    section: "export",
    nav: "cards",
    load: () => import("./export-page.ts"),
  },
  {
    matches: () => true,
    section: "browse",
    nav: "browse",
    load: () => import("./browse.ts"),
  },
] as const;

/**
 * Elements that only lay their children out, so they can go in first and
 * their children after, rather than a whole form of components at once.
 */
const layoutTags = new Set([
  "DIV",
  "FORM",
  "DETAILS",
  "GW-STACK",
  "GW-EXPANSION",
]);

/** How long a part of the page may take to start up before the page draws. */
const turnBudget = 12;

const nextTurn = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

/**
 * Moves `template`'s content into `into`, letting the page draw and answer
 * input whenever a turn's taken long enough, so a big page such as the
 * editor, with a hundred and more components, never holds it up for long.
 */
const stampInTurns = async (into: Element, template: HTMLTemplateElement) => {
  let turnStarted = performance.now();

  const place = async (parent: Node, nodes: readonly Node[]) => {
    for (const node of nodes) {
      if (
        node instanceof Element &&
        layoutTags.has(node.tagName) &&
        node.childElementCount > 0
      ) {
        const children = [...node.childNodes];

        node.replaceChildren();
        parent.appendChild(node);
        await place(node, children);
      } else {
        parent.appendChild(node);
      }

      if (performance.now() - turnStarted > turnBudget) {
        await nextTurn();
        turnStarted = performance.now();
      }
    }
  };

  const nodes = [...template.content.childNodes];

  template.remove();
  await place(into, nodes);
};

const path = location.pathname.replace(/\/+$/u, "") || "/";

// A card's link loads the viewer, and with it the renderer
if (path === "/c" || path.startsWith("/c/")) {
  void import("./viewer.ts");
} else {
  const shown = pages.find((each) => each.matches(path)) ?? pages[4];
  const stack = document.querySelector(`gw-stack.${shown.section}`);

  // Its content comes out of its template, so only this page's components
  // start up, a part at a time, and its code once they're all in
  const content = stack?.querySelector(":scope > template");

  const stamped =
    stack !== null &&
    stack !== undefined &&
    content instanceof HTMLTemplateElement
      ? stampInTurns(stack, content)
      : Promise.resolve();

  stack?.removeAttribute("hidden");

  // The card editor needs more room than a form, the app bar's own width
  if (shown.section === "card") {
    document.querySelector("gw-page")?.removeAttribute("narrow");
  }

  for (const link of document.querySelectorAll("gw-app-bar a[data-nav]")) {
    if (link.getAttribute("data-nav") === shown.nav) {
      link.setAttribute("aria-current", "page");
    }
  }

  void stamped.then(() => shown.load());
}
