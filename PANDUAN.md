# Panduan Bucket Storage (UAS Cloud Computing)

## 1. Menjalankan di komputer (VS Code)
1. Install VS Code, lalu buka folder proyek ini: File > Open Folder.
2. Install ekstensi **Live Server** (Ritwick Dey): menu Extensions (Ctrl+Shift+X), cari "Live Server", Install.
3. Klik kanan `index.html` > **Open with Live Server**. Aplikasi terbuka di browser (http://127.0.0.1:5500).
   - Alternatif jika Node.js terpasang: buka terminal VS Code, jalankan `node server.js`, buka http://localhost:3000.

> Jangan dibuka dengan klik dua kali file `index.html`; gunakan Live Server agar file contoh bisa diakses.

## 2. Struktur proyek
```
index.html          halaman utama
css/style.css       tampilan
js/app.js           logika aplikasi
js/storage.js       lapisan penyimpanan (IndexedDB)
js/seed.js          data awal: 5 bucket, folder, 20 file
files/              file contoh (PDF, DOCX, XLSX, JPG) per bucket/folder
file-contoh-upload/ file untuk latihan unggah / drag and drop
server.js           web server Node.js (opsional)
package.json, vercel.json   konfigurasi
```

## 3. Deploy (pilih salah satu)

### A. Cloudflare (paling mudah, tanpa instal apa pun)
1. Buat akun gratis di https://dash.cloudflare.com (verifikasi email).
2. Dashboard > **Workers & Pages** > **Create application** > **Get started** > **Drag and drop your files**.
3. Isi nama project (huruf kecil, mis. `bucket-storage-namakamu`), klik Deploy / Continue.
4. Seret **folder proyek** (yang berisi `index.html` langsung di dalamnya) ke kotak upload, lalu **Save and Deploy**.
5. Salin URL yang muncul (contoh `https://bucket-storage-namakamu.pages.dev`). Buka di tab incognito untuk memastikan bisa diakses publik.

Cara cepat lain: https://cloudflare.com/drop - unggah folder/ZIP, dapat tautan sementara (aktif 1 jam). Klik **Claim** dan login agar permanen.
Menu Cloudflare bisa berubah sewaktu-waktu; ikuti tombol yang paling mirip.

### B. Vercel (butuh Node.js)
```
npx vercel
```
Login lewat browser, tekan Enter untuk semua pertanyaan, lalu `npx vercel --prod`. Salin URL Production.

## 4. Catatan
- Data disimpan di IndexedDB browser masing-masing pengunjung. Setiap pengunjung baru melihat data awal (5 bucket + file contoh).
- Tombol **Reset data demo** (kiri bawah) mengembalikan data ke kondisi awal.
