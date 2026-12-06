/**
 * Browse, the home page at `/` and `/browse`, and a page for each of its
 * sections at `/browse/<name>`. The home page is a grid of sections, each a
 * card that opens its own page: Featured, a section for each setup a card
 * can have (pop-up books, 3D scenes, crackers, pop-ups, tunes played by
 * hand, and ways to open), then Templates, a section for each category, as
 * a card shop sorts its racks. A setup's page shows its cards large, with a
 * line on what each does and a badge for every part of it; a category's
 * shows its featured cards first, then its plain ones by occasion. Filters
 * by occasion, tone and design narrow every page from a sheet, and come back
 * as they were left, in this browser. Each front is painted flat, without
 * three.js, only as it comes into view, with a skeleton in its place until
 * then, and opens a new card filled in from it. The painting happens in a
 * worker, so the page scrolls freely while a shelf fills in.
 */
import {
  type Card,
  type CardSizeValue,
  type Category,
  categories,
  designIds,
  type DesignIdValue,
  hasCracker,
  libraryTuneOf,
  openingOf,
  type PopUpIdValue,
  sizeDimensions,
  sizeOf,
  type Template,
  templates,
  toneNames,
  tones,
} from "@timmo001/cardstock-card";
import { paintFront } from "@timmo001/cardstock-card/flat";
import {
  animateLayout,
  fadeIn,
  type FilterOption,
  GwFilter,
  GwSheet,
  getStorage,
  h,
} from "@timmo001/groundwork-ui";
import { Effect, Exit, Option, Schema } from "effect";
import {
  phArrowLeft,
  phArrowsOut,
  phBookOpen,
  phCake,
  phConfetti,
  phCube,
  phEnvelopeSimple,
  phFlower,
  phFrameCorners,
  phFunnelSimple,
  phHandHeart,
  phHandTap,
  phHeart,
  phMusicNotes,
  phPlus,
  phShuffle,
  phSignpost,
  phSmiley,
  phSnowflake,
  phSparkle,
  phStorefront,
  phTrophy,
} from "./icons.ts";
import { PaintReply, type PaintRequest } from "./paint-messages.ts";

const page = document.querySelector("gw-stack.browse");
const header = page?.querySelector("gw-page-header");
const results = page?.querySelector(".browse-results");
const shownLine = page?.querySelector(".browse-shown");
const emptyState = page?.querySelector(".browse-empty");
const sheet = page?.querySelector(".browse-sheet");
const filterButton = page?.querySelector(".browse-filter");
const backButton = page?.querySelector(".browse-back");

for (const [element, icon] of [
  [header, phStorefront],
  [backButton, phArrowLeft],
  [filterButton, phFunnelSimple],
  [page?.querySelector(".browse-shuffle"), phShuffle],
  [page?.querySelector(".browse-new"), phPlus],
] as const) {
  element?.setAttribute("icon", icon);
}

/** Fronts are painted at these widths, sharp on a phone's screen. */
const fanWidth = 240;
const tileWidth = 360;
const featureWidth = 560;

const designNames = {
  christmas: "Christmas",
  birthday: "Birthday",
  anniversary: "Anniversary",
  any: "Any occasion",
} satisfies { readonly [Id in DesignIdValue]: string };

const popUpNames = {
  tree: "Pop-up tree",
  village: "Pop-up village",
  house: "Pop-up house",
  cake: "Pop-up cake",
  arch: "Pop-up arch",
  heart: "Pop-up heart",
} satisfies { readonly [Id in PopUpIdValue]: string };

const sizeNames = {
  portrait: "Portrait",
  landscape: "Wide",
  square: "Square",
  tall: "Tall",
} satisfies { readonly [Id in CardSizeValue]: string };

/** What a featured card does, as Browse sorts them, in the order it shows them. */
const setups = [
  {
    id: "book",
    slug: "pop-up-books",
    heading: "Pop-up books",
    icon: phBookOpen,
    description:
      "The card opens flat on the table and its scene unfolds across both pages. Every piece comes to life when it's tapped, and the message follows.",
  },
  {
    id: "scene",
    slug: "3d-scenes",
    heading: "3D scenes",
    icon: phCube,
    description:
      "Modelled in 3D rather than cut from paper: a snow globe to shake, or a village at night to dive into and look round.",
  },
  {
    id: "cracker",
    slug: "crackers",
    heading: "Crackers",
    icon: phConfetti,
    description:
      "A cracker lies beside the envelope, pulled first for a bang, a paper hat, a toy and a folded slip, then the card opens as it would.",
  },
  {
    id: "pop-up",
    slug: "pop-ups",
    heading: "Pop-ups",
    icon: phSparkle,
    description:
      "A paper scene stands up from the fold as the card opens, and comes to life when it's tapped.",
  },
  {
    id: "played",
    slug: "played-by-hand",
    heading: "Tunes played by hand",
    icon: phHandTap,
    description:
      "Whoever opens it plays the tune: baubles to tap a note at a time, or a music box to wind.",
  },
  {
    id: "opens",
    slug: "ways-to-open",
    heading: "Ways to open, and sizes",
    icon: phEnvelopeSimple,
    description:
      "Straight to the message like a letter, the message alone with no envelope, a card that grows to fill the screen, music from the start, and wide, square or tall cards.",
  },
] as const;

type SetupId = (typeof setups)[number]["id"];

/** Which section a featured card shows in: what it's most for. */
const setupOf = (card: Card): SetupId => {
  if (hasCracker(card)) return "cracker";

  if (card.scene !== undefined) return "scene";

  if (openingOf(card) === "pop-up") return "book";

  if (card.play !== undefined) return "played";

  return card.popUp === undefined ? "opens" : "pop-up";
};

const categoryIcons = {
  Seasonal: phSnowflake,
  Birthdays: phCake,
  Love: phHeart,
  "Life events": phSignpost,
  "Well done": phTrophy,
  "Thank you": phHandHeart,
  "Thinking of you": phFlower,
  "Just because": phSmiley,
} satisfies { readonly [Name in Category]: string };

/** The tune's name, if it has one from the library, or a word for its own. */
const tuneName = (card: Card) =>
  card.tune === undefined
    ? undefined
    : (libraryTuneOf(card.tune)?.name ?? "Its own tune");

interface Badge {
  readonly icon: string;
  readonly label: string;
}

/** How it opens, as a badge, for any way but an ordinary card. */
const openingBadges = {
  card: [],
  grow: [{ icon: phArrowsOut, label: "Grows to full screen" }],
  letter: [{ icon: phEnvelopeSimple, label: "Straight to the message" }],
  page: [{ icon: phArrowsOut, label: "No envelope" }],
  "pop-up": [{ icon: phBookOpen, label: "Pop-up book" }],
  world: [{ icon: phCube, label: "3D world to look round" }],
} as const satisfies {
  readonly [Opening in ReturnType<typeof openingOf>]: readonly Badge[];
};

/** Everything a card does past opening, each as a badge. */
const badgesOf = (card: Card): readonly Badge[] => {
  const badges: Badge[] = [...openingBadges[openingOf(card)]];

  if (card.scene === "globe") {
    badges.push({ icon: phCube, label: "3D snow globe" });
  }

  if (card.popUp !== undefined && openingOf(card) !== "pop-up") {
    badges.push({ icon: phSparkle, label: popUpNames[card.popUp] });
  }

  if (hasCracker(card)) badges.push({ icon: phConfetti, label: "Cracker" });

  if (card.play === "baubles") {
    badges.push({ icon: phHandTap, label: "Tap the baubles" });
  }

  if (card.play === "crank") {
    badges.push({ icon: phHandTap, label: "Wind the music box" });
  }

  const tune = tuneName(card);

  if (tune !== undefined) {
    badges.push({
      icon: phMusicNotes,
      label: card.musicStarts === "out" ? `${tune}, from the start` : tune,
    });
  }

  if (sizeOf(card) !== "portrait") {
    badges.push({ icon: phFrameCorners, label: sizeNames[sizeOf(card)] });
  }

  return badges;
};

const badgeRow = (card: Card) =>
  h(
    "div",
    { class: "browse-badges" },
    ...badgesOf(card).map((badge) =>
      h(
        "gw-badge",
        { icon: badge.icon, size: "xs", tone: "neutral" },
        badge.label,
      ),
    ),
  );

const occasionOf = (template: Template) => template.card.occasion;

/** Every occasion of `among`, in the order the templates first name them. */
const occasionsOf = (among: readonly Template[]) => [
  ...new Set(among.map(occasionOf)),
];

/** A section of Browse: its own page, and its card on the home page. */
interface Section {
  readonly slug: string;
  readonly heading: string;
  readonly icon: string;
  /** What's in it, under its heading. */
  readonly description: string;
  /** Whether it's a setup, with only featured cards, or a category. */
  readonly featured: boolean;
  readonly templates: readonly Template[];
}

const slugOf = (name: string) =>
  name.toLowerCase().replaceAll(/[^a-z0-9]+/gu, "-");

/** Up to four occasions, then how many more. */
const occasionLine = (among: readonly Template[]) => {
  const all = occasionsOf(among);
  const named = all.slice(0, 4).join(", ");

  return all.length > 4 ? `${named} and ${all.length - 4} more` : named;
};

const featuredSections: readonly Section[] = setups.map((setup) => ({
  slug: setup.slug,
  heading: setup.heading,
  icon: setup.icon,
  description: setup.description,
  featured: true,
  templates: templates.filter(
    (template) =>
      template.featured !== undefined && setupOf(template.card) === setup.id,
  ),
}));

const categorySections: readonly Section[] = categories.flatMap((category) => {
  const inCategory = templates.filter(
    (template) => template.category === category,
  );

  return inCategory.length === 0
    ? []
    : [
        {
          slug: slugOf(category),
          heading: category,
          icon: categoryIcons[category],
          description: occasionLine(inCategory),
          featured: false,
          templates: inCategory,
        },
      ];
});

const segments = location.pathname.split("/").filter(Boolean);

/** The section this page shows, at `/browse/<name>`, or none on the home page. */
const section =
  segments[0] === "browse" && segments[1] !== undefined
    ? [...featuredSections, ...categorySections].find(
        (each) => each.slug === segments[1],
      )
    : undefined;

/** The cards this page shows and filters. */
const pageTemplates = section?.templates ?? templates;

interface Facet {
  readonly id: string;
  readonly label: string;
  readonly of: (template: Template) => string;
  readonly options: ReadonlyArray<FilterOption>;
}

const optionsOf = (
  of: (template: Template) => string,
  values: ReadonlyArray<readonly [string, string]>,
) =>
  values.flatMap(([value, label]) => {
    const count = pageTemplates.filter((each) => of(each) === value).length;

    return count === 0 ? [] : [{ value, label, count }];
  });

// A filter with one option can't narrow anything, so it's left out
const facets: ReadonlyArray<Facet> = [
  {
    id: "occasion",
    label: "Occasion",
    of: occasionOf,
    options: optionsOf(
      occasionOf,
      occasionsOf(pageTemplates)
        .toSorted((a, b) => a.localeCompare(b))
        .map((each) => [each, each] as const),
    ),
  },
  {
    id: "tone",
    label: "Tone",
    of: (template: Template) => template.tone,
    options: optionsOf(
      (template) => template.tone,
      tones.map((each) => [each, toneNames[each]] as const),
    ),
  },
  {
    id: "design",
    label: "Design",
    of: (template: Template) => template.card.design,
    options: optionsOf(
      (template) => template.card.design,
      designIds.map((each) => [each, designNames[each]] as const),
    ),
  },
].filter((facet) => facet.options.length > 1);

const storage = getStorage();
const storageKey = "cardstock:browse:filters";

// Anyone can edit what's kept, so it's read back through a schema
const SavedFilters = Schema.Record(Schema.String, Schema.Array(Schema.String));

const saved = Option.getOrElse(
  Schema.decodeUnknownOption(SavedFilters)(storage.get(storageKey)),
  (): typeof SavedFilters.Type => ({}),
);

/** Whether `value` is one of this page's options for `facet`. */
const offered = (facet: Facet, value: string) =>
  facet.options.some((option) => option.value === value);

const filters = facets.map((facet) => {
  const filter = new GwFilter();

  filter.label = facet.label;
  filter.options = facet.options;
  filter.value = (saved[facet.id] ?? []).filter((value) =>
    offered(facet, value),
  );
  filter.dataset["facet"] = facet.id;

  return filter;
});

const matches = (template: Template) =>
  facets.every((facet, index) => {
    const ticked = filters[index]?.value ?? [];

    return ticked.length === 0 || ticked.includes(facet.of(template));
  });

/** How many filters narrow the page, on the Filters button. */
const showFiltersOn = () => {
  const on = filters.filter((filter) => filter.value.length > 0).length;

  if (filterButton instanceof HTMLElement) {
    filterButton.textContent = on === 0 ? "Filters" : `Filters (${on})`;
  }
};

/** Paints a front on the page's own thread, where the worker can't. */
const paintHere = (template: Template, width: number) =>
  Effect.runPromiseExit(
    paintFront(template.card, width).pipe(
      Effect.flatMap((canvas) =>
        Effect.promise(() => canvas.convertToBlob({ type: "image/webp" })),
      ),
    ),
  ).then((made) => (Exit.isSuccess(made) ? made.value : undefined));

interface Asked {
  readonly template: Template;
  readonly width: number;
  readonly resolve: (front: Blob | undefined) => void;
}

/** Fronts asked of the worker and not back yet, by key. */
const asked = new Map<string, Asked>();

/**
 * The worker that paints fronts, off the page's thread, so a shelf coming
 * into view never holds up scrolling. None where it can't start.
 */
const painter = (() => {
  try {
    return new Worker("/paint-worker.js", { type: "module" });
  } catch {
    return undefined;
  }
})();

const decodeReply = Schema.decodeUnknownOption(PaintReply);

painter?.addEventListener("message", (event) => {
  const reply = decodeReply(event.data);

  if (Option.isNone(reply)) return;

  asked.get(reply.value.key)?.resolve(reply.value.front);
  asked.delete(reply.value.key);
});

/** A front from the worker, or painted here if the worker can't. */
const paintThere = (template: Template, width: number) => {
  if (painter === undefined) return paintHere(template, width);

  const key = `${template.id}:${width}`;

  return new Promise<Blob | undefined>((resolve) => {
    asked.set(key, { template, width, resolve });

    const request: PaintRequest = { key, template: template.id, width };

    painter.postMessage(request);
  });
};

// A worker that fails to load answers nothing, so whatever it was asked is
// painted here instead, and so is everything after
let workerFailed = false;

painter?.addEventListener("error", () => {
  workerFailed = true;

  for (const { template, width, resolve } of asked.values()) {
    void paintHere(template, width).then(resolve);
  }

  asked.clear();
});

/** Each front painted once, as a picture's address, however often it shows. */
const painted = new Map<string, Promise<string | undefined>>();

const paintedFront = (template: Template, width: number) => {
  const key = `${template.id}:${width}`;
  const known = painted.get(key);

  if (known !== undefined) return known;

  const painting = (
    workerFailed ? paintHere(template, width) : paintThere(template, width)
  ).then((front) =>
    front === undefined ? undefined : URL.createObjectURL(front),
  );

  painted.set(key, painting);

  return painting;
};

/** The paint each front waits on until it comes near view. */
const waiting = new WeakMap<Element, () => void>();

const nearView = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;

      nearView.unobserve(entry.target);
      waiting.get(entry.target)?.();
      waiting.delete(entry.target);
    }
  },
  { rootMargin: "400px" },
);

/**
 * A card's front in its own shape: a skeleton until it comes near view and
 * its painting is ready, then the picture, fading in where it stood.
 */
const front = (template: Template, width: number) => {
  const { width: wide, height: tall } = sizeDimensions[sizeOf(template.card)];
  const proportion = `aspect-ratio: ${wide} / ${tall}`;

  const skeleton = h("gw-skeleton", {
    class: "browse-front",
    style: proportion,
    "data-wide": wide > tall,
  });

  waiting.set(skeleton, () => {
    void paintedFront(template, width).then((source) => {
      if (source === undefined) return;

      const picture = h("img", {
        class: "browse-front",
        alt: "",
        src: source,
        width: Math.round(wide * 100),
        height: Math.round(tall * 100),
        style: proportion,
        "data-wide": wide > tall,
      });

      void picture.decode().then(
        () => {
          skeleton.replaceWith(picture);
          fadeIn(picture);
        },
        () => skeleton.replaceWith(picture),
      );
    });
  });
  nearView.observe(skeleton);

  return skeleton;
};

const linkTo = (template: Template) =>
  `cards/new?template=${encodeURIComponent(template.id)}`;

/** A featured card, large: its front, its name and occasion, what it does and a badge for each part. */
const featureTile = (template: Template) =>
  h(
    "a",
    {
      class: "browse-feature",
      role: "listitem",
      href: linkTo(template),
      "aria-label": `${template.name}, ${template.card.occasion}: ${template.featured ?? ""}`,
    },
    h("div", { class: "browse-feature-stand" }, front(template, featureWidth)),
    h(
      "div",
      { class: "browse-feature-text" },
      h(
        "span",
        { class: "browse-feature-occasion" },
        `${template.card.occasion} · ${toneNames[template.tone]}`,
      ),
      h("h3", { class: "browse-feature-name" }, template.name),
      h("p", { class: "browse-feature-blurb" }, template.featured ?? ""),
      badgeRow(template.card),
    ),
  );

/** A plain template: its front, its name, and its tone and tune. */
const tile = (template: Template) => {
  const tune = tuneName(template.card);

  return h(
    "a",
    {
      class: "browse-card",
      role: "listitem",
      href: linkTo(template),
      "aria-label": `${template.name}: ${template.card.front.title}`,
    },
    front(template, tileWidth),
    h("span", { class: "browse-name" }, template.name),
    h(
      "span",
      { class: "browse-meta" },
      tune === undefined
        ? toneNames[template.tone]
        : `${toneNames[template.tone]} · ${tune}`,
    ),
  );
};

const countLine = (shown: number, of: number) => {
  const cards = of === 1 ? "card" : "cards";

  return shown === of ? `${of} ${cards}` : `${shown} of ${of} ${cards}`;
};

/** A section's card on the home page: a fan of its fronts, its name, what's in it and how many. */
const sectionCard = (each: Section) => {
  const fan = h("div", { class: "browse-fan", "aria-hidden": "true" });
  const count = h("gw-badge", { slot: "actions", size: "xs", tone: "neutral" });

  const card = h(
    "gw-card",
    {
      class: "browse-section",
      role: "listitem",
      href: `browse/${each.slug}`,
      heading: each.heading,
      icon: each.icon,
      level: 3,
    },
    count,
    fan,
    h("p", { class: "browse-section-about" }, each.description),
  );

  /** Fills the fan with the first matching fronts and counts the rest. */
  const show = () => {
    const shown = each.templates.filter(matches);

    count.textContent = countLine(shown.length, each.templates.length);
    fan.replaceChildren(
      ...shown.slice(0, 3).map((template) => front(template, fanWidth)),
    );
    card.hidden = shown.length === 0;

    return shown.length;
  };

  return { card, show };
};

/** A part of the home page, Featured or Templates, as a grid of sections. */
const part = (heading: string, about: string, among: readonly Section[]) => {
  const cards = among.map(sectionCard);

  const element = h(
    "gw-section",
    { heading, level: 2, class: "browse-part" },
    h("p", { class: "browse-part-about" }, about),
    h(
      "gw-grid",
      { class: "browse-sections", role: "list" },
      ...cards.map((each) => each.card),
    ),
  );

  const show = () => {
    const shown = cards.filter((each) => each.show() > 0).length;

    element.setAttribute("count", String(shown));
    element.hidden = shown === 0;
  };

  return { element, show };
};

/** A group of tiles under a heading, hidden while none of them shows. */
const group = (
  heading: string,
  among: readonly Template[],
  makeTile: (template: Template) => HTMLElement,
  listClass: string,
) => {
  const tiles = new Map(
    among.map((template) => [template, makeTile(template)]),
  );

  const list = h("div", { class: listClass, role: "list" });
  const element = h("gw-section", { heading, level: 2 }, list);

  const show = () => {
    const shown = among.filter(matches);

    list.replaceChildren(
      ...shown.flatMap((template) => tiles.get(template) ?? []),
    );
    element.setAttribute("count", String(shown.length));
    element.hidden = shown.length === 0;

    return shown.length;
  };

  return { element, show };
};

/** The home page: Featured's setups, then Templates' categories. */
const homeParts = () => [
  part(
    "Featured",
    "Cards that do more than open: every setup Cardstock has, each ready to change and send.",
    featuredSections,
  ),
  part(
    "Templates",
    "Plain cards with the words written, by category. Any of them can take a pop-up, a tune or a cracker in the editor.",
    categorySections,
  ),
];

/** A section's page: a setup's cards, or a category's featured cards and then its occasions. */
const sectionParts = (shown: Section) => {
  if (shown.featured) {
    return [
      group(shown.heading, shown.templates, featureTile, "browse-features"),
    ];
  }

  const featured = shown.templates.filter(
    (each) => each.featured !== undefined,
  );

  const plain = shown.templates.filter((each) => each.featured === undefined);

  return [
    ...(featured.length === 0
      ? []
      : [group("Featured", featured, featureTile, "browse-features")]),
    ...occasionsOf(plain).map((occasion) =>
      group(
        occasion,
        plain.filter((each) => occasionOf(each) === occasion),
        tile,
        "browse-shelf",
      ),
    ),
  ];
};

if (section === undefined) {
  document.title = "Browse · Cardstock";
} else {
  document.title = `${section.heading} · Browse · Cardstock`;
  header?.setAttribute("heading", section.heading);
  header?.setAttribute("icon", section.icon);
  header?.setAttribute("description", section.description);
  backButton?.removeAttribute("hidden");
}

const parts = section === undefined ? homeParts() : sectionParts(section);

const show = () => {
  for (const each of parts) each.show();

  // A featured card is in its category too, so it's counted once here
  const shown = pageTemplates.filter(matches).length;

  if (shownLine !== null && shownLine !== undefined) {
    shownLine.textContent = countLine(shown, pageTemplates.length);
  }

  if (emptyState instanceof HTMLElement) emptyState.hidden = shown > 0;

  showFiltersOn();
};

if (sheet instanceof GwSheet) sheet.append(...filters);

// The filters' whole sheet goes when no filter can narrow this page
filterButton?.toggleAttribute("hidden", filters.length === 0);

show();

if (results instanceof HTMLElement) {
  results.replaceChildren(...parts.map((each) => each.element));
  results.removeAttribute("aria-busy");
  fadeIn(results);
}

filterButton?.addEventListener("click", () => {
  if (sheet instanceof GwSheet) sheet.toggle();
});

sheet?.addEventListener("change", () => {
  // Kept with the ticks this page doesn't offer, so another page's stay
  storage.set(
    storageKey,
    Object.fromEntries(
      [
        ...new Set([...Object.keys(saved), ...facets.map((each) => each.id)]),
      ].map((id) => {
        const index = facets.findIndex((each) => each.id === id);
        const facet = facets[index];

        const elsewhere = (saved[id] ?? []).filter(
          (value) => facet === undefined || !offered(facet, value),
        );

        return [id, [...elsewhere, ...(filters[index]?.value ?? [])]];
      }),
    ),
  );

  if (results instanceof HTMLElement) void animateLayout(results, show);
});

const clearAll = () => {
  for (const filter of filters) filter.value = [];

  sheet?.dispatchEvent(new Event("change"));
};

page?.querySelector(".browse-clear")?.addEventListener("click", clearAll);

page?.querySelector(".browse-clear-all")?.addEventListener("click", clearAll);
