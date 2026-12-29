import { App, Notice } from "obsidian";
import { BottomSheetModal } from "./BottomSheetModal";
import {
  CartWiseConfig,
  PriceVariant,
  UnitDimension,
  UnitType,
} from "../types";
import {
  createId,
  getTodayISO,
  getUnitsForDimension,
  parseNumericInput,
} from "../utils";

export interface VariantModalOptions {
  config: CartWiseConfig;
  dimension: UnitDimension;
  initial?: Partial<PriceVariant>;
  isEdit?: boolean;
  onSave: (variant: PriceVariant) => void;
  onDelete?: (variantId: string) => void;
}

export class VariantModal extends BottomSheetModal {
  constructor(app: App, private opts: VariantModalOptions) {
    super(app, opts.isEdit ? "Edit Varian Harga" : "Tambah Varian Harga");
  }

  renderBody(body: HTMLElement): void {
    const { config, dimension, initial, isEdit, onSave, onDelete } = this.opts;
    const allowedUnits = getUnitsForDimension(dimension);
    const defaultUnit: UnitType =
      initial?.unit && allowedUnits.includes(initial.unit)
        ? initial.unit
        : allowedUnits[0];

    const form = body.createEl("form", { cls: "cw-form" });

    // Label / Brand
    const labelGroup = form.createDiv({ cls: "cw-field" });
    labelGroup.createEl("label", { text: "Merk / nama varian" });
    const labelInput = labelGroup.createEl("input", {
      type: "text",
      cls: "cw-input",
      placeholder: "Mis. Ultra Milk 1L, Merk A Pouch...",
      value: initial?.label ?? "",
    });

    // Price
    const priceGroup = form.createDiv({ cls: "cw-field" });
    priceGroup.createEl("label", {
      text: `Harga bayar total (${config.currencySymbol})`,
    });
    const priceInput = priceGroup.createEl("input", {
      type: "text",
      cls: "cw-input cw-input-lg",
      placeholder: "Contoh: 18500",
      value: initial?.price ? String(Math.round(initial.price)) : "",
      attr: { inputmode: "numeric", autocomplete: "off" },
    });

    // Net amount + Unit row
    const row = form.createDiv({ cls: "cw-field-row" });
    const netGroup = row.createDiv({ cls: "cw-field" });
    netGroup.createEl("label", { text: "Isi per kemasan" });
    const netInput = netGroup.createEl("input", {
      type: "text",
      cls: "cw-input",
      placeholder: dimension === "weight" ? "1000" : dimension === "volume" ? "900" : "12",
      value: initial?.netAmount ? String(initial.netAmount) : "",
      attr: { inputmode: "decimal", autocomplete: "off" },
    });

    const unitGroup = row.createDiv({ cls: "cw-field" });
    unitGroup.createEl("label", { text: "Satuan" });
    const unitSelect = unitGroup.createEl("select", { cls: "cw-select" });
    for (const u of allowedUnits) {
      const opt = unitSelect.createEl("option", { text: u, value: u });
      if (u === defaultUnit) opt.selected = true;
    }

    // Qty stepper (for promos like Beli 2 Gratis 1 -> qty 3)
    const qtyGroup = form.createDiv({ cls: "cw-field" });
    qtyGroup.createEl("label", {
      text: "Jumlah kemasan didapat (promo / bundel)",
    });
    const stepper = qtyGroup.createDiv({ cls: "cw-stepper" });
    let qtyVal = Math.max(1, initial?.qty ?? 1);
    const minusBtn = stepper.createEl("button", {
      text: "−",
      cls: "cw-stepper-btn",
      attr: { type: "button", "aria-label": "Kurangi jumlah" },
    });
    const qtyInput = stepper.createEl("input", {
      type: "text",
      cls: "cw-input cw-stepper-input",
      value: String(qtyVal),
      attr: { inputmode: "numeric" },
    });
    const plusBtn = stepper.createEl("button", {
      text: "+",
      cls: "cw-stepper-btn",
      attr: { type: "button", "aria-label": "Tambah jumlah" },
    });

    minusBtn.addEventListener("click", () => {
      qtyVal = Math.max(1, Math.round(parseNumericInput(qtyInput.value)) - 1);
      qtyInput.value = String(qtyVal);
    });
    plusBtn.addEventListener("click", () => {
      qtyVal = Math.max(1, Math.round(parseNumericInput(qtyInput.value)) + 1);
      qtyInput.value = String(qtyVal);
    });

    // Store
    const storeGroup = form.createDiv({ cls: "cw-field" });
    storeGroup.createEl("label", { text: "Toko" });
    const storeInput = storeGroup.createEl("input", {
      type: "text",
      cls: "cw-input",
      placeholder: "Nama toko",
      value: initial?.store ?? config.stores[0] ?? "",
    });
    const chips = form.createDiv({ cls: "cw-chip-row" });
    for (const s of config.stores.slice(0, 5)) {
      const chip = chips.createEl("button", {
        text: s,
        cls: "cw-chip",
        attr: { type: "button" },
      });
      chip.addEventListener("click", () => {
        storeInput.value = s;
      });
    }

    // Promo note
    const noteGroup = form.createDiv({ cls: "cw-field" });
    noteGroup.createEl("label", { text: "Catatan promo (opsional)" });
    const noteInput = noteGroup.createEl("input", {
      type: "text",
      cls: "cw-input",
      placeholder: "Mis. Beli 2 gratis 1, member price...",
      value: initial?.note ?? "",
    });

    // Actions
    const actions = form.createDiv({ cls: "cw-sheet-actions" });
    if (isEdit && initial?.id && onDelete) {
      const delBtn = actions.createEl("button", {
        text: "Hapus",
        cls: "cw-btn cw-btn-danger",
        attr: { type: "button" },
      });
      delBtn.addEventListener("click", () => {
        onDelete(initial.id!);
        this.close();
      });
    }

    actions.createEl("button", {
      text: isEdit ? "Simpan Varian" : "Tambahkan ke Perbandingan",
      cls: "cw-btn cw-btn-primary cw-btn-block",
      attr: { type: "submit" },
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const label = labelInput.value.trim();
      const price = parseNumericInput(priceInput.value);
      const netAmount = parseNumericInput(netInput.value);
      const qty = Math.max(1, parseNumericInput(qtyInput.value) || 1);

      if (!label) {
        new Notice("Isi merk atau nama varian.");
        labelInput.focus();
        return;
      }
      if (price <= 0) {
        new Notice("Isi harga bayar lebih dari 0.");
        priceInput.focus();
        return;
      }
      if (netAmount <= 0) {
        new Notice("Isi netto/ukuran lebih dari 0.");
        netInput.focus();
        return;
      }

      onSave({
        id: initial?.id ?? createId("var"),
        label,
        price,
        netAmount,
        unit: unitSelect.value as UnitType,
        qty,
        store: storeInput.value.trim(),
        note: noteInput.value.trim() || undefined,
        recordedAt: initial?.recordedAt ?? getTodayISO(),
      });
      this.close();
    });
  }
}
