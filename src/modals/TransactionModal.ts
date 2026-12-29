import { App, Notice } from "obsidian";
import { BottomSheetModal } from "./BottomSheetModal";
import { BudgetTransaction, CartWiseConfig } from "../types";
import { createId, getTodayISO, parseNumericInput } from "../utils";

export interface TransactionModalOptions {
  config: CartWiseConfig;
  initial?: Partial<BudgetTransaction>;
  isEdit?: boolean;
  onSave: (tx: BudgetTransaction) => Promise<void> | void;
  onDelete?: (txId: string) => Promise<void> | void;
}

export class TransactionModal extends BottomSheetModal {
  constructor(app: App, private opts: TransactionModalOptions) {
    super(app, opts.isEdit ? "Edit Transaksi" : "Catat Belanja");
  }

  renderBody(body: HTMLElement): void {
    const { config, initial, isEdit, onSave, onDelete } = this.opts;

    const form = body.createEl("form", { cls: "cw-form" });

    // Item name
    const nameGroup = form.createDiv({ cls: "cw-field" });
    nameGroup.createEl("label", { text: "Nama barang / belanja" });
    const nameInput = nameGroup.createEl("input", {
      type: "text",
      cls: "cw-input",
      placeholder: "Mis. Susu UHT, Belanja Indomaret...",
      value: initial?.itemName ?? "",
    });

    // Amount
    const amountGroup = form.createDiv({ cls: "cw-field" });
    amountGroup.createEl("label", { text: `Total bayar (${config.currencySymbol})` });
    const amountInput = amountGroup.createEl("input", {
      type: "text",
      cls: "cw-input cw-input-lg",
      placeholder: "0",
      value: initial?.amount ? String(Math.round(initial.amount)) : "",
      attr: { inputmode: "numeric", autocomplete: "off" },
    });

    // Category pills
    const catGroup = form.createDiv({ cls: "cw-field" });
    catGroup.createEl("label", { text: "Kategori" });
    let selectedCatId =
      initial?.categoryId || config.categories[0]?.id || "sembako";
    const catSelect = catGroup.createEl("select", { cls: "cw-select" });
    for (const cat of config.categories) {
      const opt = catSelect.createEl("option", {
        text: cat.name,
        value: cat.id,
      });
      if (cat.id === selectedCatId) opt.selected = true;
    }
    catSelect.addEventListener("change", () => {
      selectedCatId = catSelect.value;
    });

    // Store & Date row
    const row = form.createDiv({ cls: "cw-field-row" });

    const storeGroup = row.createDiv({ cls: "cw-field" });
    storeGroup.createEl("label", { text: "Toko" });
    const storeInput = storeGroup.createEl("input", {
      type: "text",
      cls: "cw-input",
      placeholder: "Nama toko",
      value: initial?.store ?? config.stores[0] ?? "",
      attr: { list: "cw-store-list" },
    });
    const dataList = storeGroup.createEl("datalist", {
      attr: { id: "cw-store-list" },
    });
    for (const s of config.stores) {
      dataList.createEl("option", { attr: { value: s } });
    }

    const dateGroup = row.createDiv({ cls: "cw-field" });
    dateGroup.createEl("label", { text: "Tanggal" });
    const dateInput = dateGroup.createEl("input", {
      type: "date",
      cls: "cw-input",
      value: initial?.date ?? getTodayISO(),
    });

    // Quick store chips
    const storeChips = form.createDiv({ cls: "cw-chip-row" });
    for (const s of config.stores.slice(0, 5)) {
      const chip = storeChips.createEl("button", {
        text: s,
        cls: "cw-chip",
        attr: { type: "button" },
      });
      chip.addEventListener("click", () => {
        storeInput.value = s;
      });
    }

    // Note
    const noteGroup = form.createDiv({ cls: "cw-field" });
    noteGroup.createEl("label", { text: "Catatan (opsional)" });
    const noteInput = noteGroup.createEl("input", {
      type: "text",
      cls: "cw-input",
      placeholder: "Promo, diskon, ukuran, dll.",
      value: initial?.note ?? "",
    });

    // Actions (sticky bottom inside sheet for keyboard safety)
    const actions = form.createDiv({ cls: "cw-sheet-actions" });
    if (isEdit && initial?.id && onDelete) {
      const delBtn = actions.createEl("button", {
        text: "Hapus",
        cls: "cw-btn cw-btn-danger",
        attr: { type: "button" },
      });
      delBtn.addEventListener("click", async () => {
        await onDelete(initial.id!);
        this.close();
      });
    }

    const saveBtn = actions.createEl("button", {
      text: isEdit ? "Simpan Perubahan" : "Simpan Transaksi",
      cls: "cw-btn cw-btn-primary cw-btn-block",
      attr: { type: "submit" },
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const itemName = nameInput.value.trim();
      const amount = parseNumericInput(amountInput.value);

      if (!itemName) {
        new Notice("Isi nama barang terlebih dahulu.");
        nameInput.focus();
        return;
      }
      if (amount <= 0) {
        new Notice("Nominal harus lebih dari 0.");
        amountInput.focus();
        return;
      }

      saveBtn.disabled = true;
      await onSave({
        id: initial?.id ?? createId("tx"),
        date: dateInput.value || getTodayISO(),
        categoryId: selectedCatId,
        itemName,
        amount: Math.round(amount),
        store: storeInput.value.trim(),
        note: noteInput.value.trim() || undefined,
        productSlug: initial?.productSlug,
      });
      this.close();
    });
  }
}
