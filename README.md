# Jexk Vector

Web Laravel untuk mengubah gambar raster jadi vector, dari fitur `/vector` bot Obscura.
Upload logo/ilustrasi, pilih jumlah warna 2–8, unduh:

- **SVG master** — grup terpisah per warna
- **ZIP layer** — PNG transparan sejajar + SVG per warna, siap ditumpuk/dianimasikan di Alight Motion
- **XML Alight Motion** — scene path native eksperimental (belum diverifikasi di aplikasi)

Tracing (k-means grouping warna + boundary tracing) jalan **di browser pengguna**
(`public/js/vector-core.js`), jadi gambar tidak pernah diupload ke server dan
hosting PHP biasa seperti InfinityFree cukup — tanpa Python/OpenCV.
Laravel hanya menyajikan halaman. Gratis, tanpa login, tanpa database.

Hasil paling bagus untuk logo/ilustrasi warna rata. Warna mirip otomatis digabung,
bintik kecil dibuang, tepian dihaluskan.

## Deploy InfinityFree

Paket `jexk-vector-htdocs.zip` diekstrak langsung di `/htdocs`
(index.php + js/ di root, app Laravel di folder `laravel/` yang diblokir dari akses web).
Tidak perlu database/migrasi. Sesuaikan `APP_URL` di `laravel/.env` dengan subdomain.
