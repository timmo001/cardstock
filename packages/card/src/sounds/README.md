# Sounds

Every sound here is made from code with [blood-sound](https://github.com/anomalyco/blood-sound) 0.2.0 (MIT). No recordings are sampled from anywhere else: only blood-sound's MIT, CC0 1.0 and unrestricted instrument voices and effect presets, in its modelled rooms, with no CC BY impulse responses. The scores are in [`audio/scores/`](../../../../audio/scores), and blood-sound's [third-party notices](https://github.com/anomalyco/blood-sound/blob/v0.2.0/THIRD-PARTY-NOTICES.md) cover its instrument tables.

The tunes are traditional or out of copyright, or written for Cardstock, and the arrangements are Cardstock's own.

## Music

Seamless loops in `tracks/`, mastered to -21 LUFS.

| File                         | Tune                          | Voices                    |
| ---------------------------- | ----------------------------- | ------------------------- |
| `birthday-music-box.m4a`     | Happy Birthday to You         | music box                 |
| `birthday-celesta-harp.m4a`  | Happy Birthday to You         | celesta, concert harp     |
| `twinkle-music-box.m4a`      | Twinkle Twinkle Little Star   | music box                 |
| `jingle-bells-chimes.m4a`    | Jingle Bells                  | hand chimes, glockenspiel |
| `silent-night-harp.m4a`      | Silent Night                  | celesta, concert harp     |
| `winter-carol-choir.m4a`     | We Wish You a Merry Christmas | choir, felt upright piano |
| `auld-lang-syne-piano.m4a`   | Auld Lang Syne                | felt upright piano        |
| `canon-harp-celesta.m4a`     | Pachelbel's Canon in D        | concert harp, celesta     |
| `lullaby-music-box.m4a`      | Brahms' Lullaby               | music box, folk harp      |
| `warm-felt-piano.m4a`        | Original                      | felt grand piano          |
| `sunny-kalimba-marimba.m4a`  | Original                      | kalimba, marimba          |
| `acoustic-hearth-guitar.m4a` | Original                      | nylon guitar              |

## Paper sounds

| File        | Preset        | Plays when                  |
| ----------- | ------------- | --------------------------- |
| `flap.m4a`  | `page_turn`   | The envelope's flap opens   |
| `slide.m4a` | `paper_slide` | The card slides out         |
| `open.m4a`  | `page_turn`   | The cover turns open        |
| `snap.m4a`  | `small_pop`   | The Christmas cracker snaps |

## Rendering

With a writable blood-sound 0.2.0 checkout, Blood and ffmpeg:

```sh
BLOOD_SOUND_ROOT=path/to/blood-sound bun audio/render.ts
```

It renders, encodes (96 kbps stereo 48 kHz AAC) and checks loudness, true peak and loop seams, without playing anything.
