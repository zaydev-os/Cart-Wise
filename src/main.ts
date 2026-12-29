import { Plugin, WorkspaceLeaf } from "obsidian";
import {
  CartWiseConfig,
  CartWisePluginSettings,
  DEFAULT_CONFIG,
  DEFAULT_PLUGIN_SETTINGS,
} from "./types";
import { CartWiseStorage } from "./storage";
import { CartWiseView, VIEW_TYPE_CARTWISE } from "./views/CartWiseView";
import { CartWiseSettingTab } from "./settings/CartWiseSettingTab";

export default class CartWisePlugin extends Plugin {
  settings: CartWisePluginSettings = { ...DEFAULT_PLUGIN_SETTINGS };
  config: CartWiseConfig = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  storage!: CartWiseStorage;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.storage = new CartWiseStorage(this.app, this.settings.rootFolder);
    this.config = await this.storage.loadConfig();

    this.registerView(
      VIEW_TYPE_CARTWISE,
      (leaf: WorkspaceLeaf) => new CartWiseView(leaf, this)
    );

    this.addRibbonIcon("shopping-cart", "Buka CartWise", () => {
      this.activateView();
    });

    this.addCommand({
      id: "open-cartwise-workspace",
      name: "Buka workspace CartWise",
      callback: () => this.activateView(),
    });

    this.addCommand({
      id: "cartwise-quick-add-transaction",
      name: "Catat belanja baru",
      callback: async () => {
        const view = await this.activateView();
        await view?.openNewTransaction();
      },
    });

    this.addCommand({
      id: "cartwise-open-comparator",
      name: "Buka kalkulator bandingkan harga",
      callback: async () => {
        const view = await this.activateView();
        await view?.setTab("compare");
      },
    });

    this.addSettingTab(new CartWiseSettingTab(this.app, this));
  }

  async loadSettings(): Promise<void> {
    const saved = (await this.loadData()) as Partial<CartWisePluginSettings> | null;
    this.settings = Object.assign({}, DEFAULT_PLUGIN_SETTINGS, saved);
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.storage.setRootFolder(this.settings.rootFolder);
    await this.refreshConfig();
  }

  async refreshConfig(): Promise<void> {
    this.config = await this.storage.loadConfig();
  }

  async saveConfig(): Promise<void> {
    await this.storage.saveConfig(this.config);
  }

  async activateView(): Promise<CartWiseView | null> {
    const { workspace } = this.app;
    let leaf: WorkspaceLeaf | null = null;
    const leaves = workspace.getLeavesOfType(VIEW_TYPE_CARTWISE);

    if (leaves.length > 0) {
      leaf = leaves[0];
    } else {
      leaf = workspace.getLeaf(true);
      await leaf.setViewState({
        type: VIEW_TYPE_CARTWISE,
        active: true,
      });
    }

    if (leaf) {
      workspace.revealLeaf(leaf);
      if (leaf.view instanceof CartWiseView) {
        return leaf.view;
      }
    }
    return null;
  }

  onunload(): void {
    // Obsidian automatically cleans up registered views & commands
  }
}
