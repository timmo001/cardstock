/**
 * Starts the worker a saved GIF is encoded in, `gif-worker.js`, for
 * `exportCard`'s `gifWorker`. Kept apart from the worker's own entry, which
 * would otherwise come into the page with it.
 */
export const startGifWorker = () =>
  new Worker("/gif-worker.js", { type: "module" });
