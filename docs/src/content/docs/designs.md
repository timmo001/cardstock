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

## Tunes

A card can play a tune the app makes itself, in place of a track from the
web. Nothing is recorded: the instruments are built from the browser's Web
Audio, and the tune's notes travel in the card's link, so it plays the same
in the viewer, the editor and a saved MP4.

The app knows these by heart, each with chords under the melody:

| Tune                             | Suits                             |
| -------------------------------- | --------------------------------- |
| Jingle Bells                     | Christmas                         |
| We Wish You a Merry Christmas    | Christmas                         |
| Deck the Halls                   | Christmas                         |
| Silent Night                     | Christmas                         |
| Joy to the World                 | Christmas                         |
| Carol of the Bells               | Christmas                         |
| Auld Lang Syne                   | New Year, leaving, retirement     |
| Happy Birthday                   | Birthdays                         |
| Twinkle Twinkle Little Star      | New babies, birthdays             |
| Brahms' Lullaby                  | New babies                        |
| Ode to Joy                       | Congratulations, thanks, new jobs |
| Canon in D                       | Weddings, engagements             |
| Greensleeves                     | Valentine's Day, anniversaries    |
| Für Elise                        | Anything                          |
| In the Hall of the Mountain King | Halloween                         |

**Make one up** writes a new tune in a mood: calm, bright, festive, dreamy,
playful or spooky. It's yours: the card keeps its notes, not how it was made.

**Write a tune** opens a two-octave keyboard to write your own, a note at a
time: pick how long the next note lasts (short, a beat or long), tap a key
to add it and hear it, add rests, undo, and pick a speed. **Listen** plays it
through, and **Use it** makes it the card's tune. **Write**, beside Import
under the music, carries on from it.

**Import a tune in ABC** brings in any tune written in ABC notation, from
the sites in [Where to find tunes](/tunes) or your own.

Each plays on a music box, celesta, handbells, glockenspiel, marimba,
kalimba, toy piano, harp, choir or chiptune.

### Playing it by hand

A tune can wait for whoever opens the card to play it, with `play` in the
spec, or **Plays** in the tune's menu in the editor:

| `play`    | What they do                                                                                               |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| `baubles` | Baubles hang inside the card; each tap swings one and plays the tune's next note, so anyone plays it right |
| `crank`   | A music box sits inside the card; the tune plays as fast as they turn its handle, and coasts when let go   |

Without it, the tune plays by itself once the card opens, or with
`"musicStarts": "out"` (**Starts** in the music's menu) as soon as the card
is out of its envelope, over its front. It's always silent in the envelope. They hang on the
inside cover of a card, and on the full view of a letter or a full-screen
card. A saved MP4 plays the tune at its tempo, with the baubles swinging or
the handle turning in time.

In a spec, a tune is its instrument, tempo in beats a minute, the melody and
optional chords:

```json
{
  "instrument": "music-box",
  "tempo": 132,
  "notes": "E5 E5 E5:2 E5 E5 E5:2 E5 G5 C5:1.5 D5:.5 E5:4",
  "chords": "C:4 C:4 C:4 C:4"
}
```

Each note is a pitch and octave, such as `E5`, `F#4` or `Bb3`, or `-` for a
rest, with its length in beats after a colon, and one beat without it. A
chord is a root and kind, such as `C`, `Am`, `G7`, `Fmaj7`, `Bdim` or
`Dsus4`, with its length the same way. Under the melody, a struck
instrument breaks each chord up, one note a beat, and the choir and chiptune
hold it.

### Played in by hand

In the editor, **Your playing** under the music opens a pad to play the tune
in yourself: each tap, or press of Space, plays its next note, in your own
time. Keep it, and the card plays it back the way you played it, with the
chords moved to stay under the melody. Stop early and the rest follows at
your speed. **As written** puts it back.

Your timing is written into the lengths of the notes, so the card needs
nothing new to play it, and the tune is marked `"hand": true`. It can't be
written by hand in a spec: it comes from someone playing it.

## Adding one

Designs live in `packages/card/src/designs/<id>.ts` and effects in
`packages/card/src/effects/<id>.ts`. An agent can add one, but only as code
in a pull request for you to review.
