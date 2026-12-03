# Sekitar Villaito Dago — Peta Interaktif

Peta SVG interaktif minimalis untuk memperkenalkan berbagai tempat ngopi, bakmi, masakan Indonesia, dan restoran di sekitar **Villaito Dago** (`@villaito.dago`).

## Fitur Utama
- **Peta SVG Minimalis Jalan Asli OpenStreetMap:** Berpusat pada ikon Villaito Dago berdenyut + handle Instagram `@villaito.dago` klik-langsung.
- **Mode "Semua" Bersih (Ikon Saja) & Filter Kategori:** Di mode *"Semua"*, tampil ikon-ikon mungil tepat di lokasi aslinya (bisa di-*pinch zoom* hingga 3× lebih dekat). Nama tempat muncul otomatis dengan penempatan 4-arah anti-tumpuk saat memilih filter kategori (`Kopi`, `Makan`).
- **Animasi Mobil, Jejak Emas & Suara Kartun:** Ikon mobil menyusuri jalan nyata dari Villaito Dago menuju POI pilihan lengkap dengan efek suara kartun (Web Audio API, 0 KB) + tombol *mute/unmute*, sambil memunculkan nama-nama jalan yang dilewati secara dinamis.
- **Detail POI & Stay-in-Place Exploration:** Kartu info berisi deskripsi singkat, jarak berkendara (km), estimasi waktu tempuh, foto tempat asli, dan tautan Google Maps. Saat kartu ditutup, kamera tetap di area tersebut agar pengunjung bebas menjelajah ikon sekitarnya.
- **Floating CTA Booking WhatsApp:** Tombol **"Booking Sekarang!"** melayang di kanan bawah layar.

---

## Cara Menambah / Mengubah POI
1. Edit file `daftar_POI.xlsx` (*Display Name*, *Deskripsi singkat*, *Kategori*, dan *Link Google Maps*).
2. Jika memakai kategori baru, taruh file ikon `<nama_kategori>.png` (256×256 transparan) ke folder `assets/icons/`.
3. Jalankan:
   ```bash
   python scripts/sync_poi.py
   ```
4. Commit & push ke GitHub — GitHub Pages akan terbarui otomatis.
