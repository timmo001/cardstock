---
title: CLI
description: The cardstock CLI puts cards in their links, adds pictures by web address and exports cards.
---

The `cardstock` CLI in `packages/cli` is what agents use. A card is a card
spec, JSON you keep where you like, and it goes out as its link, with the
whole card sealed in it. There are no accounts or keys to set up. Every
command that returns data takes `--json`.

| Command                                 | What it does                                      |
| --------------------------------------- | ------------------------------------------------- |
| `cardstock template list`               | The ready-made cards on the app's Browse page     |
| `cardstock card shuffle`                | A random card for `--occasion` and `--tone`       |
| `cardstock card link`                   | The card's link, with the whole card sealed in it |
| `cardstock card read --link <link>`     | The spec of the card in a link, to change         |
| `cardstock tune list`, `make`, `import` | Tunes the card plays itself, new or from ABC      |
| `cardstock media add --url <address>`   | Adds a picture, video or sound from the web       |
| `cardstock preset save`, `preset list`  | Starting points for new cards, on this device     |
| `cardstock export`                      | Saves a card with `--still`, `--mp4` or `--gif`   |
| `cardstock status`                      | Whether the server answers, and its version       |
| `cardstock agent tools --json`          | The Code Mode manifest; see [Agents](/agents)     |
| `cardstock mcp`                         | Serves the same operations over MCP on stdio      |

A card spec goes to `card link`, `media add` and `export` as `--spec '<json>'`
or `--file <path>`.

Run it from the repository with `bun packages/cli/src/cli.ts`. Links open on
cards.timmo.dev; `CARDSTOCK_SERVER` points them at another Cardstock, such as
one running locally.

## The card in its link

`cardstock card link --spec '<json>'` (or `--file`) seals the whole card into
its link and prints it, with nothing stored anywhere. Whoever has the link can
open the card, and it can't be stopped or changed once it's sent: change the
spec and make a new link instead. See [Links and privacy](/links-and-privacy).

It prints the card's address in the editor too, `edit` in its JSON: the same
sealed card, opened in the web app as a new card to carry on with there.
The editor takes the card out of the address as it opens it.

`cardstock card read --link <link>` opens the card sealed in a link and
prints its spec, to change and make a new link from.

## Tunes

`cardstock tune list` lists the tunes the app plays itself, with no file:
carols, Happy Birthday, Auld Lang Syne, lullabies, Canon in D and more, each
with the `tune` to put in a spec, and what a tune can be played on.
`cardstock tune make` makes up a new one: `--mood` is `calm`, `bright`,
`festive`, `dreamy`, `playful` or `spooky`, `--instrument` picks what it's
played on, and the same `--seed` makes the same tune again. Put the `tune` it
prints in the spec, in place of `music`. See [Designs](/designs#tunes).

`cardstock tune import --file tune.abc` reads a tune written in ABC
notation, or `--url` the address of an `.abc` file, and prints it as a
`tune` the same way. [Where to find tunes](/tunes) lists sites to find them
on.

## Status

`cardstock status` says whether the server answers and which version it is.
It never says whether a card was opened: nothing tells anyone that. Add
`--json` for an agent.

## Shuffle

`cardstock card shuffle` picks a whole card at random: a design, colourway,
effect and words that suit the occasion. `--occasion` says what it's for, as
you'd type it, such as `"Mum's 60th"`, which it reads as a birthday; without
it any cheerful occasion will do. `--tone` is one of `funny`, `cheeky`,
`punny`, `dry`, `heartfelt` or `sweet`. Sad occasions, such as sympathy, stay
heartfelt whatever you ask. It prints the spec to change and put in its link.
The words come from lists in the card package, with no AI anywhere.

## Saving for chats

`cardstock export --file <spec>` saves a card as files to send in a chat:
`--still` for a PNG of the front, `--mp4` and `--gif` for the card opening.
The MP4 has the card's sounds and music; a GIF has none. Without any of them
it saves all three. `--out <folder>` says where, the current folder
otherwise. A card only draws in a browser, so the CLI opens
the app's export page in headless Chromium with the card in the link's
fragment, as a link carries it, and makes the files with the same code as
the app's Save for a chat. Install the browser once with
`bunx playwright-core install chromium-headless-shell`.

## Templates

`cardstock template list` shows the ready-made cards from the app's Browse
page, each with its id, category, tone and the spec it starts as. The
featured ones, which show off each setup a card can have, say so, with a
`featured` line on what they do in `--json`. Start a
spec from one and change what you like; changing a template later changes no
one's card.

A spec can also name a `palette`, one of its design's colourways, such as
`red` or `midnight` for Christmas. Without one, the card takes the design's
own colours.

An `art` picks the artwork on the front, one of its design's:

| Design       | Artworks                                                                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Christmas    | `wreath`, `tree` (an engraved tree), `baubles` (three hanging from the top edge), `star` (a star of rays), `snowfall` (snow over hills) |
| Birthday     | `confetti`, `candles`, `balloons`, `bunting`                                                                                            |
| Anniversary  | `rings`, `arch` (an arch of leaves round the title), `ampersand`                                                                        |
| Any occasion | `sprigs`, `stems`, `sun` (rising over a horizon), `circles`                                                                             |

Without one, the card takes the design's first, so a card made before there
was a choice keeps its front.

`"frost": true` brings the front out of its envelope frosted over. The
reader wipes it clear with a finger before it opens, or clears it a patch at
a time with taps or Enter, so no one has to drag.

A `parcel` list plays pass the parcel: the envelope comes wrapped in a layer
of paper for each line, up to five, each up to 80 characters, in the card's
colours with a foil ribbon. A tap passes it round while the card's music
plays; the music stops by itself after a few seconds, and the next tap tears
off a layer to show its line. There's no timer and no losing, **Skip the
game** takes all the wrapping off, and a page, with no envelope, can't have
one.

```json
"parcel": ["Nearly there. Keep going.", "Not this one either.", "Last layer. Merry Christmas!"]
```

With a `tune`, a `strips` list of three to six lines plays Out of Order. The
tune is cut into a strip of paper for each line, printed with its notes, and
laid over the envelope out of order. A tap on a strip plays its bit of the
tune and picks it up, and a tap on another swaps them. Once they're in order
the whole tune plays and each strip turns over to show its line, so the lines
read on from one to the next. **Skip the game** is there from the start.

```json
"strips": ["Dashing through", "the snow, to say", "Merry Christmas,", "from all of us."]
```

With a `popUp`, a `hidden` list tucks up to three small paper things behind
it: a `heart`, `star`, `key`, `bird`, `ring` or `letter`, each with an
optional `note` of up to 80 characters. They stay out of sight till the
reader taps the pop-up, or presses Enter, and each tap draws out the next,
with its note under the card:

```json
"hidden": [
  { "thing": "key", "note": "To the new place. Come for New Year?" },
  { "thing": "letter" }
]
```

An `ink` is a signature, or a small drawing, made with a finger in the web
app's editor and drawn where the card signs off, in place of the typed name.
Its strokes are packed points, so it comes from someone drawing it, not from
a spec; a card copied with one keeps it.

A `light` lights the card once its envelope's opened: `string` drapes a
string of small warm bulbs above it, which come on one after another along
the wire, and `candles` stands a slim candle either side of it. Leave it out
for none.

An `on` gives the day the card is for, as `YYYY-MM-DD`, such as `2026-12-25`.
Its envelope then wears a foil postmark with the date. Until that day, by the
device's clock, it also comes wrapped in a paper band saying "Not before 25
December", and a tap says what day it's for rather than opening it, with
**Open it early** beside it. It's never locked: anyone can change their
clock, and the message stays a tap away. Without one, the card is for any
day.

With an `on`, an `advent` list makes an advent calendar: a line for each
door, up to 25, each up to 80 characters. The doors count down to the day,
the last opening the day before it, and the calendar lies over the envelope
till then. Doors for days gone by stand open, today's waits to be opened, and
a later one says when it opens. **Advent calendar** brings it back after it's
closed, and on the day itself.

```json
"on": "2026-12-25",
"advent": ["The first one. Twenty-three to go.", "…", "Tomorrow."]
```

A `size` sets the card's shape: `portrait`, `landscape`, `square` or `tall`.
Without one, the card is portrait. The design lays itself out to suit, and a
still of a wide card lies on its side.

An `opening` sets how it opens. `card`, the default, comes out of its
envelope and opens. `grow` opens the same way, then a tap grows it into a
full view: the message filling the screen over its picture or video, with
its effect falling in front. `letter` goes from the envelope straight to that
full view, and `page` is only the full view, with no card at all. A still of
a page is its full view. `pop-up` is a pop-up book: the card lies open on the
table and a paper scene unfolds across the whole spread, with the message in
the full view after it. `world` opens the card and dives into a 3D scene to
look round.

`"cracker": true` lays a Christmas cracker beside the envelope, with any of
those but `page`. It's pulled, or tapped, first: it snaps with a bang and
confetti, and a creased slip lands beside the envelope, which a tap throws
away. The card stays in its envelope and opens as it would without one. The
slip has its own words, apart from the message: the card's `joke`, a joke or
a line of your own, or one of Cardstock's jokes without it.

`"footnote": true` lists the web addresses its pictures, video and music load
from, small on the back of the card. Without it, the back credits nobody.

## Presets

A preset is what you reuse from card to card, saved under a name, such as
`Family birthdays`: a design, an effect, a sign-off (`from`) and a tone for
the words, all optional. `cardstock preset save --spec '<json>'` (or `--file`)
saves one, and saving under a name that's taken replaces it.
`cardstock preset list` shows them. They're kept on this device, in
`~/.config/cardstock/presets.json`, readable only by you, and never sent
anywhere. `CARDSTOCK_PRESETS` points at another file.

```json
{
  "version": 1,
  "name": "Family birthdays",
  "design": "birthday",
  "effect": "confetti",
  "from": "Love, Sam x",
  "tone": "warm, a little cheeky"
}
```

## Pictures and music

`cardstock media add --file <spec> --url <address>` adds a picture, video or
sound at a public web address, such as a free one from
[Where to find pictures](/pictures). It's checked once, that it loads, is a
kind a card shows and is under 20 MB, then the card loads it from there each
time it opens, so it travels in the card's link. A spec in `--file` is changed
in place; one given with `--spec` comes back changed.

A video (MP4 or WebM) plays, muted and looping, wherever a picture would, and
its sound follows the card's sound button. An SVG on a card is shown as a
picture, so it can't run anything. A picture becomes the front and a sound
the music, unless `--as front`, `--as inside`, `--as background` or
`--as music` says otherwise, and it replaces the one before. `--as background`
fills the page behind the card with a picture or looping video, dimmed a
little so the card stands out, in the viewer, the editor and saved files
alike. To use the front's own file as the background too, set `background` to
its media id in the spec. `--fit` says where a picture sits: `frame` puts it
in the design's frame on the front, or framed on the inside cover (the
default), `fill` fills the whole front with the title over it, or the whole
inside cover, and `behind` washes it into the paper behind the design or the
message.

`--as picture` lays one more picture over the ones already there, rather than
replacing one, on the page `--on` names: `front`, `left` (the inside cover) or
`right` (the page with the message). Run it again for each picture; later
ones lie on top. With `--fit frame`, boxes on one page share it, and on the
right page they sit in a band above the message. A page plays one video at a
time. In the spec they're the card's `pictures`:

```json
"pictures": [
  { "image": "<media id>", "on": "front", "fit": "fill" },
  { "image": "<media id>", "on": "right" }
]
```

When the site won't let other sites load its files, the app fetches it
through the Cardstock server instead, behind a Turnstile check.
