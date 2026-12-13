/**
 * A Tear model of the editor's card list in localStorage: saves, deletes and
 * an entry this version can't read (as a newer version might leave), two
 * calls at a time. Saved cards stay listed until deleted, each once, and an
 * unreadable entry is never lost. Run it with
 * `bun run test:tear`.
 */
import {
  assert,
  choice,
  expect,
  host,
  test,
  type Choice,
} from "@anomaly/tear/mbt";
import { CardId, makeCard } from "@timmo001/cardstock-card";
import { Effect, Schema } from "effect";
import { deleteCard, listCards, saveCard } from "./card-store.ts";

type Act =
  | { op: "save"; id: string; title: string }
  | { op: "delete"; id: string }
  | { op: "unreadable" };

interface Snap {
  readonly ids: readonly string[];
  readonly entries: number;
}

interface State {
  /** Ids saved and not deleted since. */
  kept: string[];
  /** Entries put in that this version can't read. */
  unreadable: number;
}

const key = "cardstock:cards";
const ids = ["A".repeat(22), "B".repeat(22)];

const card = (title: string) =>
  Effect.runSync(
    makeCard({
      version: 1,
      occasion: "Christmas",
      design: "christmas",
      effect: "snow",
      front: { title },
      inside: { message: "Hi", from: "Alex" },
      media: [],
    }),
  );

const readEntries = (text: string | null) =>
  Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Array(Schema.Unknown)))(
    text ?? "[]",
  );

/** A Map in localStorage's shape, fresh for each trial. */
const memoryStorage = () => {
  const items = new Map<string, string>();

  return {
    getItem: (name: string) => items.get(name) ?? null,
    setItem: (name: string, value: string) => void items.set(name, value),
    removeItem: (name: string) => void items.delete(name),
    clear: () => items.clear(),
    key: (index: number) => [...items.keys()][index] ?? null,
    get length() {
      return items.size;
    },
  };
};

const store = host<ReturnType<typeof memoryStorage>, Act, null, Snap>({
  open: () => {
    const storage = memoryStorage();

    Object.assign(globalThis, { localStorage: storage });

    return storage;
  },
  act: async (storage, action) => {
    if (action.op === "save") {
      await Effect.runPromise(
        saveCard(CardId.make(action.id), card(action.title)),
      );
    } else if (action.op === "delete") {
      await Effect.runPromise(deleteCard(CardId.make(action.id)));
    } else {
      const entries = readEntries(storage.getItem(key));

      storage.setItem(
        key,
        JSON.stringify([...entries, { id: "from-a-newer-version" }]),
      );
    }

    return null;
  },
  observe: async (storage) => ({
    ids: (await Effect.runPromise(listCards)).map((each) => each.id),
    entries: readEntries(storage.getItem(key)).length,
  }),
});

export default test<Act, State, { store: typeof store }>({
  id: "card-store",
  maxSteps: 10,
  concurrency: 2,
  hosts: { store },
  state: () => ({ kept: [], unreadable: 0 }),
  choices(): Choice<Act>[] {
    return [
      ...ids.map((id) => choice<Act>({ op: "save", id, title: "t" })),
      ...ids.map((id) => choice<Act>({ op: "delete", id })),
      choice<Act>({ op: "unreadable" }),
    ];
  },
  act(w, action) {
    if (action.op === "save" && !w.state.kept.includes(action.id))
      w.state.kept.push(action.id);

    if (action.op === "delete")
      w.state.kept = w.state.kept.filter((id) => id !== action.id);

    if (action.op === "unreadable") w.state.unreadable += 1;

    w.hosts.store.send(action);
  },
  check(w) {
    const { ids: listed, entries } = w.snapshots.store;

    expect(new Set(listed).size, "listed-once").toEqual(listed.length);
    expect(entries - listed.length, "unreadable-kept").toEqual(
      w.state.unreadable,
    );

    for (const id of w.state.kept) {
      assert(
        listed.includes(id),
        "save-kept",
        `${id} was saved but isn't listed`,
      );
    }
  },
});
