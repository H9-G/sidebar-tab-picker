// A fake right side bar: one tab group whose leaves can be opened, closed and read like Obsidian's.

import SidebarTabPickerPlugin from "../src/main";
import { TabItem } from "../src/tabs";

interface Tab {
  type: string;
  state?: Record<string, unknown>;
}

let nextId = 1;

export class FakeLeaf {
  id = nextId++;
  type = "empty";
  state: Record<string, unknown> = {};
  eState: unknown = undefined;
  constructor(private ws: FakeWorkspace) {}
  getRoot(): unknown {
    return this.ws.rightSplit;
  }
  getViewState(): { type: string; state: Record<string, unknown> } {
    return { type: this.type, state: { ...this.state } };
  }
  getDisplayText(): string {
    return typeof this.state.file === "string" ? this.state.file : this.type;
  }
  getIcon(): string {
    return "";
  }
  getEphemeralState(): unknown {
    return this.eState;
  }
  setEphemeralState(s: unknown): void {
    this.eState = s;
  }
  async setViewState(vs: { type: string; state?: Record<string, unknown> }, eState?: unknown): Promise<void> {
    this.ws.opened.push(vs.type);
    // A view whose plugin is turned off cannot be opened: the leaf stays empty.
    if (!this.ws.registered.has(vs.type)) return;
    this.type = vs.type;
    this.state = { ...(vs.state ?? {}) };
    if (eState !== undefined) this.eState = eState;
  }
  detach(): void {
    this.ws.closed.push(this.type);
    this.ws.leaves = this.ws.leaves.filter((l) => l !== this);
  }
}

export class FakeWorkspace {
  rightSplit = {};
  leaves: FakeLeaf[] = [];
  registered = new Set<string>();
  /** Types closed and opened since the last `reset`, to count needless reopening. */
  closed: string[] = [];
  opened: string[] = [];

  constructor(tabs: Tab[], registered: string[]) {
    this.registered = new Set(registered);
    for (const t of tabs) {
      const leaf = new FakeLeaf(this);
      leaf.type = t.type;
      leaf.state = { ...(t.state ?? {}) };
      this.leaves.push(leaf);
    }
  }
  iterateAllLeaves(cb: (l: FakeLeaf) => void): void {
    for (const l of [...this.leaves]) cb(l);
  }
  getRightLeaf(): FakeLeaf {
    const leaf = new FakeLeaf(this);
    this.leaves.push(leaf);
    return leaf;
  }
  onLayoutReady(): void {}
  on(): unknown {
    return {};
  }
  reset(): void {
    this.closed = [];
    this.opened = [];
  }
  /** What the side bar shows: "type" or "type:file". */
  bar(): string[] {
    return this.leaves.map((l) => (typeof l.state.file === "string" ? `${l.type}:${l.state.file}` : l.type));
  }
}

export function makePlugin(ws: FakeWorkspace, items: TabItem[]): SidebarTabPickerPlugin {
  const plugin = new SidebarTabPickerPlugin({ workspace: ws } as never, {} as never);
  plugin.items = items.map((i) => ({ ...i }));
  return plugin;
}

export const item = (type: string, visible = true): TabItem => ({ type, name: type, icon: "", visible });
