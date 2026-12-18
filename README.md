# PROFIL DIVISI QM-GP | PT. TTRI
**Digital Quality Management Platform – Divisi QM-GP**

## Fitur Utama
- **Dashboard Eksekutif**: KPI mutu & operasional real-time dari Cloud Firestore, 6 grafik interaktif, dan peringatan kondisi lapangan.
- **Quality Inspection**: Formulir inspeksi dinamis untuk **BAJA LEBAR**, **BAJA BALOK**, dan **BAJA BULAT** (Visual, Multi-Point Dimensi, Berat, Pengujian Tambahan, Kondisi Fisik, Dokumentasi Foto, Evaluasi Status & Matriks Otoritas).
- **Operational Monitoring**: Pencatatan faktor cuaca, kepadatan area pengiriman, ketersediaan area inspeksi, dan analisis keterlambatan.
- **NCR & CAPA Management**: Laporan ketidaksesuaian, alur verifikasi, analisis **5 Why** & **Fishbone (6M)**, serta persetujuan efektivitas.
- **Audit Management**: Perencanaan, daftar periksa ISO, temuan audit, dan penutupan.
- **Document Management**: Repositori dokumen terkendali (SOP, WI, Standar Mutu) dengan riwayat revisi dan indeksasi RAG untuk AI.
- **QM-GP AI Assistant**: Berbasis Gemini API di sisi server (`POST /api/ai/chat`, `POST /api/ai/analyze`) dengan sitasi dokumen resmi dan larangan keputusan sepihak.
- **Reports & Analytics**: Ekspor **PDF**, **Excel (.xlsx)**, dan tata letak siap cetak.
- **User Management & Settings**: 6 peran RBAC (`Administrator`, `QM-GP Manager`, `Quality Supervisor`, `Quality Inspector`, `Quality Analyst`, `Auditor`), Master Produk Baja, Matriks Otoritas, Audit Trail, dan Cadangan JSON.
- **Offline Queue**: Penyimpanan sementara di perangkat saat koneksi terputus dan sinkronisasi idempoten saat kembali online.

## Pengaturan Lokal & Variabel Lingkungan
1. Pasang dependensi: `npm install`
2. Pastikan `GEMINI_API_KEY` tersedia di lingkungan server (atau Secrets panel).
3. Aturan keamanan Firestore berada di `firestore.rules` dan skema di `firebase-blueprint.json`.
4. Jalankan server pengembangan: `npm run dev` (berjalan di port `3000`).

## Build & Deployment (Google Cloud Run)
1. Bangun bundel produksi frontend & server: `npm run build`
2. Jalankan server produksi: `npm run start` (`node dist/server.mjs` pada port `3000` / `process.env.PORT`).
3. Deploy ke Google Cloud Run dengan variabel lingkungan `NODE_ENV=production` dan `GEMINI_API_KEY` terpasang aman sebagai Secret.
