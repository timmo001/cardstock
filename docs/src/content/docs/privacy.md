---
title: Privacy
description: What Cardstock sends, stores and sees, and who else sees anything when a card is made or opened.
---

Cardstock has no accounts, analytics, cookies or tracking, and nothing you
make is sent to the developer. A card travels sealed whole in its link, and the
server never sees it. This page lists everywhere anything goes, so you know
who sees what.

## Summary

| What                                                       | Where it goes                       | When                                                 |
| ---------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------- |
| [The card](#the-card)                                      | Only to whoever has its link        | When you send the link                               |
| [Your cards and settings](#kept-on-your-device)            | Nowhere: they stay on your device   | Always                                               |
| [Pictures, video and music](#pictures-video-and-music)     | Fetched from the sites they're on   | Each time a card opens or you add one                |
| [The picture fetcher](#the-picture-fetcher)                | The Cardstock server and Cloudflare | Only when a site won't let other sites load its file |
| [Saved stills, MP4s and GIFs](#saved-stills-mp4s-and-gifs) | Wherever you share or save them     | When you save one                                    |
| [Agents](#agents)                                          | The agent you use and its provider  | When you ask an agent to make a card                 |
| [Requests to the sites](#the-sites)                        | Cloudflare, which hosts both sites  | Every visit                                          |

## The card

The whole card, its words, design, effects, tune and the web addresses of
its files, is compressed, encrypted with a fresh key, and put after the `#`
in its link with that key:

```text
https://cards.timmo.dev/c#<sealed card>
```

Browsers never send the part after the `#` to a server, so the Cardstock
server, Cloudflare and anything that previews the link in a chat only see
`https://cards.timmo.dev/c`. The card is opened in the browser of whoever
opens the link.

Like a shared Drive link, whoever has the link can open the card, so treat
it as you would the card itself: anyone you forward it to, and anywhere it's
posted, can read it. A sent card can't be taken back or changed. See
[Links and privacy](/links-and-privacy) for how links work.

Opening a card sends nobody a notification, and Cardstock doesn't know it
happened.

## Kept on your device

The web app keeps these in your browser's local storage, and never sends
them anywhere:

- the cards you've made, under **Cards**
- whether cards play sound, and Auto, Light or Dark
- how you left the Browse filters
- which cards you've opened, so one you come back to rests open: each as a
  fingerprint of its link, never the link itself, which would open the card
  for anyone who read it

**Edit a copy** passes the card to the editor in the tab's session storage,
which goes when the tab closes. Clearing the site's data in your browser
removes all of it. Deleting a card in the app doesn't stop a link you've
already sent.

The app's own files are cached so it starts offline. Its fonts and sounds
come with it, so opening the app loads nothing from other sites.

The [CLI](/cli) keeps only your presets, in
`~/.config/cardstock/presets.json` (or `CARDSTOCK_PRESETS`), readable only
by you. It sends them nowhere.

## Pictures, video and music

Cardstock keeps no files. A card's pictures, video and recorded music load
from their own web addresses each time it opens, so the sites they're on see
a request from whoever opens the card, with their IP address and browser, as
for any picture on a web page. Pick files from sites you're happy to have
seen that, such as the ones in [Where to find pictures](/pictures).

A tune the card plays itself, from the app's library or made up, is notes in
the card, so it loads nothing. Importing a tune by its address loads that
`.abc` file once, the same way.

`cardstock media add` and `tune import --url` load the file once from your
computer, to check it, and then only its address goes in the card.

## The picture fetcher

Some sites don't let other sites load their files. Then, and only then, the
app asks the Cardstock server at `cards.timmo.dev/api/fetch` to fetch the
file for it:

- The browser sends the file's address and a Turnstile token. Turnstile is
  Cloudflare's invisible check that the browser isn't a bot. Its script loads
  from `challenges.cloudflare.com` only for these fetches, so most cards never
  load it, and Cloudflare sees what its
  [Turnstile privacy addendum](https://www.cloudflare.com/turnstile-privacy-policy/)
  describes, such as your IP address and browser.
- The server sends the token and your IP address to Cloudflare to check it,
  then fetches the file from its site. The site sees Cloudflare's address,
  not yours.
- It only returns the kinds of file a card shows, up to 20 MB, and keeps
  nothing: the file isn't stored or cached, and the server logs nothing.
- Each IP address gets ten fetches a minute. The limit counts a SHA-256 hash
  of the address, not the address itself, and each count lasts a minute.

## Saved stills, MP4s and GIFs

**Save for a chat** makes the PNG, MP4 or GIF in your browser, then shares it
through your phone's share sheet or downloads it. It goes only where you send
it. Like the card, it shows the card's words and pictures, and the PNG and
MP4 can't be taken back once sent.

`cardstock export` does the same in a headless browser on your computer: it
loads the web app from `cards.timmo.dev`, with the card after the `#`, so the
server still never sees it, and saves the files to the folder you name.

## Agents

When an agent makes a card for you, through the [CLI, MCP or skill](/agents)
or the web app's WebMCP tools, the agent sees what you tell it and the card
it makes. Where it runs on someone else's service, that service's privacy
terms cover what you tell it. Cardstock itself has no AI and sends the agent
nothing else.

The docs' hosted MCP at `cardstock.timmo.dev/mcp` only searches and reads
these docs.

## The sites

Both [cards.timmo.dev](https://cards.timmo.dev) and this documentation site
run on Cloudflare. Cardstock sets no cookies, runs no analytics and logs
nothing of its own on either. Cloudflare keeps its standard request logs, such as
the IP address, time, path and browser of each request, as covered by
[Cloudflare's privacy policy](https://www.cloudflare.com/privacypolicy/).

## Contact

Questions about privacy go to
[the issue tracker](https://github.com/timmo001/cardstock/issues).
