/**
 * The Browse page at `/browse`. Featured cards come first, grouped by what
 * they do (pop-up books, 3D scenes, crackers, pop-ups, tunes played by hand,
 * and ways to open), each large with a line on what makes it special and a
 * badge for every part of it. The basic templates follow, plain cards
 * grouped by occasion, each saying its tone and tune. A filters sidebar
 * narrows both by occasion, tone and design. Each front is painted flat,
 * without three.js, and opens a new card filled in from it, to change and
 * save with no agent needed. The filters come back as they were left, in
 * this browser.
 */
import {
  type Card,
  type CardSizeValue,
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
  type FilterOption,
  GwFilter,
  getStorage,
  h,
} from "@timmo001/groundwork-ui";
import { Effect, Exit, Option, Schema } from "effect";
import {
  phArrowsOut,
  phBookOpen,
  phConfetti,
  phCube,
  phEnvelopeSimple,
  phFrameCorners,
  phHandTap,
  phMusicNotes,
  phShuffle,
  phSparkle,
  phStorefront,
} from "./icons.ts";

const page = document.querySelector("gw-stack.browse");
const results = page?.querySelector(".browse-results");
const filterBox = page?.querySelector(".browse-filters");
const shownLine = page?.querySelector(".browse-shown");
const emptyState = page?.querySelector(".browse-empty");

page?.querySelector("gw-page-header")?.setAttribute("icon", phStorefront);

page?.querySelector(".browse-shuffle")?.setAttribute("icon", phShuffle);

document.title = "Browse · Cardstock";

/** Fronts are painted at these widths, sharp on a phone's screen. */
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

/** What a featured card does, as Browse groups them, in the order it shows them. */
const setups = [
  {
    id: "book",
    heading: "Pop-up books",
    description:
      "The card opens flat on the table and its scene unfolds across both pages. Every piece comes to life when it's tapped, and the message follows.",
  },
  {
    id: "scene",
    heading: "3D scenes",
    description:
      "Modelled in 3D rather than cut from paper: a snow globe to shake, or a village at night to dive into and look round.",
  },
  {
    id: "cracker",
    heading: "Crackers",
    description:
      "A cracker lies beside the envelope, pulled first for a bang, a paper hat, a toy and a folded slip, then the card opens as it would.",
  },
  {
    id: "pop-up",
    heading: "Pop-ups",
    description:
      "A paper scene stands up from the fold as the card opens, and comes to life when it's tapped.",
  },
  {
    id: "played",
    heading: "Tunes played by hand",
    description:
      "Whoever opens it plays the tune: baubles to tap a note at a time, or a music box to wind.",
  },
  {
    id: "opens",
    heading: "Ways to open, and sizes",
    description:
      "Straight to the message like a letter, the message alone with no envelope, a card that grows to fill the screen, music from the start, and wide, square or tall cards.",
  },
] as const;

type SetupId = (typeof setups)[number]["id"];

/** Which group a featured card shows in: what it's most for. */
const setupOf = (card: Card): SetupId => {
  if (hasCracker(card)) return "cracker";

  if (card.scene !== undefined) return "scene";

  if (openingOf(card) === "pop-up") return "book";

  if (card.play !== undefined) return "played";

  return card.popUp === undefined ? "opens" : "pop-up";
};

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

interface Facet {
  readonly id: string;
  readonly label: string;
  readonly of: (template: Template) => string;
  readonly options: ReadonlyArray<FilterOption>;
}

const countOf = (of: (template: Template) => string, value: string) =>
  templates.filter((each) => of(each) === value).length;

const optionsOf = (
  of: (template: Template) => string,
  values: ReadonlyArray<readonly [string, string]>,
) =>
  values.flatMap(([value, label]) => {
    const count = countOf(of, value);

    return count === 0 ? [] : [{ value, label, count }];
  });

const occasionOf = (template: Template) => template.card.occasion;

/** Every occasion, in the order the templates first name them. */
const occasions = [...new Set(templates.map(occasionOf))];

const facets: ReadonlyArray<Facet> = [
  {
    id: "occasion",
    label: "Occasion",
    of: occasionOf,
    options: optionsOf(
      occasionOf,
      occasions
        .toSorted((a, b) => a.localeCompare(b))
        .map((each) => [each, each] as const),
    ),
  },
  {
    id: "tone",
    label: "Tone",
    of: (template) => template.tone,
    options: optionsOf(
      (template) => template.tone,
      tones.map((each) => [each, toneNames[each]] as const),
    ),
  },
  {
    id: "design",
    label: "Design",
    of: (template) => template.card.design,
    options: optionsOf(
      (template) => template.card.design,
      designIds.map((each) => [each, designNames[each]] as const),
    ),
  },
];

const storage = getStorage();
const storageKey = "cardstock:browse:filters";

// Anyone can edit what's kept, so it's read back through a schema
const SavedFilters = Schema.Record(Schema.String, Schema.Array(Schema.String));

const saved = Option.getOrElse(
  Schema.decodeUnknownOption(SavedFilters)(storage.get(storageKey)),
  (): typeof SavedFilters.Type => ({}),
);

const valueOf = (facet: Facet) =>
  (saved[facet.id] ?? []).filter((value) =>
    facet.options.some((option) => option.value === value),
  );

// On a phone the sidebar sits above the cards, so its filters start folded
const narrow = matchMedia("(width < 50rem)").matches;

const filters = facets.map((facet) => {
  const filter = new GwFilter();

  filter.label = facet.label;
  filter.options = facet.options;
  filter.value = valueOf(facet);
  filter.search = facet.options.length > 12 ? "always" : "never";
  filter.expanded = !narrow;
  filter.dataset.facet = facet.id;

  return filter;
});

/** The card's front, painted flat at `width`, in its own shape. */
const front = (card: Card, width: number, className: string) => {
  const { width: wide, height: tall } = sizeDimensions[sizeOf(card)];

  const picture = h("img", {
    class: className,
    alt: "",
    width: Math.round(wide * 100),
    height: Math.round(tall * 100),
    style: `aspect-ratio: ${wide} / ${tall}`,
    "data-wide": wide > tall,
  });

  void Effect.runPromiseExit(
    paintFront(card, width).pipe(
      Effect.flatMap((canvas) =>
        Effect.promise(() => canvas.convertToBlob({ type: "image/webp" })),
      ),
    ),
  ).then((painted) => {
    if (Exit.isSuccess(painted)) {
      picture.src = URL.createObjectURL(painted.value);
    }
  });

  return picture;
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
      "data-id": template.id,
    },
    h(
      "div",
      { class: "browse-feature-stand" },
      front(template.card, featureWidth, "browse-front"),
    ),
    h(
      "div",
      { class: "browse-feature-text" },
      h(
        "span",
        { class: "browse-feature-occasion" },
        `${template.card.occasion} · ${toneNames[template.tone]}`,
      ),
      h("h4", { class: "browse-feature-name" }, template.name),
      h("p", { class: "browse-feature-blurb" }, template.featured ?? ""),
      badgeRow(template.card),
    ),
  );

/** A basic template: its front, its name, and its tone and tune. */
const tile = (template: Template) => {
  const tune = tuneName(template.card);

  return h(
    "a",
    {
      class: "browse-card",
      role: "listitem",
      href: linkTo(template),
      "aria-label": `${template.name}: ${template.card.front.title}`,
      "data-id": template.id,
    },
    front(template.card, tileWidth, "browse-front"),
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

const featured = templates.filter((each) => each.featured !== undefined);
const basic = templates.filter((each) => each.featured === undefined);

// Each tile is painted once and moved between groups as the filters change
const tiles = new Map([
  ...featured.map((each) => [each.id, featureTile(each)] as const),
  ...basic.map((each) => [each.id, tile(each)] as const),
]);

/** A folding group under a heading, with a line saying what's in it. */
const group = (
  heading: string,
  description: string | undefined,
  listClass: string,
) => {
  const list = h("div", { class: listClass, role: "list" });

  const section = h(
    "gw-section",
    { heading, level: 3 },
    description === undefined
      ? undefined
      : h("p", { class: "browse-group-about" }, description),
    list,
  );

  return { section, list };
};

const setupGroups = new Map(
  setups.map((setup) => [
    setup.id,
    group(setup.heading, setup.description, "browse-features"),
  ]),
);

const occasionGroups = new Map(
  occasions.map((occasion) => [
    occasion,
    group(occasion, undefined, "browse-shelf"),
  ]),
);

const featuredPart = h(
  "section",
  { class: "browse-part", "aria-labelledby": "browse-featured" },
  h("h2", { id: "browse-featured", class: "browse-part-heading" }, "Featured"),
  h(
    "p",
    { class: "browse-part-about" },
    "Cards that do more than open: every setup Cardstock has, each ready to change and send.",
  ),
  ...[...setupGroups.values()].map((each) => each.section),
);

const basicPart = h(
  "section",
  { class: "browse-part", "aria-labelledby": "browse-basic" },
  h("h2", { id: "browse-basic", class: "browse-part-heading" }, "Templates"),
  h(
    "p",
    { class: "browse-part-about" },
    "Plain cards with the words written, by occasion. Each opens from its envelope, and any of them can take a pop-up, a tune or a cracker in the editor.",
  ),
  ...[...occasionGroups.values()].map((each) => each.section),
);

const matches = (template: Template) =>
  facets.every((facet, index) => {
    const ticked = filters[index]?.value ?? [];

    return ticked.length === 0 || ticked.includes(facet.of(template));
  });

/** Fills `groups` with the shown templates that belong in each, hiding the empty ones. */
const fill = <Key>(
  groups: ReadonlyMap<Key, ReturnType<typeof group>>,
  shown: readonly Template[],
  keyOf: (template: Template) => Key,
) => {
  for (const [key, each] of groups) {
    const inGroup = shown.filter((template) => keyOf(template) === key);

    each.list.replaceChildren(
      ...inGroup.flatMap((template) => tiles.get(template.id) ?? []),
    );
    each.section.setAttribute("count", String(inGroup.length));
    each.section.hidden = inGroup.length === 0;
  }

  return shown.length;
};

const show = () => {
  const shownFeatured = featured.filter(matches);
  const shownBasic = basic.filter(matches);

  fill(setupGroups, shownFeatured, (template) => setupOf(template.card));
  fill(occasionGroups, shownBasic, occasionOf);
  featuredPart.hidden = shownFeatured.length === 0;
  basicPart.hidden = shownBasic.length === 0;

  const shown = shownFeatured.length + shownBasic.length;

  if (shownLine !== null && shownLine !== undefined) {
    shownLine.textContent =
      shown === templates.length
        ? `${featured.length} featured and ${basic.length} templates`
        : `${shownFeatured.length} featured and ${shownBasic.length} templates of ${templates.length}`;
  }

  if (emptyState instanceof HTMLElement) emptyState.hidden = shown > 0;
};

filterBox?.replaceChildren(...filters);

results?.replaceChildren(featuredPart, basicPart);

show();

filterBox?.addEventListener("change", () => {
  storage.set(
    storageKey,
    Object.fromEntries(
      facets.map((facet, index) => [
        facet.id,
        [...(filters[index]?.value ?? [])],
      ]),
    ),
  );

  if (results !== null && results !== undefined) {
    void animateLayout(results, show);
  }
});

page?.querySelector(".browse-clear")?.addEventListener("click", () => {
  for (const filter of filters) filter.value = [];

  filterBox?.dispatchEvent(new Event("change"));
});
