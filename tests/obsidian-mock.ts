// A small stand-in for the parts of Obsidian the plugin uses, so main.ts can run in the tests.

export class Notice {
  constructor(public message: string) {}
}

export class PluginSettingTab {
  constructor(public app: unknown, public plugin: unknown) {}
  update(): void {}
}

export class Plugin {
  private data: unknown = null;
  constructor(public app: any, public manifest: unknown) {}
  async loadData(): Promise<unknown> {
    return this.data;
  }
  async saveData(d: unknown): Promise<void> {
    this.data = JSON.parse(JSON.stringify(d));
  }
  addSettingTab(): void {}
  addCommand(): void {}
  registerEvent(): void {}
}

export class WorkspaceLeaf {}

export const setIcon = (): void => {};
export const getLanguage = (): string => "en";
