import { App, Modal } from "obsidian";
import { attachKeyboardSafeBehavior } from "../utils";

export abstract class BottomSheetModal extends Modal {
  private cleanupViewport?: () => void;
  protected sheetEl!: HTMLElement;

  constructor(app: App, private sheetTitle: string) {
    super(app);
  }

  onOpen(): void {
    this.modalEl.addClass("cw-modal-bottom-sheet");
    this.containerEl.addClass("cw-modal-container");

    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("cw-sheet-content");

    // Drag handle visual cue for mobile bottom sheet
    contentEl.createDiv({ cls: "cw-sheet-handle" });

    const header = contentEl.createDiv({ cls: "cw-sheet-header" });
    header.createEl("h3", { text: this.sheetTitle, cls: "cw-sheet-title" });
    const closeBtn = header.createEl("button", {
      text: "✕",
      cls: "cw-icon-btn",
      attr: { "aria-label": "Tutup", type: "button" },
    });
    closeBtn.addEventListener("click", () => this.close());

    this.sheetEl = contentEl.createDiv({ cls: "cw-sheet-body" });
    this.cleanupViewport = attachKeyboardSafeBehavior(this.modalEl);

    this.renderBody(this.sheetEl);
  }

  abstract renderBody(body: HTMLElement): void;

  onClose(): void {
    if (this.cleanupViewport) {
      this.cleanupViewport();
      this.cleanupViewport = undefined;
    }
    this.contentEl.empty();
  }
}
