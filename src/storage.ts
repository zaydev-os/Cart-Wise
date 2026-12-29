import { App, normalizePath, TFile } from "obsidian";
import {
  BudgetMonthData,
  CartWiseConfig,
  DEFAULT_CONFIG,
  ProductData,
} from "./types";
import {
  formatCurrency,
  formatMonthLabel,
  formatUnitPrice,
  normalizeVariants,
} from "./utils";

const DATA_BLOCK_REGEX = /```cartwise-data\s*\n([\s\S]*?)\n```/;

function extractDataBlock<T>(content: string): T | null {
  const match = content.match(DATA_BLOCK_REGEX);
  if (!match) return null;
  try {
    return JSON.parse(match[1]) as T;
  } catch {
    return null;
  }
}

export class CartWiseStorage {
  constructor(private app: App, private rootFolder: string) {}

  setRootFolder(folder: string) {
    const cleaned = folder.trim().replace(/^\/+|\/+$/g, "");
    this.rootFolder = cleaned || "CartWise";
  }

  getRootFolder(): string {
    return this.rootFolder;
  }

  private getConfigPath(): string {
    return normalizePath(`${this.rootFolder}/config.json`);
  }

  private getBudgetFolder(): string {
    return normalizePath(`${this.rootFolder}/budget`);
  }

  private getBudgetPath(monthKey: string): string {
    return normalizePath(`${this.rootFolder}/budget/${monthKey}.md`);
  }

  private getProductsFolder(): string {
    return normalizePath(`${this.rootFolder}/products`);
  }

  private getProductPath(slug: string): string {
    return normalizePath(`${this.rootFolder}/products/${slug}.md`);
  }

  private async ensureFolder(folderPath: string): Promise<void> {
    const normalized = normalizePath(folderPath);
    if (await this.app.vault.adapter.exists(normalized)) return;
    await this.app.vault.createFolder(normalized);
  }

  async ensureBaseStructure(): Promise<void> {
    await this.ensureFolder(this.rootFolder);
    await this.ensureFolder(this.getBudgetFolder());
    await this.ensureFolder(this.getProductsFolder());
  }

  async loadConfig(): Promise<CartWiseConfig> {
    await this.ensureBaseStructure();
    const path = this.getConfigPath();
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) {
      const fresh = JSON.parse(JSON.stringify(DEFAULT_CONFIG)) as CartWiseConfig;
      await this.saveConfig(fresh);
      return fresh;
    }

    try {
      const raw = await this.app.vault.read(file);
      const parsed = JSON.parse(raw) as Partial<CartWiseConfig>;
      return {
        version: parsed.version ?? DEFAULT_CONFIG.version,
        currencySymbol: parsed.currencySymbol ?? DEFAULT_CONFIG.currencySymbol,
        defaultUnit: parsed.defaultUnit ?? DEFAULT_CONFIG.defaultUnit,
        categories:
          Array.isArray(parsed.categories) && parsed.categories.length > 0
            ? parsed.categories
            : DEFAULT_CONFIG.categories,
        stores:
          Array.isArray(parsed.stores) && parsed.stores.length > 0
            ? parsed.stores
            : DEFAULT_CONFIG.stores,
      };
    } catch {
      return JSON.parse(JSON.stringify(DEFAULT_CONFIG)) as CartWiseConfig;
    }
  }

  async saveConfig(config: CartWiseConfig): Promise<void> {
    await this.ensureBaseStructure();
    const path = this.getConfigPath();
    const content = JSON.stringify(config, null, 2);
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) {
      await this.app.vault.modify(existing, content);
    } else {
      await this.app.vault.create(path, content);
    }
  }

  async loadBudgetMonth(
    monthKey: string,
    config: CartWiseConfig
  ): Promise<BudgetMonthData> {
    await this.ensureBaseStructure();
    const path = this.getBudgetPath(monthKey);
    const file = this.app.vault.getAbstractFileByPath(path);

    const defaultAllocations: Record<string, number> = {};
    for (const cat of config.categories) {
      defaultAllocations[cat.id] = cat.defaultLimit;
    }

    if (!(file instanceof TFile)) {
      return {
        month: monthKey,
        allocations: defaultAllocations,
        transactions: [],
        updatedAt: new Date().toISOString(),
      };
    }

    const raw = await this.app.vault.read(file);
    const parsed = extractDataBlock<BudgetMonthData>(raw);
    if (parsed) {
      return {
        month: parsed.month || monthKey,
        allocations: { ...defaultAllocations, ...(parsed.allocations || {}) },
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }

    return {
      month: monthKey,
      allocations: defaultAllocations,
      transactions: [],
      updatedAt: new Date().toISOString(),
    };
  }

  async saveBudgetMonth(
    data: BudgetMonthData,
    config: CartWiseConfig
  ): Promise<void> {
    await this.ensureBaseStructure();
    data.updatedAt = new Date().toISOString();
    const markdown = this.serializeBudgetMonth(data, config);
    const path = this.getBudgetPath(data.month);
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) {
      await this.app.vault.modify(existing, markdown);
    } else {
      await this.app.vault.create(path, markdown);
    }
  }

  private serializeBudgetMonth(
    data: BudgetMonthData,
    config: CartWiseConfig
  ): string {
    const sym = config.currencySymbol;
    const totalBudget = config.categories.reduce(
      (sum, c) => sum + (data.allocations[c.id] ?? c.defaultLimit),
      0
    );
    const totalSpent = data.transactions.reduce((sum, t) => sum + t.amount, 0);
    const remaining = totalBudget - totalSpent;

    const spentByCat: Record<string, number> = {};
    for (const tx of data.transactions) {
      spentByCat[tx.categoryId] = (spentByCat[tx.categoryId] ?? 0) + tx.amount;
    }

    const catMap = new Map(config.categories.map((c) => [c.id, c.name]));

    const allocationRows = config.categories
      .map((c) => {
        const limit = data.allocations[c.id] ?? c.defaultLimit;
        const spent = spentByCat[c.id] ?? 0;
        const rem = limit - spent;
        return `| ${c.name} | ${formatCurrency(limit, sym)} | ${formatCurrency(spent, sym)} | ${formatCurrency(rem, sym)} |`;
      })
      .join("\n");

    const txRows = [...data.transactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((t) => {
        const catName = catMap.get(t.categoryId) ?? t.categoryId;
        const safeNote = (t.note ?? "").replace(/\|/g, "/");
        return `| ${t.date} | ${t.itemName.replace(/\|/g, "/")} | ${catName} | ${t.store || "-"} | ${formatCurrency(t.amount, sym)} | ${safeNote} |`;
      })
      .join("\n");

    const frontmatter = [
      "---",
      `type: cartwise-budget`,
      `month: "${data.month}"`,
      `total_budget: ${Math.round(totalBudget)}`,
      `total_spent: ${Math.round(totalSpent)}`,
      `remaining: ${Math.round(remaining)}`,
      `updated_at: "${data.updatedAt}"`,
      "---",
    ].join("\n");

    const body = [
      `# Budget Belanja — ${formatMonthLabel(data.month)}`,
      "",
      `> **Total Budget:** ${formatCurrency(totalBudget, sym)} · **Terpakai:** ${formatCurrency(totalSpent, sym)} · **Sisa:** ${formatCurrency(remaining, sym)}`,
      "",
      "## Alokasi per Kategori",
      "",
      "| Kategori | Budget | Terpakai | Sisa |",
      "| :--- | ---: | ---: | ---: |",
      allocationRows || "| - | - | - | - |",
      "",
      "## Log Transaksi",
      "",
      "| Tanggal | Barang / Belanja | Kategori | Toko | Nominal | Catatan |",
      "| :--- | :--- | :--- | :--- | ---: | :--- |",
      txRows || "| - | Belum ada transaksi | - | - | - | - |",
      "",
      "## Data CartWise",
      "<!-- Dikelola otomatis oleh plugin CartWise. Jangan hapus blok ini. -->",
      "```cartwise-data",
      JSON.stringify(data, null, 2),
      "```",
      "",
    ].join("\n");

    return `${frontmatter}\n\n${body}`;
  }

  async listProducts(): Promise<ProductData[]> {
    await this.ensureBaseStructure();
    const folderPath = this.getProductsFolder();
    const prefix = `${folderPath}/`;
    const files = this.app.vault
      .getMarkdownFiles()
      .filter((f) => f.path.startsWith(prefix));

    const results: ProductData[] = [];
    for (const file of files) {
      try {
        const content = await this.app.vault.read(file);
        const parsed = extractDataBlock<ProductData>(content);
        if (parsed && parsed.slug && parsed.name) {
          results.push(parsed);
        }
      } catch {
        // skip unreadable file
      }
    }

    return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async loadProduct(slug: string): Promise<ProductData | null> {
    const path = this.getProductPath(slug);
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) return null;
    try {
      const raw = await this.app.vault.read(file);
      return extractDataBlock<ProductData>(raw);
    } catch {
      return null;
    }
  }

  async saveProduct(product: ProductData, config: CartWiseConfig): Promise<void> {
    await this.ensureBaseStructure();
    product.updatedAt = new Date().toISOString();
    const markdown = this.serializeProduct(product, config);
    const path = this.getProductPath(product.slug);
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) {
      await this.app.vault.modify(existing, markdown);
    } else {
      await this.app.vault.create(path, markdown);
    }
  }

  async deleteProduct(slug: string): Promise<void> {
    const path = this.getProductPath(slug);
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) {
      await this.app.vault.delete(existing);
    }
  }

  private serializeProduct(
    product: ProductData,
    config: CartWiseConfig
  ): string {
    const sym = config.currencySymbol;
    const normalized = normalizeVariants(product.variants);
    const best = normalized[0];

    const variantRows = normalized
      .map((n) => {
        const v = n.variant;
        const badge = n.isBest ? "HEMAT" : `+${formatUnitPrice(n.diffRpPerDisplayVsBest, sym)}`;
        const packDesc = v.qty > 1 ? `${v.qty} x ${v.netAmount} ${v.unit}` : `${v.netAmount} ${v.unit}`;
        return `| ${v.label.replace(/\|/g, "/")} | ${v.store || "-"} | ${packDesc} | ${formatCurrency(v.price, sym)} | ${formatUnitPrice(n.pricePerDisplayUnit, sym)} / ${n.displayUnitLabel} | ${badge} | ${v.recordedAt} |`;
      })
      .join("\n");

    const frontmatter = [
      "---",
      `type: cartwise-product`,
      `slug: "${product.slug}"`,
      `name: "${product.name.replace(/"/g, '\\"')}"`,
      `dimension: "${product.dimension}"`,
      `variants_count: ${product.variants.length}`,
      best
        ? `best_unit_price: ${Math.round(best.pricePerDisplayUnit * 100) / 100}`
        : `best_unit_price: 0`,
      `best_store: "${(best?.variant.store || "").replace(/"/g, '\\"')}"`,
      `updated_at: "${product.updatedAt}"`,
      "---",
    ].join("\n");

    const body = [
      `# ${product.name}`,
      "",
      best
        ? `> **Paling Hemat:** ${best.variant.label} (${best.variant.store || "Toko"}) — **${formatUnitPrice(best.pricePerDisplayUnit, sym)} / ${best.displayUnitLabel}**`
        : "> Belum ada varian harga yang disimpan.",
      "",
      "## Perbandingan Harga per Unit",
      "",
      "| Merk / Varian | Toko | Isi | Harga | Harga / Unit | Status | Tanggal |",
      "| :--- | :--- | :--- | ---: | ---: | :--- | :--- |",
      variantRows || "| - | - | - | - | - | - | - |",
      "",
      "## Data CartWise",
      "<!-- Dikelola otomatis oleh plugin CartWise. Jangan hapus blok ini. -->",
      "```cartwise-data",
      JSON.stringify(product, null, 2),
      "```",
      "",
    ].join("\n");

    return `${frontmatter}\n\n${body}`;
  }
}
