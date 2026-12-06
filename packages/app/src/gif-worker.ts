/**
 * The GIF encoder's worker, built as its own entry, `gif-worker.js`, so a
 * saved GIF's colours and file are worked out off the page's thread. Its
 * body is the card package's; `gif-encoder.ts` starts it.
 */
import "@timmo001/cardstock-card/gif-worker";
