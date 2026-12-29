import { App } from "obsidian";
import { BottomSheetModal } from "./BottomSheetModal";
import { CartWiseConfig } from "../types";
import { parseNumericInput } from "../utils";

export interface AllocationModalOptions {
  monthLabel: string;
  config: CartWiseConfig;
  allocations: Record<string, number>;
  onSave: (newAllocations: Record<string, number>) => Promise<void> | void;
}

export class AllocationModal extends BottomSheetModal {
  constructor(app: App, private opts: AllocationModalOptions) {
    super(app, `Budget ${opts.monthLabel}`);
  }

  renderBody(body: HTMLElement): void {
    const { config, allocations, onSave } = this.opts;
    const form = body.createEl("form", { cls: "cw-form" });
    const inputs: Array<{ id: string; input: HTMLInputElement }> = [];

    for (const cat of config.categories) {
      const group = form.createDiv({ cls: "cw-field" });
      group.createEl("label", {
        text: `${cat.name} (${config.currencySymbol})`,
      });
      const currentVal = allocations[cat.id] ?? cat.defaultLimit;
      const input = group.createEl("input", {
        type: "text",
        cls: "cw-input",
        value: String(Math.round(currentVal)),
        attr: { inputmode: "numeric", autocomplete: "off" },
      });
      inputs.push({ id: cat.id, input });
    }

    const actions = form.createDiv({ cls: "cw-sheet-actions" });
    const saveBtn = actions.createEl("button", {
      text: "Simpan Alokasi Budget",
      cls: "cw-btn cw-btn-primary cw-btn-block",
      attr: { type: "submit" },
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      saveBtn.disabled = true;
      const next: Record<string, number> = { ...allocations };
      for (const item of inputs) {
        next[item.id] = Math.max(0, Math.round(parseNumericInput(item.input.value)));
      }
      await onSave(next);
      this.close();
    });
  }
}
