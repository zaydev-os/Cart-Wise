export type UnitType = "g" | "kg" | "ml" | "L" | "pcs" | "lusin" | "pack";

export type UnitDimension = "weight" | "volume" | "count";

export interface BudgetCategory {
  id: string;
  name: string;
  icon: string;
  defaultLimit: number;
  color?: string;
}

export interface CartWiseConfig {
  version: number;
  currencySymbol: string;
  defaultUnit: UnitType;
  categories: BudgetCategory[];
  stores: string[];
}

export interface BudgetTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  categoryId: string;
  itemName: string;
  amount: number;
  store: string;
  note?: string;
  productSlug?: string;
}

export interface BudgetMonthData {
  month: string; // YYYY-MM
  allocations: Record<string, number>; // categoryId -> monthly limit in Rp
  transactions: BudgetTransaction[];
  updatedAt: string;
}

export interface PriceVariant {
  id: string;
  label: string; // Merk / varian
  price: number; // Harga bayar (total harga paket/bundel)
  netAmount: number; // Isi bersih per item (mis. 1000 ml, 250 g, 12 pcs)
  unit: UnitType;
  qty: number; // Jumlah pack/item yang didapat (mis. beli 2 gratis 1 = 3)
  store: string;
  note?: string;
  recordedAt: string; // YYYY-MM-DD
}

export interface ProductData {
  slug: string;
  name: string;
  categoryId?: string;
  dimension: UnitDimension;
  variants: PriceVariant[];
  updatedAt: string;
}

export interface NormalizedVariant {
  variant: PriceVariant;
  totalBaseUnits: number; // g for weight, ml for volume, pcs for count
  baseUnitLabel: string; // "g" | "ml" | "pcs"
  displayFactor: number; // 100 for g/ml, 1 for pcs
  displayUnitLabel: string; // "100 g" | "100 ml" | "1 pcs"
  pricePerDisplayUnit: number; // Rp per 100g / 100ml / 1pcs
  pricePerBaseUnit: number; // Rp per 1g / 1ml / 1pcs
  pricePerLargeUnit?: number; // Rp per 1kg / 1L
  largeUnitLabel?: string; // "1 kg" | "1 L"
  isBest: boolean;
  savingsPercentVsMax: number;
  savingsPercentVsSecond: number;
  diffRpPerDisplayVsBest: number;
}

export interface CartWisePluginSettings {
  rootFolder: string;
}

export const DEFAULT_PLUGIN_SETTINGS: CartWisePluginSettings = {
  rootFolder: "CartWise",
};

export const DEFAULT_CONFIG: CartWiseConfig = {
  version: 1,
  currencySymbol: "Rp",
  defaultUnit: "g",
  categories: [
    { id: "sembako", name: "Sembako & Dapur", icon: "rice", defaultLimit: 1200000, color: "#4CAF50" },
    { id: "lauk", name: "Lauk, Sayur & Buah", icon: "fish", defaultLimit: 1500000, color: "#2196F3" },
    { id: "susu", name: "Susu & Kebutuhan Anak", icon: "milk", defaultLimit: 600000, color: "#FF9800" },
    { id: "kebersihan", name: "Sabun & Kebersihan", icon: "sparkles", defaultLimit: 350000, color: "#9C27B0" },
    { id: "cemilan", name: "Jajan & Minuman", icon: "cookie", defaultLimit: 350000, color: "#E91E63" },
  ],
  stores: ["Indomaret", "Alfamart", "Super Indo", "Pasar", "Tokopedia/Shopee"],
};
