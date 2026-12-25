# Pengacak Kelompok & Piket Kelas

Web app statis berbasis HTML, CSS, dan JavaScript murni untuk membagi kelompok belajar dan jadwal piket mingguan secara adil tanpa pasangan berulang, siap dibagikan ke WhatsApp atau disimpan sebagai PDF.

## Fitur

- **2 Mode Pengacakan:**
  - **Kelompok** — bagi berdasarkan jumlah kelompok atau jumlah anggota per kelompok.
  - **Piket Mingguan** — pilih hari piket (Senin–Sabtu) dan tambahkan daftar tugas opsional untuk dibagi merata.
- **Anti Pasangan Berulang:** riwayat pasangan, susunan kelompok utuh, dan tugas piket dicatat saat kamu menekan **Kunci hasil**, sehingga putaran berikutnya otomatis meminimalkan pengulangan.
- **Siswa Tidak Hadir & Alasan Izin:** siswa yang tidak hadir tetap masuk ke hitungan kelompok (penanda miring/abu-abu), tetapi tidak diberi tugas piket dan tidak dicatat ke riwayat. Mendukung format `"kutip"`, `(kurung)`, maupun ` - `.
- **Aturan Jangan Disatukan:** pisahkan pasangan nama tertentu secara otomatis (contoh: `Andi, Budi`).
- **Siap Bagikan (WhatsApp & PDF):**
  - **Salin untuk WhatsApp** & **Kirim ke WhatsApp** dalam format teks rapi.
  - **Simpan PDF** dengan tata letak cetak A4 bersih tanpa tombol atau formulir.
- **Proteksi Anti-Spam & Toast Notification:** jeda 4 detik pada setiap tombol aksi (tombol **Acak** dan **Kunci hasil** saling mengunci) serta notifikasi toast di bagian atas layar.
- **Modal Panduan & Back to Top:** pop up buku panduan penggunaan untuk pemula dan tombol kembali ke atas halaman.
- **Responsif (Dark Mode):** tema *Midnight Navy & Teal* yang nyaman dibuka di desktop maupun HP.

## Struktur File

```text
pengacak-kelompok-dan-piket-kelas/
├── index.html   # Struktur halaman, navbar, hero header, form/hasil, modal panduan, dan footer
├── style.css    # Styling tema Midnight Navy & Teal, modal, toast, responsif HP, dan layout cetak A4
├── script.js    # Algoritma pengacakan, riwayat localStorage, cooldown, WhatsApp/PDF, dan modal panduan
└── README.md    # Dokumentasi proyek
```

## Cara Pakai

1. Buka file `index.html` di browser (atau akses melalui GitHub Pages setelah di-deploy di `https://adjiatmajaya.github.io/pengacak-kelompok-dan-piket-kelas/`).
2. Isi **Judul** (opsional) dan masukkan **Daftar nama** (satu nama per baris) pada panel kiri.
3. Jika ada yang izin/sakit, tulis di kolom **Tidak hadir hari ini** (contoh: `Budi "izin"` atau `Citra (sakit)`).
4. Pilih mode **Kelompok** atau **Piket mingguan**, atur opsi yang dibutuhkan, lalu klik **Acak** untuk melihat pratinjau.
5. Klik **Kunci hasil** agar susunan tersimpan ke riwayat, lalu gunakan **Salin untuk WhatsApp**, **Kirim ke WhatsApp**, atau **Simpan PDF**.
6. Klik tombol **Panduan** di bagian kanan atas jika membutuhkan ringkasan langkah penggunaan.

## Teknologi

- **HTML5, CSS3, dan Vanilla JavaScript** (tanpa framework & tanpa CDN font/ikon eksternal)
- **Web API:**
  - `localStorage` (penyimpanan pengaturan & riwayat)
  - Web Crypto API (`crypto.getRandomValues` untuk pengacakan yang lebih merata)
  - Clipboard API (`navigator.clipboard.writeText`) & Print API (`window.print()`)
- **Ikon:** Inline SVG untuk ikon buku pada tombol **Panduan**

## Catatan Keamanan & Penyimpanan

- Aplikasi berjalan **100% client-side** tanpa backend, database, maupun API key.
- Semua data (daftar nama, pengaturan, dan riwayat putaran) disimpan secara lokal di browser masing-masing pengguna menggunakan `localStorage` dengan key `pengacak-kelas-v1` dan tidak dikirim ke server mana pun.

## Kredit

Dibuat oleh **Muhamad Adji Atmajaya** — © 2026 Muhamad Adji Atmajaya | Graphic Design & Tech Enthusiast