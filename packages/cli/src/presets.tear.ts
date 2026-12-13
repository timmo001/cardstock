/**
 * A Tear model of the presets file: saves and lists, two at a time, as the
 * MCP server takes tool calls or two `cardstock` runs share the file. Every
 * save that reports success has to still be there afterwards. Run it with
 * `bun run test:tear`.
 */
import { BunServices } from "@effect/platform-bun";
import {
  assert,
  choice,
  expect,
  host,
  test,
  type Choice,
} from "@anomaly/tear/mbt";
import { Effect, FileSystem, Layer, Path, Predicate } from "effect";
import { presetList, presetSave } from "./presets.ts";
import { Settings } from "./settings.ts";

type Act = { op: "save"; name: string } | { op: "list" };

type Reply = { saved: string } | { names: string[] } | { error: string };

interface Snap {
  readonly names: readonly string[];
}

interface State {
  /** The names a save reported as saved, lowercased, as the file keys them. */
  saved: string[];
}

const names = ["Family", "family", "Work", "Friends"];

/** A fresh presets file in its own folder, for each trial. */
const openFile = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fs.makeTempDirectory({ prefix: "cardstock-presets-" });

  return Layer.mergeAll(
    Layer.succeed(
      Settings,
      Settings.of({
        server: "https://cards.timmo.dev",
        presets: path.join(folder, "presets.json"),
      }),
    ),
    BunServices.layer,
  );
}).pipe(Effect.provide(BunServices.layer));

const presets = host<
  Layer.Layer<Settings | BunServices.BunServices>,
  Act,
  Reply,
  Snap
>({
  open: () => Effect.runPromise(openFile),
  act: (layer, action) =>
    Effect.runPromise(
      (action.op === "save"
        ? presetSave(JSON.stringify({ version: 1, name: action.name })).pipe(
            Effect.map((saved): Reply => ({ saved: saved.name })),
          )
        : presetList().pipe(
            Effect.map((all): Reply => ({
              names: all.map((each) => each.name),
            })),
          )
      ).pipe(
        Effect.catch((error) =>
          Effect.succeed<Reply>({ error: String(error) }),
        ),
        Effect.provide(layer),
      ),
    ),
  observe: (layer) =>
    Effect.runPromise(
      presetList().pipe(
        Effect.map((all): Snap => ({
          names: all.map((each) => each.name.toLowerCase()),
        })),
        Effect.orElseSucceed((): Snap => ({ names: ["<unreadable>"] })),
        Effect.provide(layer),
      ),
    ),
});

export default test<Act, State, { presets: typeof presets }>({
  id: "presets",
  maxSteps: 8,
  concurrency: 2,
  hosts: { presets },
  state: () => ({ saved: [] }),
  choices(): Choice<Act>[] {
    return [
      ...names.map((name) => choice<Act>({ op: "save", name })),
      choice<Act>({ op: "list" }),
    ];
  },
  act(w, action) {
    w.hosts.presets.send(action);
  },
  reply(w, _sent, reply) {
    assert(
      !Predicate.hasProperty(reply, "error"),
      "no-error",
      Predicate.hasProperty(reply, "error") ? String(reply.error) : "",
    );

    if (
      Predicate.hasProperty(reply, "saved") &&
      Predicate.isString(reply.saved)
    ) {
      const name = reply.saved.toLowerCase();

      if (!w.state.saved.includes(name)) w.state.saved.push(name);
    }
  },
  check(w) {
    const kept = w.snapshots.presets.names;

    expect(new Set(kept).size, "names-unique").toEqual(kept.length);

    for (const name of w.state.saved) {
      assert(kept.includes(name), "save-kept", `${name} was saved but is gone`);
    }
  },
});
