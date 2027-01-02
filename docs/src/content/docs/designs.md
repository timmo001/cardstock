---
title: Designs
description: The card designs and effects a card can use.
---

A design sets a card's paper, colours, fonts and shape. An effect plays
around it once it opens; the effects come from
[@timmo001/particles](https://github.com/timmo001/particles), which Overlay
effects for Home Assistant shares. A card can only name a design and effect that
exist, since both are listed in one registry the card format is built from.

## Designs

| Design        | For                                 |
| ------------- | ----------------------------------- |
| `christmas`   | Christmas, the first to be finished |
| `birthday`    | Birthdays                           |
| `anniversary` | Anniversaries                       |
| `any`         | Any other occasion                  |

## Effects

| Effect           | What it does                         |
| ---------------- | ------------------------------------ |
| `confetti`       | Confetti falls as it opens           |
| `snow`           | Snowflakes drift down                |
| `hearts`         | Hearts float up                      |
| `sparkle`        | Sparkles catch the light             |
| `leaves`         | Autumn leaves tumble down            |
| `petals`         | Blossom petals flutter down          |
| `stars`          | Little gold stars fall and twinkle   |
| `bubbles`        | Bubbles float up                     |
| `fireflies`      | Fireflies glow as they drift upwards |
| `balloons`       | Balloons on strings float up         |
| `embers`         | Orange sparks rise and flicker       |
| `shooting-stars` | A few shooting stars streak across   |
| `fireworks`      | Fireworks burst one after another    |

## Pop-ups

A card can have a pop-up scene, `popUp` in a spec or **Pop-up** in the
editor's Design panel: three layers of die-cut paper, tone on tone in the
design's colours with foil details, folded like a real pop-up card. Each
layer is a V-fold, fixed to both pages and rising to a ridge at the fold as
the card opens, so it stands out from the card as it turns. On a letter or
full-screen card, it rises at the foot of the view instead. A tap brings it
to life:

| `popUp`   | A tap                                                    |
| --------- | -------------------------------------------------------- |
| `tree`    | Lights the tree, twinkling                               |
| `village` | Lights the windows, house by house                       |
| `house`   | Lights the windows                                       |
| `cake`    | Blows out the candles, and another tap lights them again |
| `arch`    | Lets petals fall through the arch                        |
| `heart`   | Makes the heart beat                                     |

A saved MP4 taps it for you once it's up.

### Pop-up book

With `"opening": "pop-up"` (**Pop-up book** in the editor), the pop-up is the
whole card. It comes out of its envelope, lies open on the table, and a paper
scene unfolds across the spread, the back pieces standing first: folded
houses with roofs and chimneys, trees slotted together from crossed cut-outs,
a star on a wire, lamp posts, presents and little movers. Each piece comes to
life when tapped:

- Houses light their windows and puff smoke from the chimney.
- Trees light up and twinkle, and the star spins.
- The sleigh, balloons and hearts fly a loop and come home.
- The train runs round its track, and hurries when tapped.
- Presents pop their lids in a burst of foil, and the snowman hops.
- The cake's candles blow out with confetti, and the arch lets its petals
  fall.

The scene is the card's `popUp`, or without one the design's own: a village for
Christmas, a cake for birthdays, a heart for anniversaries and a house for
any occasion. A saved MP4 taps its pieces in turn before the message.

A tap that misses every piece does nothing, so playing with the book never
loses it. **Read the message** under it, or Enter, opens the message as a
popover over the book, and a tap anywhere hides it again.

### Winter village

`"scene": "winter-village"` (**Winter village** in the Pop-up list), or
`"opening": "world"`, opens the card and dives through it into a 3D village
at night: houses round a square with a big tree, a church with a clock and a
spire, lamp posts, a snowman, benches and woods running off into the hills.
The view circles the square slowly, and a drag looks round. A tap on a house
or the church lights its windows, or puts them out; on the tree it switches
its lights on and spins the star; on a lamp it puts it out and lights it
again; and the snowman hops. The message is the same note as on a pop-up
book. The village is painted in the design's colours: roofs and trees in its
stock, walls in its cream and doors in its accent.

### Snow globe

`"scene": "globe"` (**Snow globe** in the Pop-up list) puts a 3D snow globe
on the open book instead of a paper scene, so a card with it always opens as
a pop-up book. Inside the glass is a little village in the snow: cottages, a
tree with its star, a lamp post and a snowman. A tap on the glass shakes it,
and the snow whirls up and settles again. A tap on anything inside brings it
to life, as it does in the paper scenes.

## Music

A card can play one of the built-in tracks, with `track` in the spec, or
**Add music** in the editor, instead of music of your own from the web. Each
is a short loop that ships with Cardstock, and a card downloads only its own.

| `track`                  | Plays                         | Suits                |
| ------------------------ | ----------------------------- | -------------------- |
| `birthday-music-box`     | Happy Birthday                | Birthdays            |
| `birthday-celesta-harp`  | Happy Birthday                | Birthdays            |
| `twinkle-music-box`      | Twinkle Twinkle               | Birthdays and babies |
| `jingle-bells-chimes`    | Jingle Bells                  | Christmas            |
| `silent-night-harp`      | Silent Night                  | Christmas            |
| `winter-carol-choir`     | We Wish You a Merry Christmas | Christmas            |
| `auld-lang-syne-piano`   | Auld Lang Syne                | Any card             |
| `canon-harp-celesta`     | Canon in D                    | Anniversaries        |
| `lullaby-music-box`      | Brahms' Lullaby               | Any card             |
| `warm-felt-piano`        | A warm piano piece            | Any card             |
| `sunny-kalimba-marimba`  | A cheerful rhythm             | Any card             |
| `acoustic-hearth-guitar` | A fingerpicked waltz          | Any card             |

In the editor, **Play** beside the track lets you listen before you choose.

### Playing it yourself

Music can wait for whoever opens the card to play it, with `play` in the
spec, or **Who plays it** in the editor:

| `play`    | On the inside cover                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| `baubles` | Baubles hang inside the card; each tap swings one and plays the next few notes                             |
| `crank`   | A music box sits inside the card; the music plays as they turn its handle, and slows to a stop when let go |

Without it, the music plays by itself once the card opens, or with
`"musicStarts": "out"` (**Starts** in the editor) as soon as the card is out
of the envelope. It's always silent while the card is in the envelope. A
saved MP4 plays it through, with the baubles swinging or the handle turning.

## Adding one

Designs live in `packages/card/src/designs/<id>.ts` and effects in
`packages/card/src/effects/<id>.ts`. An agent can add one, but only as code
in a pull request for you to review.
