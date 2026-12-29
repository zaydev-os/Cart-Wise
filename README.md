# CartWise — Obsidian Household Budget & Unit-Price Comparator

Plugin Obsidian **100% offline-first** dan **mobile-first** (Desktop & Android) untuk:
1. Mengatur **budget belanja bulanan keluarga** (`CartWise/budget/YYYY-MM.md`).
2. Membandingkan **harga per unit (`g/kg`, `ml/L`, `pcs/lusin/pack`)** secara cepat di depan rak toko dan menyimpan riwayat ke `CartWise/products/<slug>.md`.

## Instalasi di Obsidian Android via BRAT
1. Pastikan community plugin **BRAT** sudah terpasang dan aktif.
2. Buka **Settings → BRAT → Add Beta plugin**.
3. Masukkan URL repo ini: `https://github.com/zaydev-os/Cart-Wise`
4. Klik **Add Plugin**, lalu aktifkan **CartWise** di daftar Community Plugins.
5. Untuk tarik update terbaru kapan saja: buka **BRAT → Check for updates**.

## Struktur Data di Vault
```text
CartWise/
├── config.json              # Master kategori budget, satuan default, & toko favorit
├── budget/
│   └── YYYY-MM.md           # Alokasi budget bulanan & log transaksi aktual
└── products/
    └── <slug-komoditas>.md  # Database perbandingan harga per komoditas
```

## Fitur Utama
- **Budget Bulanan:** Monitor sisa budget, progress bar per kategori, switcher bulan, dan catat belanja cepat.
- **Kalkulator Bandingkan Harga (Unit-Price Comparator):** Normalisasi otomatis ke harga per `100 g`, `100 ml`, atau `1 pcs`, dukung promo bundel (mis. *beli 2 gratis 1* lewat stepper jumlah), badge **PALING HEMAT**, dan tombol **Catat Beli** langsung ke budget.
- **Mobile Keyboard Safe:** Semua form memakai *Bottom-Sheet Modal* dengan `env(safe-area-inset-bottom)` + `visualViewport` listener + auto `scrollIntoView`.
- **Thumb-Friendly:** Seluruh tombol aksi utama, tab navigasi, dan stepper minimal tinggi `44px`.

## Development
```bash
npm install
npm run build
```
