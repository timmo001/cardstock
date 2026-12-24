/**
 * Clicks through the built demo in a headless Chrome: it opens the card by a
 * press and by the keyboard, reloads to find it sealed again, and checks a
 * cancelled press leaves it so, failing on a page error, a console error, a
 * failed request or one that leaves the demo's folder.
 */
import path from "node:path";
import { BunRuntime, BunServices } from "@effect/platform-bun";
import { Console, Data, Effect, FileSystem, Schedule, Schema } from "effect";
import { buildDemo } from "../src/build-demo.ts";

const base = "/embeds/demo/";

class ClickThroughError extends Data.TaggedError("ClickThroughError")<{
  readonly message: string;
}> {}

/** What Chrome reports, as far as the checks read it. */
const RequestSent = Schema.Struct({
  data: Schema.Struct({ request: Schema.Struct({ url: Schema.String }) }),
});

const Response_ = Schema.Struct({
  data: Schema.Struct({
    response: Schema.Struct({ url: Schema.String, status: Schema.Number }),
  }),
});

const LoadingFailed = Schema.Struct({
  data: Schema.Struct({ errorText: Schema.String }),
});

const LogEntry = Schema.Struct({
  data: Schema.Struct({
    entry: Schema.Struct({ level: Schema.String, text: Schema.String }),
  }),
});

const Thrown = Schema.Struct({ data: Schema.Unknown });

const contentTypes = new Map([
  [".css", "text/css"],
  [".html", "text/html"],
  [".js", "text/javascript"],
  [".mp3", "audio/mpeg"],
  [".svg", "image/svg+xml"],
  [".woff2", "font/woff2"],
]);

/** The demo's files, as the docs site serves them, and nothing else. */
const server = Effect.fn("server")(function* (folder: string) {
  const fs = yield* FileSystem.FileSystem;
  const names = yield* fs.readDirectory(folder, { recursive: true });
  const files = new Map<string, Blob>();

  for (const name of names) {
    const type = contentTypes.get(path.extname(name));

    // Folders have no extension
    if (type === undefined) continue;

    const bytes = yield* fs.readFile(path.join(folder, name));

    files.set(name, new Blob([Uint8Array.from(bytes)], { type }));
  }

  return yield* Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch: (request) => {
          const { pathname } = new URL(request.url);

          const file = pathname.startsWith(base)
            ? files.get(pathname.slice(base.length) || "index.html")
            : undefined;

          return file === undefined
            ? new Response(null, { status: 404 })
            : new Response(file);
        },
      }),
    ),
    (running) => Effect.promise(() => running.stop(true)),
  );
});

const clickThrough = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const folder = yield* fs.makeTempDirectoryScoped();

  yield* Effect.promise(() => buildDemo(folder));

  const home = new URL(base, (yield* server(folder)).url).href;
  const problems: string[] = [];

  const view = yield* Effect.acquireRelease(
    Effect.sync(
      () =>
        new Bun.WebView({
          backend: {
            type: "chrome",
            argv: [
              // The card's drawn with WebGL, in software where there's no GPU
              "--use-angle=swiftshader",
              "--enable-unsafe-swiftshader",
              // A CI runner has no sandbox to give Chrome
              ...(process.env["CI"] === undefined ? [] : ["--no-sandbox"]),
            ],
          },
          width: 1280,
          height: 800,
          console: (type, ...args) => {
            if (type === "error") problems.push(`console: ${args.join(" ")}`);
          },
        }),
    ),
    (opened) => Effect.sync(() => opened.close()),
  );

  const evaluate = (script: string) =>
    Effect.promise(() => view.evaluate(script));

  const until = (what: string, script: string) =>
    evaluate(script).pipe(
      Effect.repeat({
        until: (found) => Boolean(found),
        schedule: Schedule.spaced("100 millis"),
      }),
      Effect.timeoutOrElse({
        duration: "30 seconds",
        orElse: () =>
          Effect.fail(
            new ClickThroughError({
              message: [`Never showed: ${what}`, ...problems].join("\n"),
            }),
          ),
      }),
    );

  // The page is on about:blank until it has somewhere to be
  yield* Effect.promise(() => view.navigate("about:blank"));

  for (const domain of ["Network", "Runtime", "Log", "Page"]) {
    yield* Effect.promise(() => view.cdp(`${domain}.enable`));
  }

  // Window errors that nothing threw, such as a file that wouldn't load
  yield* Effect.promise(() =>
    view.cdp("Page.addScriptToEvaluateOnNewDocument", {
      source: `addEventListener("error", (event) => console.error("window error", event.message ?? event.target?.src ?? ""), true);`,
    }),
  );

  let requests = 0;

  view.addEventListener("Network.requestWillBeSent", (event) => {
    const { url } = Schema.decodeUnknownSync(RequestSent)(event).data.request;

    requests += 1;

    if (!/^(?:data|blob):/u.test(url) && !url.startsWith(home)) {
      problems.push(`left the demo: ${url}`);
    }
  });
  view.addEventListener("Network.responseReceived", (event) => {
    const { url, status } =
      Schema.decodeUnknownSync(Response_)(event).data.response;

    if (status >= 400) problems.push(`${String(status)}: ${url}`);
  });
  view.addEventListener("Network.loadingFailed", (event) => {
    const { errorText } = Schema.decodeUnknownSync(LoadingFailed)(event).data;

    problems.push(`failed request: ${errorText}`);
  });
  view.addEventListener("Runtime.exceptionThrown", (event) => {
    const { data } = Schema.decodeUnknownSync(Thrown)(event);

    problems.push(`page error: ${JSON.stringify(data)}`);
  });
  view.addEventListener("Log.entryAdded", (event) => {
    const { entry } = Schema.decodeUnknownSync(LogEntry)(event).data;

    if (entry.level === "error") problems.push(`log: ${entry.text}`);
  });

  const hint = `(document.querySelector(".player-hint")?.textContent ?? "")`;

  const shownHint = evaluate(hint).pipe(Effect.map(String));

  const sealed = until(
    "the sealed card",
    `document.querySelector(".viewer-loading[hidden]") !== null && ${hint} !== ""`,
  ).pipe(Effect.andThen(shownHint));

  const movedOn = (from: string) =>
    until("the card opening", `${hint} !== ${JSON.stringify(from)}`);

  yield* Effect.promise(() => view.navigate(home));

  const first = yield* sealed;

  yield* Effect.promise(() => view.click(640, 400));
  yield* movedOn(first);

  yield* Effect.promise(() => view.reload());

  if ((yield* sealed) !== first) {
    problems.push("reloading didn't seal the card again");
  }

  // As when a swipe starting on the card becomes the docs page's scroll
  for (const [type, touchPoints] of [
    ["touchStart", [{ x: 640, y: 400 }]],
    ["touchCancel", []],
  ] as const) {
    yield* Effect.promise(() =>
      view.cdp("Input.dispatchTouchEvent", {
        type,
        touchPoints: [...touchPoints],
      }),
    );
  }

  if ((yield* shownHint) !== first) {
    problems.push("a cancelled press opened the card");
  }

  yield* evaluate(`document.querySelector(".viewer-card").focus()`);
  yield* Effect.promise(() => view.press("Enter"));
  yield* movedOn(first);

  yield* until(
    "Edit a copy, turned off",
    `document.querySelector(".viewer-edit")?.shadowRoot?.querySelector("button")?.getAttribute("aria-disabled") === "true"`,
  );
  yield* evaluate(
    `document.querySelector(".viewer-edit").shadowRoot.querySelector("button").focus()`,
  );
  yield* Effect.promise(() => view.press("Enter"));
  yield* until(
    "why editing is off",
    `document.querySelector("gw-toaster") !== null`,
  );

  if ((yield* evaluate("location.href")) !== home) {
    problems.push("Edit a copy went somewhere");
  }

  const kept = yield* evaluate(
    `Object.keys({ ...localStorage, ...sessionStorage }).filter((key) => !/^cardstock-demo:(?:theme|muted)/.test(key)).join()`,
  );

  if (kept !== "") problems.push(`kept in storage: ${String(kept)}`);

  if (requests === 0) {
    problems.push("no requests were seen, so none were checked");
  }

  if (problems.length > 0) {
    return yield* new ClickThroughError({ message: problems.join("\n") });
  }
});

clickThrough.pipe(
  Effect.andThen(Console.log("Clicked through the demo")),
  Effect.scoped,
  Effect.provide(BunServices.layer),
  BunRuntime.runMain,
);
