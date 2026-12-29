import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type CartWisePlugin from "../main";
import type { UnitType } from "../types";
import { slugify } from "../utils";

export class CartWiseSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: CartWisePlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "Pengaturan CartWise" });

    new Setting(containerEl)
      .setName("Folder data Vault")
      .setDesc(
        "Lokasi penyimpanan file config.json, budget/YYYY-MM.md, dan products/<slug>.md."
      )
      .addText((text) =>
        text
          .setPlaceholder("CartWise")
          .setValue(this.plugin.settings.rootFolder)
          .onChange(async (value) => {
            const clean = value.trim().replace(/^\/+|\/+$/g, "") || "CartWise";
            this.plugin.settings.rootFolder = clean;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Simbol mata uang")
      .setDesc("Default: Rp")
      .addText((text) =>
        text
          .setPlaceholder("Rp")
          .setValue(this.plugin.config.currencySymbol)
          .onChange(async (value) => {
            this.plugin.config.currencySymbol = value.trim() || "Rp";
            await this.plugin.saveConfig();
          })
      );

    new Setting(containerEl)
      .setName("Satuan default comparator")
      .setDesc("Satuan awal saat membuka komparasi baru.")
      .addDropdown((dd) =>
        dd
          .addOptions({
            g: "Gram (g)",
            kg: "Kilogram (kg)",
            ml: "Mililiter (ml)",
            L: "Liter (L)",
            pcs: "Pcs",
            lusin: "Lusin",
            pack: "Pack",
          })
          .setValue(this.plugin.config.defaultUnit)
          .onChange(async (value) => {
            this.plugin.config.defaultUnit = value as UnitType;
            await this.plugin.saveConfig();
          })
      );

    // Favorite stores
    containerEl.createEl("h3", { text: "Toko Favorit" });
    new Setting(containerEl)
      .setName("Daftar toko (pisahkan dengan koma)")
      .setDesc("Akan tampil sebagai tombol cepat (chip) saat catat belanja atau harga.")
      .addTextArea((ta) => {
        ta.setValue(this.plugin.config.stores.join(", "));
        ta.inputEl.rows = 3;
        ta.inputEl.style.width = "100%";
        ta.onChange(async (value) => {
          const parsed = value
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          if (parsed.length > 0) {
            this.plugin.config.stores = parsed;
            await this.plugin.saveConfig();
          }
        });
      });

    // Budget categories
    containerEl.createEl("h3", { text: "Master Kategori Budget" });
    for (let i = 0; i < this.plugin.config.categories.length; i++) {
      const cat = this.plugin.config.categories[i];
      new Setting(containerEl)
        .setName(cat.name)
        .setDesc(`ID: ${cat.id} · Default limit: ${cat.defaultLimit.toLocaleString("id-ID")}`)
        .addText((t) =>
          t
            .setPlaceholder("Limit bulanan")
            .setValue(String(cat.defaultLimit))
            .onChange(async (val) => {
              const num = parseInt(val.replace(/[^\d]/g, ""), 10);
              if (!Number.isNaN(num)) {
                cat.defaultLimit = num;
                await this.plugin.saveConfig();
              }
            })
        )
        .addExtraButton((btn) =>
          btn
            .setIcon("trash")
            .setTooltip("Hapus kategori")
            .onClick(async () => {
              if (this.plugin.config.categories.length <= 1) {
                new Notice("Minimal harus ada 1 kategori.");
                return;
              }
              this.plugin.config.categories.splice(i, 1);
              await this.plugin.saveConfig();
              this.display();
            })
        );
    }

    // Add new category row
    let newCatName = "";
    let newCatLimit = 500000;
    new Setting(containerEl)
      .setName("Tambah kategori baru")
      .addText((t) =>
        t.setPlaceholder("Nama kategori").onChange((v) => {
          newCatName = v.trim();
        })
      )
      .addText((t) =>
        t
          .setPlaceholder("500000")
          .setValue("500000")
          .onChange((v) => {
            newCatLimit = parseInt(v.replace(/[^\d]/g, ""), 10) || 0;
          })
      )
      .addButton((btn) =>
        btn
          .setButtonText("Tambah")
          .setCta()
          .onClick(async () => {
            if (!newCatName) {
              new Notice("Isi nama kategori terlebih dahulu.");
              return;
            }
            const id = slugify(newCatName);
            if (this.plugin.config.categories.some((c) => c.id === id)) {
              new Notice("Kategori dengan nama serupa sudah ada.");
              return;
            }
            this.plugin.config.categories.push({
              id,
              name: newCatName,
              icon: "tag",
              defaultLimit: newCatLimit,
            });
            await this.plugin.saveConfig();
            this.display();
          })
      );
  }
}
