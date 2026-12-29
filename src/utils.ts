import type {
  NormalizedVariant,
  PriceVariant,
  UnitDimension,
  UnitType,
} from "./types";

export const UNIT_META: Record<
  UnitType,
  { dimension: UnitDimension; toBase: number; label: string }
> = {
  g: { dimension: "weight", toBase: 1, label: "g" },
  kg: { dimension: "weight", toBase: 1000, label: "kg" },
  ml: { dimension: "volume", toBase: 1, label: "ml" },
  L: { dimension: "volume", toBase: 1000, label: "L" },
  pcs: { dimension: "count", toBase: 1, label: "pcs" },
  lusin: { dimension: "count", toBase: 12, label: "lusin" },
  pack: { dimension: "count", toBase: 1, label: "pack" },
};

export function getUnitDimension(unit: UnitType): UnitDimension {
  return UNIT_META[unit].dimension;
}

export function getUnitsForDimension(dimension: UnitDimension): UnitType[] {
  if (dimension === "weight") return ["g", "kg"];
  if (dimension === "volume") return ["ml", "L"];
  return ["pcs", "lusin", "pack"];
}

export function getDimensionLabel(dimension: UnitDimension): string {
  if (dimension === "weight") return "Berat (g/kg)";
  if (dimension === "volume") return "Volume (ml/L)";
  return "Jumlah (pcs/lusin)";
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "produk-baru";
}

export function createId(prefix = "cw"): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function getCurrentMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function getTodayISO(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split("-");
  const y = parseInt(yStr, 10) || new Date().getFullYear();
  const m = parseInt(mStr, 10) || new Date().getMonth() + 1;
  const dt = new Date(y, m - 1 + delta, 1);
  return getCurrentMonthKey(dt);
}

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const m = parseInt(mStr, 10);
  if (!m || m < 1 || m > 12) return monthKey;
  return `${MONTH_NAMES_ID[m - 1]} ${yStr}`;
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  if (!m || !d) return isoDate;
  const shortMonths = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  return `${d} ${shortMonths[m - 1] ?? parts[1]}`;
}

export function formatCurrency(amount: number, symbol = "Rp"): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? "-" : "";
  const abs = Math.abs(rounded);
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}${symbol} ${formatted}`;
}

export function formatUnitPrice(amount: number, symbol = "Rp"): string {
  if (!Number.isFinite(amount)) return `${symbol} 0`;
  if (amount >= 100) {
    return formatCurrency(amount, symbol);
  }
  const fixed = amount.toFixed(1).replace(".", ",");
  return `${symbol} ${fixed}`;
}

export function parseNumericInput(raw: string): number {
  if (!raw) return 0;
  // Support Indonesian thousands separator (dot) and decimal comma
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    return parseFloat(cleaned.replace(/\./g, "")) || 0;
  }
  const normalized = cleaned.replace(/,/g, ".");
  const val = parseFloat(normalized);
  return Number.isFinite(val) ? val : 0;
}

export function normalizeVariants(variants: PriceVariant[]): NormalizedVariant[] {
  if (variants.length === 0) return [];

  const preliminary = variants.map((variant) => {
    const meta = UNIT_META[variant.unit] ?? UNIT_META.pcs;
    const qty = Math.max(0.0001, variant.qty || 1);
    const net = Math.max(0.0001, variant.netAmount || 0);
    const totalBaseUnits = net * qty * meta.toBase;
    const price = Math.max(0, variant.price || 0);

    let baseUnitLabel = "pcs";
    let displayFactor = 1;
    let displayUnitLabel = "1 pcs";
    let largeUnitLabel: string | undefined;
    let pricePerLargeUnit: number | undefined;

    if (meta.dimension === "weight") {
      baseUnitLabel = "g";
      displayFactor = 100;
      displayUnitLabel = "100 g";
      largeUnitLabel = "1 kg";
      pricePerLargeUnit = (price / totalBaseUnits) * 1000;
    } else if (meta.dimension === "volume") {
      baseUnitLabel = "ml";
      displayFactor = 100;
      displayUnitLabel = "100 ml";
      largeUnitLabel = "1 L";
      pricePerLargeUnit = (price / totalBaseUnits) * 1000;
    }

    const pricePerBaseUnit = totalBaseUnits > 0 ? price / totalBaseUnits : 0;
    const pricePerDisplayUnit = pricePerBaseUnit * displayFactor;

    return {
      variant,
      totalBaseUnits,
      baseUnitLabel,
      displayFactor,
      displayUnitLabel,
      pricePerDisplayUnit,
      pricePerBaseUnit,
      pricePerLargeUnit,
      largeUnitLabel,
    };
  });

  const sorted = [...preliminary].sort(
    (a, b) => a.pricePerDisplayUnit - b.pricePerDisplayUnit
  );

  const minPrice = sorted[0]?.pricePerDisplayUnit ?? 0;
  const maxPrice = sorted[sorted.length - 1]?.pricePerDisplayUnit ?? 0;
  const secondPrice = sorted[1]?.pricePerDisplayUnit ?? minPrice;

  return sorted.map((item, idx) => {
    const isBest = item.pricePerDisplayUnit === minPrice && minPrice > 0;
    const savingsPercentVsMax =
      isBest && maxPrice > minPrice
        ? Math.round(((maxPrice - minPrice) / maxPrice) * 100)
        : 0;
    const savingsPercentVsSecond =
      idx === 0 && secondPrice > minPrice
        ? Math.round(((secondPrice - minPrice) / secondPrice) * 100)
        : 0;
    const diffRpPerDisplayVsBest = Math.max(
      0,
      item.pricePerDisplayUnit - minPrice
    );

    return {
      ...item,
      isBest,
      savingsPercentVsMax,
      savingsPercentVsSecond,
      diffRpPerDisplayVsBest,
    };
  });
}

export function attachKeyboardSafeBehavior(containerEl: HTMLElement): () => void {
  const vv = window.visualViewport;
  const updateInset = () => {
    if (!vv) return;
    const keyboardHeight = Math.max(
      0,
      window.innerHeight - vv.height - vv.offsetTop
    );
    containerEl.style.setProperty("--cw-keyboard-inset", `${Math.round(keyboardHeight)}px`);
  };

  const onFocusIn = (e: FocusEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (
      target.tagName === "INPUT" ||
      target.tagName === "SELECT" ||
      target.tagName === "TEXTAREA"
    ) {
      window.setTimeout(() => {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 250);
    }
  };

  containerEl.addEventListener("focusin", onFocusIn);
  if (vv) {
    vv.addEventListener("resize", updateInset);
    vv.addEventListener("scroll", updateInset);
    updateInset();
  }

  return () => {
    containerEl.removeEventListener("focusin", onFocusIn);
    if (vv) {
      vv.removeEventListener("resize", updateInset);
      vv.removeEventListener("scroll", updateInset);
    }
    containerEl.style.removeProperty("--cw-keyboard-inset");
  };
}
