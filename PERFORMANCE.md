# PERFORMANCE.md — Web Performance Audit & Optimization

**Project:** DibiEdu LMS (Mini Project React)  
**Assignment:** [FWD 13] Web Performance in Front End  
**Route yang diaudit:** `/` (HomePage)  
**Aksi pengguna saat audit:** membuka halaman utama tanpa login (guest), menunggu daftar student directory selesai dimuat (halaman 1, 8 user pertama dari DummyJSON), tanpa interaksi tambahan selama audit.

---

## 1. Kondisi Audit Awal

### Identitas dan lingkungan pengukuran

| Item                | Nilai                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Commit awal         | [`77547b8`](https://github.com/hadidsukma15/-Mini-Project-React/commit/77547b8) — `chore: baseline state before performance optimization`              |
| Commit akhir (kode) | [`ce23942`](https://github.com/hadidsukma15/-Mini-Project-React/commit/ce23942) — `perf: lazy-load non-home routes and remove unused genai import`     |
| Isi commit baseline | Kondisi project sebelum optimasi, termasuk fitur ChatWidget + `server/` yang sudah ada. Diff optimasi dapat dilihat dengan `git diff 77547b8 ce23942`. |
| Build               | `npm run build` (Vite 8.3.8)                                                                                                                           |
| Server yang diaudit | `npx vite preview --port 4173 --strictPort` → `http://localhost:4173/`                                                                                 |
| Versi Node / npm    | Node v24.21.0 / npm 11.19.0                                                                                                                            |
| Browser             | Chrome for Testing 153.0.8010.12 (`chrome-headless-shell`, headless mode)                                                                              |
| Lighthouse          | 13.9.0                                                                                                                                                 |
| Mode audit          | Lighthouse Navigation, kategori `performance,accessibility,seo`                                                                                        |
| Profil perangkat    | Default Lighthouse mobile emulation + simulated throttling (konfigurasi default Lighthouse, tidak diubah antara before dan after)                      |
| Pengaturan lain     | Tidak ada override; cache/storage di-reset otomatis oleh Lighthouse setiap run; data dan API (`https://dummyjson.com`) sama untuk semua run            |
| Kondisi sesi        | Guest (tanpa token login), locale/identitas sesi sama untuk semua run                                                                                  |

### Perintah reproduksi

```bash
# 1) build dan jalankan preview
npm run build
npx vite preview --port 4173 --strictPort

# 2) jalankan Lighthouse 3 kali (di terminal lain)
#    (contoh dengan Lighthouse CLI global/npx; atur CHROME_PATH jika perlu)
for i in 1 2 3; do
  npx lighthouse http://localhost:4173/ \
    --only-categories=performance,accessibility,seo \
    --output=html \
    --output-path=public/performance/evidence/before-$i.html
done
```

### Bukti audit awal (3 run)

Laporan HTML self-contained (dapat dibuka langsung di browser). Format HTML adalah format ekspor native Lighthouse; dokumen assignment tidak mewajibkan HTML, yang diwajibkan adalah link/lokasi enam bukti berlabel `before-1` s.d. `after-3`.

Lokasi di repository: `public/performance/evidence/`. Saat dev/preview/deploy, file ini juga dapat diakses lewat URL (mis. `http://localhost:5173/performance/evidence/before-1.html`).

- [before-1.html](public/performance/evidence/before-1.html)
- [before-2.html](public/performance/evidence/before-2.html)
- [before-3.html](public/performance/evidence/before-3.html)

| Run        | Performance | Accessibility | SEO    | LCP           | CLS        | TBT      |
| ---------- | ----------- | ------------- | ------ | ------------- | ---------- | -------- |
| before-1   | 100         | 95            | 92     | 755.18 ms     | 0.0508     | 0 ms     |
| before-2   | 100         | 95            | 92     | 753.06 ms     | 0.0508     | 0 ms     |
| before-3   | 100         | 95            | 92     | 753.41 ms     | 0.0508     | 0 ms     |
| **Median** | **100**     | **95**        | **92** | **753.41 ms** | **0.0508** | **0 ms** |

> Catatan satuan: LCP dan TBT dalam **milidetik (ms)**, CLS berupa rasio tanpa satuan (unitless).

---

## 2. Masalah yang Dipilih dan Bukti Penyebab

### Gejala / temuan

1. **Network / build output (baseline):** seluruh JavaScript aplikasi dimuat sebagai **satu bundle** `dist/assets/index-PWkqRB3d.js` berukuran **439.16 kB (gzip 124.70 kB)**.
2. **Lighthouse detail audit:** `unused-javascript` melaporkan estimated savings **72 KiB**; `total-byte-weight` halaman **263 KiB**.
3. **Kode sumber:** `src/App.jsx` mengimpor semua halaman secara statis (`LoginPage`, `RegisterPage`, `DashboardPage`, `UserDetailPage`, `NotFoundPage`) dan `ChatWidget`. `src/pages/DashboardPage.jsx` juga memiliki `import { Chat } from '@google/genai'` yang **tidak pernah dipakai** di file tersebut. Import statis ini membuat kode dashboard + SDK `@google/genai` ikut masuk ke bundle awal yang diunduh pada route `/`, padahal halaman home tidak membutuhkannya.

### Hubungan dengan metrik target

- Bundle JavaScript awal yang besar menambah **parse/compile dan execution cost** di main thread → berpotensi meningkatkan **TBT** dan menunda **LCP** pada perangkat/throttling yang lebih lambat.
- Pada audit lokal ini, TBT baseline sudah **0 ms** dan Performance score sudah **100**, sehingga perbaikan tidak terlihat sebagai kenaikan skor di Lighthouse; dampak nyata terlihat pada **ukuran bundle, total byte weight, dan unused JS** (lihat bagian 3 dan 4).

---

## 3. Implementasi Perbaikan

### File yang diubah

1. `src/App.jsx`
   - Mengubah import halaman non-home menjadi dynamic import dengan `React.lazy`.
   - Menambahkan `Suspense` dengan fallback `LoadingBlock` untuk route yang di-lazy.
   - `HomePage`, `Navbar`, `Layout`, dan `ScrollManager` tetap eager agar LCP halaman home tidak tertunda.
2. `src/pages/DashboardPage.jsx`
   - Menghapus import yang tidak terpakai: `import { Chat } from '@google/genai'`.

### Diff inti

```diff
--- a/src/App.jsx
+++ b/src/App.jsx

+import { lazy, Suspense } from 'react'
 import { Outlet, Route, Routes } from 'react-router-dom'

 import HomePage from './pages/HomePage'
-import LoginPage from './pages/LoginPage'
-import RegisterPage from './pages/RegisterPage'
-import DashboardPage from './pages/DashboardPage'
-import UserDetailPage from './pages/UserDetailPage'
-import NotFoundPage from './pages/NotFoundPage'
+import { LoadingBlock } from './components/ui/Spinner'
+
+const LoginPage = lazy(() => import('./pages/LoginPage'))
+const RegisterPage = lazy(() => import('./pages/RegisterPage'))
+const DashboardPage = lazy(() => import('./pages/DashboardPage'))
+const UserDetailPage = lazy(() => import('./pages/UserDetailPage'))
+const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
+const ChatWidget = lazy(() => import('./components/ChatWidget'))

-      <Routes>
+      <Suspense fallback={<LoadingBlock message="Memuat halaman…" />}>
+        <Routes>

-      </Routes>
+        </Routes>
+      </Suspense>

--- a/src/pages/DashboardPage.jsx
+++ b/src/pages/DashboardPage.jsx

 import ChatWidget from '../components/ChatWidget'
-import { Chat } from '@google/genai'
```

### Mengapa perbaikan ini membantu

- Route-level code splitting memisahkan `LoginPage`, `RegisterPage`, `DashboardPage`, `UserDetailPage`, `NotFoundPage`, dan `ChatWidget` ke chunk terpisah, sehingga JavaScript yang dibutuhkan untuk merender halaman home lebih kecil.
- Menghapus import `@google/genai` yang tidak dipakai mengeliminasi dependensi besar yang sebelumnya ikut ter-bundle tanpa alasan fungsional.
- CSS `ChatWidget.css` juga tidak lagi ikut di main CSS halaman home.

### Bukti ukuran build sebelum vs sesudah

| Artefak                          | Sebelum                    | Sesudah                                                                                                                                                                               | Selisih                                              |
| -------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Main JS (`index-*.js`)           | 439.16 kB (gzip 124.70 kB) | 279.16 kB (gzip 89.02 kB)                                                                                                                                                             | **−160.00 kB (−36.4%)**; gzip **−35.68 kB (−28.6%)** |
| Main CSS (`index-*.css`)         | 33.14 kB (gzip 7.39 kB)    | 33.01 kB (gzip 7.39 kB)                                                                                                                                                               | −0.13 kB                                             |
| CSS lazy `ChatWidget-*.css`      | (masuk main CSS)           | 2.11 kB (gzip 0.74 kB)                                                                                                                                                                | dipisah dari initial                                 |
| Chunk lazy baru                  | —                          | `LoginPage` 3.26 kB, `RegisterPage` 3.47 kB, `UserDetailPage` 4.16 kB, `DashboardPage` 10.69 kB, `ChatWidget` 2.88 kB, `NotFoundPage` 0.69 kB, `Input` 0.80 kB, `jsx-runtime` 8.78 kB | dimuat saat route terkait dibuka                     |
| Lighthouse total byte weight     | 263 KiB                    | 238 KiB                                                                                                                                                                               | **−25 KiB**                                          |
| Lighthouse unused JS (estimated) | 72 KiB                     | 39 KiB                                                                                                                                                                                | **−33 KiB**                                          |

> Catatan: `npm run build` sesudah optimasi menghasilkan nama file ber-hash baru (`index-*.js`) sesuai standar Vite.

---

## 4. Pengukuran Ulang (3 Run, Kondisi Sama)

Laporan HTML:

- [after-1.html](public/performance/evidence/after-1.html)
- [after-2.html](public/performance/evidence/after-2.html)
- [after-3.html](public/performance/evidence/after-3.html)

| Run        | Performance | Accessibility | SEO    | LCP           | CLS        | TBT      |
| ---------- | ----------- | ------------- | ------ | ------------- | ---------- | -------- |
| after-1    | 100         | 95            | 92     | 756.30 ms     | 0.0508     | 1 ms     |
| after-2    | 100         | 95            | 92     | 753.20 ms     | 0.0508     | 0 ms     |
| after-3    | 100         | 95            | 92     | 752.90 ms     | 0.0508     | 0 ms     |
| **Median** | **100**     | **95**        | **92** | **753.20 ms** | **0.0508** | **0 ms** |

### Tabel enam hasil (before vs after)

| Metrik | Median Before | Median After | Selisih (After − Before)     |
| ------ | ------------- | ------------ | ---------------------------- |
| LCP    | 753.41 ms     | 753.20 ms    | **−0.21 ms** (membaik tipis) |
| CLS    | 0.0508        | 0.0508       | **0**                        |
| TBT    | 0 ms          | 0 ms         | **0 ms**                     |

### Interpretasi, variasi, dan tradeoff

- Secara angka Lighthouse, LCP/CLS/TBT **hampir tidak berubah**. LCP berada di kisaran ~753 ms dengan variasi ±0.2–3 ms antar-run; CLS konstan 0.0508; TBT 0–1 ms. Hal ini wajar karena:
  - audit dijalankan di **localhost** dengan build production yang sangat cepat (LCP element berupa teks hero, bukan aset gambar besar);
  - skor Performance sudah mentok di **100** sejak baseline;
  - TBT sudah 0 ms sehingga tidak ada ruang perbaikan yang terukur.
- Dampak perbaikan yang terukur dan konsisten adalah pada **ukuran bundle awal (−36.4%)**, **total byte weight (−25 KiB)**, dan **estimasi unused JS (−33 KiB)**. Ini mengurangi biaya transfer/parse JavaScript untuk pengguna, terutama pada jaringan/perangkat lebih lambat yang tidak tercermin pada kondisi lokal ini.
- **Tradeoff:** route yang di-lazy kini memerlukan satu request chunk tambahan saat pertama kali dibuka dan menampilkan fallback `Memuat halaman…` sesaat. Pada run `after-1`, TBT tercatat 1 ms (variasi pengukuran), bukan regresi signifikan.
- Variasi antar-run terutama dipengaruhi latensi respons API `dummyjson.com` dan scheduling browser, karena data student directory diambil secara live.

---

## 5. Pemeriksaan Fungsi, Aksesibilitas, dan SEO

### 5.1 Alur pengguna (fungsi)

Diuji dengan Playwright headless terhadap `http://localhost:4173/` setelah optimasi:

- Home page berhasil memuat daftar student directory (halaman 1, user pertama: **Emily Johnson**, total **"50 pengguna terdaftar"**).
- Klik pagination halaman **2** berhasil mengubah isi daftar (user pertama halaman 2: **Ethan Martinez**, data berubah).
- Klik **"Lihat Detail"** berhasil navigasi ke **`/users/9`**.
- Membuka langsung lazy route **`/login`** berhasil merender halaman login (**"Selamat datang kembali, learner!"**).
- **Console error: 0**.
- Hasil: **alur utama berhasil; tidak ada regresi fungsi.**

### 5.2 Pemeriksaan aksesibilitas

- Audit Lighthouse kategori Accessibility: **95 (before) → 95 (after)**.
- Satu audit yang gagal (tetap sama sebelum/sesudah):
  - `color-contrast` — "Background and foreground colors do not have a sufficient contrast ratio." Contoh elemen: badge role (`text-[10px] ... bg-[#f...]`) dan `<dt class="text-[#9aa0a8]">` pada kartu user.
- Hasil aktual: tidak ada regresi dari perubahan ini; masalah kontras warna adalah temuan lama yang dapat diperbaiki pada iterasi berikutnya.

### 5.3 Pemeriksaan SEO

- Audit Lighthouse kategori SEO: **92 (before) → 92 (after)**.
- Pemeriksaan yang lolos: `document-title`, `meta-description`, `html-has-lang`, `link-text`, `image-alt`.
- Satu audit gagal: `robots-txt` — "robots.txt is not valid (19 errors found)". Penyebab aktual: `GET /robots.txt` pada SPA/Netlify redirect mengembalikan `index.html`, bukan file `robots.txt` yang valid.
- Hasil aktual: tidak ada regresi dari perubahan ini; `robots.txt` perlu ditambahkan di `public/` agar tidak fallback ke `index.html`.

---

## 6. Kesimpulan

Perbaikan yang diterapkan adalah **code splitting route non-home dengan `React.lazy` + `Suspense` dan penghapusan import `@google/genai` yang tidak terpakai di `DashboardPage`**. Perbaikan ini terbukti mengurangi main JavaScript bundle dari **439.16 kB menjadi 279.16 kB (−36.4%, gzip −28.6%)**, menurunkan total byte weight Lighthouse dari **263 KiB ke 238 KiB**, dan menurunkan estimasi unused JS dari **72 KiB ke 39 KiB**.

Metrik Lighthouse LCP/CLS/TBT pada kondisi lokal ini nyaris tidak berubah (LCP −0.21 ms, CLS 0, TBT 0 ms) karena baseline sudah sangat cepat (Performance 100, TBT 0 ms); kesimpulan diambil berdasarkan angka aktual dan bukan klaim perbaikan skor. Fungsi utama, aksesibilitas, dan SEO tidak mengalami regresi; temuan lama `color-contrast` dan `robots.txt` tetap tercatat untuk perbaikan lanjutan.

### Daftar tautan bukti

- [before-1.html](public/performance/evidence/before-1.html)
- [before-2.html](public/performance/evidence/before-2.html)
- [before-3.html](public/performance/evidence/before-3.html)
- [after-1.html](public/performance/evidence/after-1.html)
- [after-2.html](public/performance/evidence/after-2.html)
- [after-3.html](public/performance/evidence/after-3.html)
