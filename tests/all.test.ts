import assert from "node:assert/strict";
import { discover, followUser, move, plan, reorderPlan, sanitizeItems, syncOrder } from "../src/tabs";
import { allDicts, detectLanguage, tr } from "../src/i18n";
import { FakeWorkspace, item, makePlugin } from "./fake-workspace";

let passed = 0;
let failed = 0;
const queue: [string, () => unknown][] = [];
const test = (name: string, fn: () => unknown) => queue.push([name, fn]);

const items = [
  { type: "backlink", name: "Backlinks", icon: "links-coming-in", visible: true },
  { type: "outline", name: "Outline", icon: "list", visible: false },
  { type: "tag", name: "Tags", icon: "tags", visible: true },
];

test("new tabs in the side bar are added as shown; names are refreshed", () => {
  const out = discover(items, [
    { type: "outline", name: "アウトライン", icon: "list" },
    { type: "checkbox-reminder-list", name: "リマインダー", icon: "alarm-clock" },
  ]);
  assert.equal(out.length, 4);
  assert.equal(out[1].name, "アウトライン");
  assert.equal(out[1].visible, false, "a hidden tab stays hidden");
  assert.deepEqual(out[3], { type: "checkbox-reminder-list", name: "リマインダー", icon: "alarm-clock", visible: true });
  assert.equal(items[1].name, "Outline", "input is not changed");
});
test("plan opens missing shown tabs and closes hidden ones", () => {
  assert.deepEqual(plan(items, ["outline", "backlink", "file-explorer"]), { open: ["tag"], close: ["outline"] });
});
test("tabs closed or opened by hand are followed, but not the plugin's own changes", () => {
  const before = new Set(["backlink", "tag"]);
  const after = new Set(["tag", "outline"]);
  const out = followUser(items, before, after, new Set());
  assert.deepEqual(out.map((i) => i.visible), [false, true, true]);
  const ours = followUser(items, before, after, new Set(["backlink", "outline"]));
  assert.deepEqual(ours.map((i) => i.visible), [true, false, true]);
});
test("moving items", () => {
  assert.deepEqual(move(["a", "b", "c"], 2, 0), ["c", "a", "b"]);
  assert.deepEqual(move(["a", "b", "c"], 0, 5), ["b", "c", "a"]);
});
test("saved data is cleaned", () => {
  const out = sanitizeItems([{ type: "a", visible: false }, { type: "a" }, { name: "x" }, null, { type: "b", name: "B", icon: 3 }]);
  assert.deepEqual(out, [
    { type: "a", name: "a", icon: "", visible: false },
    { type: "b", name: "B", icon: "", visible: true },
  ]);
  assert.deepEqual(sanitizeItems("junk"), []);
  assert.equal(tr("ja", "showAll"), "すべて表示");
});
test("reordering reopens only the tabs from the first one out of place", () => {
  assert.deepEqual(reorderPlan(["a", "b", "c", "d"], ["a", "b", "d", "c"]), [3, 2]);
  assert.deepEqual(reorderPlan(["a", "b"], ["a", "b"]), []);
  assert.deepEqual(reorderPlan(["b", "a"], ["a", "b"]), [1, 0]);
  assert.deepEqual(reorderPlan(["a"], ["a", "b"]), [], "a missing tab does not move the others");
  assert.deepEqual(reorderPlan(["a", "c", "b"], ["a", "b", "c"]), [2, 1]);
});
test("tabs of the same type are moved one by one and kept together", () => {
  // backlink, note 1, outline, note 2 -> outline first: every tab is kept, the notes stay in their order.
  assert.deepEqual(reorderPlan(["backlink", "markdown", "outline", "markdown"], ["outline", "backlink", "markdown"]), [2, 0, 1, 3]);
  // Two notes spread out by hand are left alone while the first of each type is in order.
  assert.deepEqual(reorderPlan(["markdown", "outline", "markdown"], ["markdown", "outline"]), []);
  // Tabs that are not in the list are not touched.
  assert.deepEqual(reorderPlan(["x", "b", "a"], ["a", "b"]), [2, 1]);
});
test("[side bar] reordering keeps two notes and two tabs of the same type", async () => {
  const ws = new FakeWorkspace(
    [{ type: "backlink" }, { type: "markdown", state: { file: "n1.md" } }, { type: "outline" }, { type: "markdown", state: { file: "n2.md" } }],
    ["backlink", "markdown", "outline"]
  );
  const p = makePlugin(ws, [item("backlink"), item("markdown"), item("outline")]);
  await p.reorder([item("outline"), item("backlink"), item("markdown")]);
  assert.deepEqual(ws.bar(), ["outline", "backlink", "markdown:n1.md", "markdown:n2.md"]);

  const g = new FakeWorkspace([{ type: "localgraph", state: { file: "a.md" } }, { type: "localgraph", state: { file: "b.md" } }, { type: "tag" }], ["localgraph", "tag"]);
  g.leaves[1].eState = { scroll: 40 };
  const q = makePlugin(g, [item("localgraph"), item("tag")]);
  await q.reorder([item("tag"), item("localgraph")]);
  assert.deepEqual(g.bar(), ["tag", "localgraph:a.md", "localgraph:b.md"]);
  assert.deepEqual(g.leaves[2].eState, { scroll: 40 }, "scroll position and such are kept");
});
test("[side bar] a single note in the side bar keeps its file when moved", async () => {
  const ws = new FakeWorkspace([{ type: "markdown", state: { file: "n1.md" } }, { type: "outline" }], ["markdown", "outline"]);
  const p = makePlugin(ws, [item("markdown"), item("outline")]);
  await p.reorder([item("outline"), item("markdown")]);
  assert.deepEqual(ws.bar(), ["outline", "markdown:n1.md"]);
});
test("[side bar] a shown tab whose plugin is off does not make the tabs after it reopen", async () => {
  const ws = new FakeWorkspace([{ type: "a" }, { type: "b" }, { type: "c" }], ["a", "b", "c"]);
  const p = makePlugin(ws, [item("a"), item("x"), item("b"), item("c")]);
  for (let n = 0; n < 3; n++) {
    ws.reset();
    await p.apply();
    assert.deepEqual(ws.bar(), ["a", "b", "c"]);
    assert.deepEqual(ws.closed.filter((t) => t !== "empty"), [], "no tab is closed");
  }
  // When its plugin is back, the tab opens in its place.
  ws.registered.add("x");
  await p.apply();
  assert.deepEqual(ws.bar(), ["a", "x", "b", "c"]);
});
test("[side bar] hiding, showing and moving still work", async () => {
  const ws = new FakeWorkspace([{ type: "a" }, { type: "b" }, { type: "b" }, { type: "c" }], ["a", "b", "c", "d"]);
  const p = makePlugin(ws, [item("a"), item("b"), item("c"), item("d", false)]);
  await p.setVisible("b", false);
  assert.deepEqual(ws.bar(), ["a", "c"], "hiding a type closes all its tabs");
  await p.setVisible("d", true);
  assert.deepEqual(ws.bar(), ["a", "c", "d"]);
  await p.reorder([item("d"), item("a"), item("b", false), item("c")]);
  assert.deepEqual(ws.bar(), ["d", "a", "c"]);
  ws.reset();
  await p.apply();
  assert.deepEqual([ws.closed, ws.opened], [[], []], "nothing changes when the side bar already matches");
});
test("moving tabs by hand in the side bar reorders the list; hidden tabs keep their place", () => {
  const out = syncOrder(items, ["tag", "backlink"]);
  assert.deepEqual(out.map((i) => i.type), ["tag", "outline", "backlink"]);
});
test("every language has every message, and languages are detected like Open Mode Control", () => {
  const dicts = allDicts();
  const keys = Object.keys(dicts.en).sort();
  for (const [lang, d] of Object.entries(dicts)) {
    assert.deepEqual(Object.keys(d).sort(), keys, lang);
    for (const k of keys) assert.ok((d as Record<string, string>)[k].trim() !== "", `${lang}.${k}`);
  }
  assert.equal(Object.keys(dicts).length, 8);
  assert.equal(detectLanguage("ja"), "ja");
  assert.equal(detectLanguage("zh-TW"), "zh-TW");
  assert.equal(detectLanguage("zh"), "zh-CN");
  assert.equal(detectLanguage("de-AT"), "de");
  assert.equal(detectLanguage("ru"), "en");
  assert.equal(detectLanguage(undefined), "en");
});

(async () => {
  for (const [name, fn] of queue) {
    try {
      await fn();
      passed++;
      console.log("ok   " + name);
    } catch (e) {
      failed++;
      console.error("FAIL " + name + "\n     " + String((e as Error).message).split("\n").join("\n     "));
    }
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
