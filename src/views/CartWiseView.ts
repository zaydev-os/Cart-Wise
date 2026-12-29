import { ItemView, Notice, setIcon, WorkspaceLeaf } from "obsidian";
import type CartWisePlugin from "../main";
import {
  BudgetMonthData,
  BudgetTransaction,
  PriceVariant,
  ProductData,
  UnitDimension,
} from "../types";
import {
  attachKeyboardSafeBehavior,
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
  formatUnitPrice,
  getCurrentMonthKey,
  getDimensionLabel,
  getTodayISO,
  getUnitDimension,
  normalizeVariants,
  shiftMonthKey,
  slugify,
} from "../utils";
import { TransactionModal } from "../modals/TransactionModal";
import { AllocationModal } from "../modals/AllocationModal";
import { VariantModal } from "../modals/VariantModal";

export const VIEW_TYPE_CARTWISE = "cartwise-workspace-view";

type ActiveTab = "budget" | "compare" | "products";

export class CartWiseView extends ItemView {
  private activeTab: ActiveTab = "budget";
  private currentMonth: string = getCurrentMonthKey();
  private budgetData: BudgetMonthData | null = null;
  private products: ProductData[] = [];
  private searchQuery = "";
  private cleanupViewport?: () => void;

  // Live comparator state
  private compSlug = "";
  private compName = "";
  private compDimension: UnitDimension = "weight";
  private compVariants: PriceVariant[] = [];
  private compDirty = false;

  constructor(leaf: WorkspaceLeaf, private plugin: CartWisePlugin) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_CARTWISE;
  }

  getDisplayText(): string {
    return "CartWise";
  }

  getIcon(): string {
    return "shopping-cart";
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass("cw-root");
    this.cleanupViewport = attachKeyboardSafeBehavior(this.contentEl);

    this.compDimension = getUnitDimension(this.plugin.config.defaultUnit);
    await this.reloadAll();
    this.render();
  }

  async onClose(): Promise<void> {
    if (this.cleanupViewport) {
      this.cleanupViewport();
      this.cleanupViewport = undefined;
    }
  }

  async setTab(tab: ActiveTab): Promise<void> {
    this.activeTab = tab;
    this.render();
  }

  async openNewTransaction(): Promise<void> {
    this.activeTab = "budget";
    await this.ensureBudgetLoaded();
    this.render();
    this.launchTransactionModal();
  }

  async reloadAll(): Promise<void> {
    this.budgetData = await this.plugin.storage.loadBudgetMonth(
      this.currentMonth,
      this.plugin.config
    );
    this.products = await this.plugin.storage.listProducts();
  }

  private async ensureBudgetLoaded(): Promise<BudgetMonthData> {
    if (!this.budgetData || this.budgetData.month !== this.currentMonth) {
      this.budgetData = await this.plugin.storage.loadBudgetMonth(
        this.currentMonth,
        this.plugin.config
      );
    }
    return this.budgetData;
  }

  render(): void {
    const root = this.contentEl;
    root.empty();

    // Top bar
    const header = root.createDiv({ cls: "cw-topbar" });
    const brand = header.createDiv({ cls: "cw-brand" });
    const iconSpan = brand.createSpan({ cls: "cw-brand-icon" });
    setIcon(iconSpan, "shopping-cart");
    brand.createSpan({ text: "CartWise", cls: "cw-brand-title" });

    const refreshBtn = header.createEl("button", {
      cls: "cw-icon-btn",
      attr: { type: "button", "aria-label": "Muat ulang data" },
    });
    setIcon(refreshBtn, "refresh-cw");
    refreshBtn.addEventListener("click", async () => {
      await this.plugin.refreshConfig();
      await this.reloadAll();
      this.render();
      new Notice("Data CartWise dimuat ulang.");
    });

    // Main scrollable content area
    const main = root.createDiv({ cls: "cw-main" });
    if (this.activeTab === "budget") {
      this.renderBudgetTab(main);
    } else if (this.activeTab === "compare") {
      this.renderCompareTab(main);
    } else {
      this.renderProductsTab(main);
    }

    // Bottom thumb-friendly navigation bar (>=44px targets + safe-area)
    const nav = root.createDiv({ cls: "cw-bottom-nav" });
    const tabs: Array<{ id: ActiveTab; label: string; icon: string }> = [
      { id: "budget", label: "Budget", icon: "wallet" },
      { id: "compare", label: "Bandingkan", icon: "scale" },
      { id: "products", label: "Produk", icon: "package" },
    ];
    for (const t of tabs) {
      const btn = nav.createEl("button", {
        cls: `cw-nav-btn${this.activeTab === t.id ? " is-active" : ""}`,
        attr: { type: "button" },
      });
      const ic = btn.createSpan({ cls: "cw-nav-icon" });
      setIcon(ic, t.icon);
      btn.createSpan({ text: t.label, cls: "cw-nav-label" });
      btn.addEventListener("click", () => {
        this.activeTab = t.id;
        this.render();
      });
    }
  }

  // ---------------------------------------------------------------------------
  // TAB 1: BUDGET
  // ---------------------------------------------------------------------------
  private renderBudgetTab(container: HTMLElement): void {
    const config = this.plugin.config;
    const sym = config.currencySymbol;
    const data = this.budgetData;

    // Month switcher
    const monthBar = container.createDiv({ cls: "cw-month-bar" });
    const prevBtn = monthBar.createEl("button", {
      cls: "cw-icon-btn",
      attr: { type: "button", "aria-label": "Bulan sebelumnya" },
    });
    setIcon(prevBtn, "chevron-left");
    prevBtn.addEventListener("click", async () => {
      this.currentMonth = shiftMonthKey(this.currentMonth, -1);
      this.budgetData = await this.plugin.storage.loadBudgetMonth(
        this.currentMonth,
        config
      );
      this.render();
    });

    monthBar.createEl("div", {
      text: formatMonthLabel(this.currentMonth),
      cls: "cw-month-label",
    });

    const nextBtn = monthBar.createEl("button", {
      cls: "cw-icon-btn",
      attr: { type: "button", "aria-label": "Bulan berikutnya" },
    });
    setIcon(nextBtn, "chevron-right");
    nextBtn.addEventListener("click", async () => {
      this.currentMonth = shiftMonthKey(this.currentMonth, 1);
      this.budgetData = await this.plugin.storage.loadBudgetMonth(
        this.currentMonth,
        config
      );
      this.render();
    });

    if (!data) {
      container.createDiv({ text: "Memuat data budget...", cls: "cw-empty" });
      return;
    }

    const totalBudget = config.categories.reduce(
      (sum, c) => sum + (data.allocations[c.id] ?? c.defaultLimit),
      0
    );
    const totalSpent = data.transactions.reduce((sum, t) => sum + t.amount, 0);
    const remaining = totalBudget - totalSpent;
    const pct = totalBudget > 0 ? Math.min(100, Math.round((totalSpent / totalBudget) * 100)) : 0;
    const overBudget = remaining < 0;
    const warnBudget = !overBudget && pct >= 80;

    // Hero summary card
    const hero = container.createDiv({
      cls: `cw-card cw-hero-card${overBudget ? " is-over" : warnBudget ? " is-warn" : ""}`,
    });
    hero.createDiv({ text: "Sisa Budget Bulan Ini", cls: "cw-hero-sub" });
    hero.createDiv({
      text: formatCurrency(remaining, sym),
      cls: "cw-hero-value",
    });

    const progressTrack = hero.createDiv({ cls: "cw-progress-track" });
    const progressFill = progressTrack.createDiv({ cls: "cw-progress-fill" });
    progressFill.style.width = `${pct}%`;

    const metaRow = hero.createDiv({ cls: "cw-hero-meta" });
    metaRow.createSpan({
      text: `Terpakai: ${formatCurrency(totalSpent, sym)} (${pct}%)`,
    });
    metaRow.createSpan({
      text: `Target: ${formatCurrency(totalBudget, sym)}`,
    });

    // Quick action buttons
    const quickActions = container.createDiv({ cls: "cw-action-row" });
    const addTxBtn = quickActions.createEl("button", {
      cls: "cw-btn cw-btn-primary cw-btn-block",
      attr: { type: "button" },
    });
    const plusIc = addTxBtn.createSpan({ cls: "cw-btn-icon" });
    setIcon(plusIc, "plus");
    addTxBtn.createSpan({ text: "Catat Belanja" });
    addTxBtn.addEventListener("click", () => this.launchTransactionModal());

    const allocBtn = quickActions.createEl("button", {
      cls: "cw-btn cw-btn-secondary",
      attr: { type: "button" },
    });
    const editIc = allocBtn.createSpan({ cls: "cw-btn-icon" });
    setIcon(editIc, "sliders-horizontal");
    allocBtn.createSpan({ text: "Atur Budget" });
    allocBtn.addEventListener("click", () => {
      new AllocationModal(this.app, {
        monthLabel: formatMonthLabel(this.currentMonth),
        config,
        allocations: data.allocations,
        onSave: async (nextAlloc) => {
          data.allocations = nextAlloc;
          await this.plugin.storage.saveBudgetMonth(data, config);
          new Notice("Alokasi budget disimpan.");
          this.render();
        },
      }).open();
    });

    // Category breakdown
    const catSection = container.createDiv({ cls: "cw-section" });
    catSection.createEl("h4", { text: "Alokasi Kategori", cls: "cw-section-title" });

    const spentByCat: Record<string, number> = {};
    for (const tx of data.transactions) {
      spentByCat[tx.categoryId] = (spentByCat[tx.categoryId] ?? 0) + tx.amount;
    }

    const catList = catSection.createDiv({ cls: "cw-cat-list" });
    for (const cat of config.categories) {
      const limit = data.allocations[cat.id] ?? cat.defaultLimit;
      const spent = spentByCat[cat.id] ?? 0;
      const catRem = limit - spent;
      const catPct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;

      const card = catList.createDiv({
        cls: `cw-cat-card${catRem < 0 ? " is-over" : catPct >= 80 ? " is-warn" : ""}`,
      });
      const top = card.createDiv({ cls: "cw-cat-top" });
      top.createSpan({ text: cat.name, cls: "cw-cat-name" });
      top.createSpan({
        text: catRem < 0 ? `Lebih ${formatCurrency(Math.abs(catRem), sym)}` : `Sisa ${formatCurrency(catRem, sym)}`,
        cls: "cw-cat-rem",
      });

      const track = card.createDiv({ cls: "cw-progress-track is-sm" });
      const fill = track.createDiv({ cls: "cw-progress-fill" });
      fill.style.width = `${catPct}%`;

      const foot = card.createDiv({ cls: "cw-cat-foot" });
      foot.createSpan({ text: `${formatCurrency(spent, sym)} / ${formatCurrency(limit, sym)}` });
      foot.createSpan({ text: `${catPct}%` });

      card.addEventListener("click", () => {
        this.launchTransactionModal({ categoryId: cat.id });
      });
    }

    // Recent transactions
    const txSection = container.createDiv({ cls: "cw-section" });
    txSection.createEl("h4", {
      text: `Transaksi (${data.transactions.length})`,
      cls: "cw-section-title",
    });

    if (data.transactions.length === 0) {
      const empty = txSection.createDiv({ cls: "cw-empty-card" });
      empty.createDiv({ text: "Belum ada catatan belanja bulan ini." });
      empty.createDiv({
        text: "Ketuk 'Catat Belanja' atau salah satu kategori di atas.",
        cls: "cw-muted",
      });
      return;
    }

    const catMap = new Map(config.categories.map((c) => [c.id, c.name]));
    const sorted = [...data.transactions].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    const txList = txSection.createDiv({ cls: "cw-tx-list" });
    for (const tx of sorted) {
      const row = txList.createDiv({ cls: "cw-tx-row" });
      const left = row.createDiv({ cls: "cw-tx-left" });
      left.createDiv({ text: tx.itemName, cls: "cw-tx-name" });
      const subParts = [
        formatShortDate(tx.date),
        catMap.get(tx.categoryId) ?? tx.categoryId,
      ];
      if (tx.store) subParts.push(tx.store);
      left.createDiv({ text: subParts.join(" · "), cls: "cw-tx-sub" });
      if (tx.note) {
        left.createDiv({ text: tx.note, cls: "cw-tx-note" });
      }

      row.createDiv({
        text: formatCurrency(tx.amount, sym),
        cls: "cw-tx-amount",
      });

      row.addEventListener("click", () => {
        this.launchTransactionModal(tx, true);
      });
    }
  }

  private launchTransactionModal(
    initial?: Partial<BudgetTransaction>,
    isEdit = false
  ): void {
    const config = this.plugin.config;
    new TransactionModal(this.app, {
      config,
      initial,
      isEdit,
      onSave: async (tx) => {
        const txMonth = tx.date.slice(0, 7);
        const targetMonthData =
          txMonth === this.currentMonth && this.budgetData
            ? this.budgetData
            : await this.plugin.storage.loadBudgetMonth(txMonth, config);

        if (isEdit && initial?.id) {
          const idx = targetMonthData.transactions.findIndex(
            (item) => item.id === initial.id
          );
          if (idx >= 0) {
            targetMonthData.transactions[idx] = tx;
          } else {
            // Moved month: remove from currentMonth if present
            if (this.budgetData && txMonth !== this.currentMonth) {
              this.budgetData.transactions = this.budgetData.transactions.filter(
                (item) => item.id !== initial.id
              );
              await this.plugin.storage.saveBudgetMonth(this.budgetData, config);
            }
            targetMonthData.transactions.push(tx);
          }
        } else {
          targetMonthData.transactions.push(tx);
        }

        await this.plugin.storage.saveBudgetMonth(targetMonthData, config);
        if (txMonth !== this.currentMonth) {
          this.currentMonth = txMonth;
          this.budgetData = targetMonthData;
        }
        new Notice(isEdit ? "Transaksi diperbarui." : "Belanja tercatat!");
        this.render();
      },
      onDelete: async (txId) => {
        const data = await this.ensureBudgetLoaded();
        data.transactions = data.transactions.filter((t) => t.id !== txId);
        await this.plugin.storage.saveBudgetMonth(data, config);
        new Notice("Transaksi dihapus.");
        this.render();
      },
    }).open();
  }

  // ---------------------------------------------------------------------------
  // TAB 2: BANDINGKAN (UNIT-PRICE COMPARATOR)
  // ---------------------------------------------------------------------------
  private renderCompareTab(container: HTMLElement): void {
    const config = this.plugin.config;
    const sym = config.currencySymbol;

    // Product header input
    const card = container.createDiv({ cls: "cw-card" });
    const titleField = card.createDiv({ cls: "cw-field" });
    titleField.createEl("label", { text: "Komoditas yang dibandingkan" });
    const nameInput = titleField.createEl("input", {
      type: "text",
      cls: "cw-input",
      placeholder: "Mis. Susu UHT, Minyak Goreng, Beras...",
      value: this.compName,
    });
    nameInput.addEventListener("input", () => {
      this.compName = nameInput.value;
      this.compDirty = true;
    });

    // Dimension segmented control (Berat / Volume / Jumlah)
    const seg = card.createDiv({ cls: "cw-segmented" });
    const dims: UnitDimension[] = ["weight", "volume", "count"];
    for (const d of dims) {
      const btn = seg.createEl("button", {
        text: getDimensionLabel(d).split(" ")[0],
        cls: `cw-seg-btn${this.compDimension === d ? " is-active" : ""}`,
        attr: { type: "button" },
      });
      btn.addEventListener("click", () => {
        if (this.compDimension === d) return;
        if (this.compVariants.length > 0) {
          this.compVariants = [];
          new Notice("Daftar varian direset karena jenis satuan berubah.");
        }
        this.compDimension = d;
        this.compDirty = true;
        this.render();
      });
    }

    // Add variant + clear row
    const actions = container.createDiv({ cls: "cw-action-row" });
    const addVarBtn = actions.createEl("button", {
      cls: "cw-btn cw-btn-primary cw-btn-block",
      attr: { type: "button" },
    });
    const plusIc = addVarBtn.createSpan({ cls: "cw-btn-icon" });
    setIcon(plusIc, "plus");
    addVarBtn.createSpan({ text: "Tambah Varian Harga" });
    addVarBtn.addEventListener("click", () => {
      new VariantModal(this.app, {
        config,
        dimension: this.compDimension,
        onSave: (v) => {
          this.compVariants.push(v);
          this.compDirty = true;
          this.render();
        },
      }).open();
    });

    if (this.compVariants.length > 0) {
      const resetBtn = actions.createEl("button", {
        text: "Baru",
        cls: "cw-btn cw-btn-secondary",
        attr: { type: "button" },
      });
      resetBtn.addEventListener("click", () => {
        this.compSlug = "";
        this.compName = "";
        this.compVariants = [];
        this.compDirty = false;
        this.render();
      });
    }

    // Results
    const normalized = normalizeVariants(this.compVariants);
    if (normalized.length === 0) {
      const empty = container.createDiv({ cls: "cw-empty-card" });
      empty.createDiv({ text: "Belum ada varian untuk dibandingkan." });
      empty.createDiv({
        text: "Tambahkan minimal 2 ukuran/merk berbeda untuk melihat mana yang paling hemat per unit.",
        cls: "cw-muted",
      });
      return;
    }

    const best = normalized[0];

    // Summary banner when >=2 variants
    if (normalized.length >= 2) {
      const banner = container.createDiv({ cls: "cw-best-banner" });
      const bLeft = banner.createDiv({ cls: "cw-best-banner-left" });
      bLeft.createDiv({ text: "PALING HEMAT", cls: "cw-badge cw-badge-best" });
      bLeft.createDiv({
        text: best.variant.label,
        cls: "cw-best-banner-name",
      });
      const savingsText =
        best.savingsPercentVsMax > 0
          ? `Hemat ${best.savingsPercentVsMax}% dibanding termahal`
          : "Harga per unit sama";
      bLeft.createDiv({ text: savingsText, cls: "cw-best-banner-sub" });

      const bRight = banner.createDiv({ cls: "cw-best-banner-right" });
      bRight.createDiv({
        text: formatUnitPrice(best.pricePerDisplayUnit, sym),
        cls: "cw-best-banner-price",
      });
      bRight.createDiv({
        text: `per ${best.displayUnitLabel}`,
        cls: "cw-best-banner-unit",
      });
    }

    // Ranked variant cards
    const list = container.createDiv({ cls: "cw-variant-list" });
    normalized.forEach((n, idx) => {
      const v = n.variant;
      const item = list.createDiv({
        cls: `cw-variant-card${n.isBest ? " is-best" : ""}`,
      });

      const top = item.createDiv({ cls: "cw-variant-top" });
      const titleWrap = top.createDiv({ cls: "cw-variant-title-wrap" });
      titleWrap.createSpan({
        text: `#${idx + 1}`,
        cls: "cw-rank-pill",
      });
      titleWrap.createSpan({ text: v.label, cls: "cw-variant-label" });
      if (n.isBest) {
        top.createSpan({ text: "HEMAT", cls: "cw-badge cw-badge-best" });
      } else {
        top.createSpan({
          text: `+${formatUnitPrice(n.diffRpPerDisplayVsBest, sym)}/${n.displayUnitLabel}`,
          cls: "cw-badge cw-badge-diff",
        });
      }

      const mid = item.createDiv({ cls: "cw-variant-mid" });
      const unitCol = mid.createDiv();
      unitCol.createDiv({
        text: `${formatUnitPrice(n.pricePerDisplayUnit, sym)} / ${n.displayUnitLabel}`,
        cls: "cw-variant-unit-price",
      });
      if (n.pricePerLargeUnit && n.largeUnitLabel) {
        unitCol.createDiv({
          text: `≈ ${formatCurrency(n.pricePerLargeUnit, sym)} / ${n.largeUnitLabel}`,
          cls: "cw-variant-sub",
        });
      }

      const totalCol = mid.createDiv({ cls: "cw-variant-total-col" });
      totalCol.createDiv({
        text: formatCurrency(v.price, sym),
        cls: "cw-variant-price",
      });
      const packText =
        v.qty > 1
          ? `${v.qty} × ${v.netAmount} ${v.unit}`
          : `${v.netAmount} ${v.unit}`;
      totalCol.createDiv({ text: packText, cls: "cw-variant-sub" });

      const foot = item.createDiv({ cls: "cw-variant-foot" });
      const infoParts = [v.store || "Tanpa toko", formatShortDate(v.recordedAt)];
      if (v.note) infoParts.push(v.note);
      foot.createSpan({ text: infoParts.join(" · "), cls: "cw-variant-sub" });

      const buyBtn = foot.createEl("button", {
        text: "Catat Beli",
        cls: "cw-chip cw-chip-accent",
        attr: { type: "button" },
      });
      buyBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.launchTransactionModal({
          itemName: this.compName ? `${this.compName} — ${v.label}` : v.label,
          amount: v.price,
          store: v.store,
          date: getTodayISO(),
          note: v.note,
          productSlug: this.compSlug || undefined,
        });
      });

      item.addEventListener("click", () => {
        new VariantModal(this.app, {
          config,
          dimension: this.compDimension,
          initial: v,
          isEdit: true,
          onSave: (updated) => {
            const targetIdx = this.compVariants.findIndex((x) => x.id === v.id);
            if (targetIdx >= 0) this.compVariants[targetIdx] = updated;
            this.compDirty = true;
            this.render();
          },
          onDelete: (vid) => {
            this.compVariants = this.compVariants.filter((x) => x.id !== vid);
            this.compDirty = true;
            this.render();
          },
        }).open();
      });
    });

    // Save to products/<slug>.md
    const saveRow = container.createDiv({ cls: "cw-action-row cw-save-row" });
    const saveBtn = saveRow.createEl("button", {
      cls: "cw-btn cw-btn-primary cw-btn-block",
      attr: { type: "button" },
    });
    const saveIc = saveBtn.createSpan({ cls: "cw-btn-icon" });
    setIcon(saveIc, "save");
    saveBtn.createSpan({
      text: this.compDirty || !this.compSlug ? "Simpan ke Produk" : "Perbarui Produk",
    });
    saveBtn.addEventListener("click", async () => {
      const cleanName = this.compName.trim();
      if (!cleanName) {
        new Notice("Isi nama komoditas di atas terlebih dahulu.");
        nameInput.focus();
        return;
      }
      const slug = this.compSlug || slugify(cleanName);
      const product: ProductData = {
        slug,
        name: cleanName,
        dimension: this.compDimension,
        variants: this.compVariants,
        updatedAt: new Date().toISOString(),
      };
      await this.plugin.storage.saveProduct(product, config);
      this.compSlug = slug;
      this.compDirty = false;
      this.products = await this.plugin.storage.listProducts();
      new Notice(`Tersimpan ke ${this.plugin.settings.rootFolder}/products/${slug}.md`);
      this.render();
    });
  }

  // ---------------------------------------------------------------------------
  // TAB 3: PRODUK (SAVED HISTORY)
  // ---------------------------------------------------------------------------
  private renderProductsTab(container: HTMLElement): void {
    const sym = this.plugin.config.currencySymbol;

    // Search + Add bar
    const searchRow = container.createDiv({ cls: "cw-search-row" });
    const searchInput = searchRow.createEl("input", {
      type: "search",
      cls: "cw-input",
      placeholder: "Cari komoditas tersimpan...",
      value: this.searchQuery,
    });
    searchInput.addEventListener("input", () => {
      this.searchQuery = searchInput.value;
      this.renderProductList(listContainer, sym);
    });

    const newBtn = searchRow.createEl("button", {
      text: "+ Baru",
      cls: "cw-btn cw-btn-primary",
      attr: { type: "button" },
    });
    newBtn.addEventListener("click", () => {
      this.compSlug = "";
      this.compName = "";
      this.compVariants = [];
      this.compDirty = false;
      this.activeTab = "compare";
      this.render();
    });

    const listContainer = container.createDiv({ cls: "cw-product-list" });
    this.renderProductList(listContainer, sym);
  }

  private renderProductList(container: HTMLElement, sym: string): void {
    container.empty();
    const q = this.searchQuery.trim().toLowerCase();
    const filtered = this.products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.variants.some(
          (v) =>
            v.label.toLowerCase().includes(q) ||
            v.store.toLowerCase().includes(q)
        )
    );

    if (filtered.length === 0) {
      const empty = container.createDiv({ cls: "cw-empty-card" });
      empty.createDiv({
        text: q
          ? `Tidak ada produk yang cocok dengan "${q}".`
          : "Belum ada database produk tersimpan.",
      });
      empty.createDiv({
        text: "Buka tab Bandingkan lalu simpan komoditas untuk riwayat harga offline.",
        cls: "cw-muted",
      });
      return;
    }

    for (const prod of filtered) {
      const norm = normalizeVariants(prod.variants);
      const best = norm[0];
      const card = container.createDiv({ cls: "cw-product-card" });

      const main = card.createDiv({ cls: "cw-product-main" });
      main.createDiv({ text: prod.name, cls: "cw-product-name" });
      if (best) {
        main.createDiv({
          text: `Termurah: ${formatUnitPrice(best.pricePerDisplayUnit, sym)} / ${best.displayUnitLabel} · ${best.variant.store || best.variant.label}`,
          cls: "cw-product-best",
        });
      }
      main.createDiv({
        text: `${prod.variants.length} varian · ${getDimensionLabel(prod.dimension)}`,
        cls: "cw-product-meta",
      });

      const delBtn = card.createEl("button", {
        cls: "cw-icon-btn cw-icon-danger",
        attr: { type: "button", "aria-label": `Hapus ${prod.name}` },
      });
      setIcon(delBtn, "trash-2");
      delBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        await this.plugin.storage.deleteProduct(prod.slug);
        this.products = await this.plugin.storage.listProducts();
        new Notice(`Produk "${prod.name}" dihapus.`);
        this.renderProductList(container, sym);
      });

      card.addEventListener("click", () => {
        this.compSlug = prod.slug;
        this.compName = prod.name;
        this.compDimension = prod.dimension;
        this.compVariants = prod.variants.map((v) => ({ ...v }));
        this.compDirty = false;
        this.activeTab = "compare";
        this.render();
      });
    }
  }
}
