# Recap Lumeo: semua fitur dan semua yang terjadi (per 11 Desember 2026)

Recap internal untuk owner. Jangan dikutip apa adanya di X. Catatan vault dan token sengaja tidak ada di file ini karena repo-nya publik; catatan itu disimpan di folder catatan sesi (`recap-vault-internal.md`). Versi publiknya ada di `brand/recap/recap-post.md` dan video `brand/video/lumeo-recap.mp4`.

Sumber: `git log` origin/main (222 commit, 207 tanpa merge, dari 26 Nov sampai 11 Des), `brand/video/buildlog-posts.md`, `docs/lumeo-agent.md`, `src/app/docs/page.tsx`, catatan sesi (laporan update 34 sampai 39, log deploy), dan `wrangler deployments status` yang dibaca pada 11 Des sore.

## Ringkasan

Lumeo adalah brand studio untuk tim yang posting setiap hari. Tim mengunci logo, warna, dan font sekali. Sesudah itu setiap post keluar dalam brand mereka dan lolos enam cek sebelum bisa diunduh. Kalau beritanya on-chain, angkanya dibaca dari Robinhood Chain dan visualnya membawa QR ke halaman proof. Lapisan ketiga adalah ship-to-post: apa yang tim kirim (rilis, commit, kontrak) bisa jadi draft post, tapi tetap orang yang memposting.

Dalam 16 hari ada 37 update bernomor yang live (1, 3 sampai 37, dan 39), ditambah enam rilis tanpa nomor: Lumeo Design, hero 3D, Community designs, Design editor versi baru, share card yang bergerak, dan home UI baru.

## Versi yang live sekarang

| | |
|---|---|
| Versi Worker live | `723ead6d` (100%), deploy 11 Des 10:27 UTC |
| Dibangun dari | origin/main `4ef9a50` (merge dari `028c407`, home UI baru) |
| Target rollback | `386c97fb` (dari `af4d3d7`, share card video) |
| Perintah rollback | `npx wrangler rollback 386c97fb-9275-4e43-9f24-101fde5ffbd5` |

Catatan: brief untuk recap ini menyebut live sekitar `386c97fb`. Itu sudah lewat. Sesi rombak-design-editor men-deploy home UI baru di atasnya dengan "ya, deploy" dari owner. Tip origin/main sama dengan yang live, jadi tidak ada kode situs di origin/main yang belum live.

## Fitur per kelompok

### Studio dan brand kit

- Studio tiga langkah di `/studio`: kit (logo, warna, font), satu kalimat, lalu hasil di setiap format X. Kit disimpan di browser.
- AI art director (update 1): satu kalimat kasar jadi tiga arah desain. Angka yang ditulis user tidak pernah diubah. AI assistant meninjau desain dan menolak warna di luar kit.
- Warna dari logo (update 7): kit diusulkan dari warna logo, dihitung di perangkat user, kontras teks dijaga.
- Batch (update 8): satu pengumuman per baris, satu ZIP berisi visual seminggu, semua dicek.
- Video pendek di browser (update 10): MP4 di-encode di browser frame demi frame (Rise, Reveal, Zoom).
- Kit siap pakai (update 4, ditambah 10 Des): sepuluh kit, yaitu Midnight, Paper, Neon, Forest, Signal, Sunset, Ocean, Mono, Candy, Lime.
- Kit library (update 18): satu kit per klien, sampai 40 kit, ganti dengan satu klik. Impor dan ekspor library.
- Teks post dan alt text (update 19): alt text untuk setiap visual yang lolos, plus tiga caption X sekali klik.
- Preview on X (update 20): visual dilihat seperti di X, tema gelap atau terang. Teks yang terpotong atau tertutup label X disebutkan.
- Aplikasi yang bisa di-install (update 25): web app dari Chrome, Edge, Safari di Mac, atau layar utama HP.
- Homepage dan delapan use case (update 26), lalu "What is Lumeo" dan panduan langkah pertama di Studio (update 36).
- Kit dari link (update 39): tempel URL situs atau handle X. Lumeo membaca logo, warna, font, dan gaya bahasa, lalu menunjukkan semuanya sebelum disimpan. Setiap warna menyebut asalnya (persis dari CSS, atau sampel dari logo).
- Home UI baru (11 Des, tanpa nomor): navbar tipis, hero dengan dua tombol, tujuh section (sebelumnya empat belas). Tinggi halaman di HP turun dari 18.637 px ke 9.704 px. Hero 3D dari 8 Des sudah tidak ada di home.

### Enam cek

- Enam cek di setiap layout (update 9): logo, clear space, warna, kontras, safe area, batas teks. Setiap cek yang gagal menyebut alasannya. Auto-fix mengembalikan layout ke brand dengan satu klik.
- Tombol unduh hanya muncul untuk layout yang lolos 6/6.
- Brand audit di `/audit` (update 17): sampai 10 post lama dinilai terhadap kit, diukur dari piksel di browser, tidak ada yang di-upload. "Fix it in /design" membuat ulang post itu dalam kit.
- Render receipt (update 6): setiap unduhan membawa SHA-256 file, layout, dan hasil enam cek. Bisa dicek di browser atau dengan `sha256sum`. Receipt ini hash di browser, bukan tanda tangan dan bukan on-chain.

### Card

- Delapan jenis card (update 31 sampai 33): Announcement, PnL, Milestone, Stats, Recap, Leaderboard, Countdown, Partnership. Format post, square, dan story.
- PnL dan Stats bisa dibaca dari chain dengan QR proof. Angka yang diketik user ditandai "Not checked onchain" di card.
- Style card: panel glass atau solid, grain, ticker tape, badge, logo 3D, background Aurora, Grid, Halftone.
- Share card PnL (update 37): digambar seperti DEX dan CEX membagikan trade. Long atau short, leverage, hijau untung, merah rugi, selalu ada "Not financial advice". Card bergerak (anime.js) dan bisa diunduh sebagai video.

### Proof dan /check

- Agent v0 (update 5): burn atau mint token di Robinhood Chain masuk antrean approval di Studio sebagai draft. Tidak pernah posting sendiri.
- Agent v1 (update 11): AI menulis draft tiga cara. Server membaca angka dari chain lagi dan opsi yang mengubah angka dibuang.
- API v1 (update 3 dan 12): satu kalimat atau satu hash transaksi masuk, visual on-brand keluar (SVG), dengan enam cek yang sama. Tanpa sign-up untuk mencoba.
- Playground `/try` dan proof link `/p/<tx>` (update 13): tempel transaksi apa pun, tanpa akun dan wallet. Halaman proof membaca angka dari chain lagi.
- Proof QR dan `/check` (update 14): visual dari transaksi membawa QR ke halaman proof, dan `/check` membaca QR itu dari screenshot.
- `/check` menangkap screenshot palsu (update 16): angka yang tercetak di gambar dibaca (OCR di browser) lalu dibandingkan dengan chain. Satu digit beda langsung ditandai merah.
- Badge Verified by Lumeo (update 23): badge untuk situs proyek yang membuka halaman proof. Badge sendiri tidak memverifikasi apa pun.
- Chart dari chain (update 22): transfer, volume, atau alamat aktif sebuah token, dihitung di browser. QR card membuka halaman yang membaca blok yang sama lagi.

### Hub dan Community

- Hub `/b/<project>` (update 27): halaman brand resmi proyek (file logo, warna, font, post yang sudah dicek, badge Verified). Hanya pemegang domain yang bisa publish.
- Build Record (update 27b): rilis, commit, dan kontrak yang dikirim proyek, dibaca dari GitHub dan chain, masing-masing dengan link ke sumbernya.
- Community remix (update 28): komunitas membuat post dan meme dengan kit Hub yang terkunci. Tim yang menyetujui, dengan kredit untuk pembuatnya.
- On brand, with proof (update 35): Hub dibuka dengan dua angka, yaitu berapa post yang on brand dan berapa yang membawa proof. Bukan skor. Bisa dibagikan sebagai PNG atau SVG, atau di-embed.
- Dashboard dengan sign-in wallet opsional (update 37): kit, template, unduhan terakhir beserta receipt, dan baris Hub. Sign-in SIWE, cookie httpOnly.
- Community designs (11 Des, nomor belum ditentukan owner): galeri layout di `/community` dengan filter jenis card, format, dan tag. Setiap desain digambar dalam kit pengunjung. Kata-kata dibuang dan logo jadi slot. Share butuh sign-in wallet. Tidak ada hadiah untuk share. Ada 15 desain awal.

Status: belum ada proyek yang publish Hub, jadi video Hub direkam di demo Hub lokal (badge di video menyebutkan itu).

### Bahasa

- Satu visual dalam beberapa bahasa (update 24): terjemahan AI sekali klik, satu frame per bahasa, dicek lagi, angka tetap sama.
- Bahasa diperluas (update 34): 14 bahasa, yaitu en, id, es, pt, fr, de, tr, vi, ja, ko, zh, hi, th, ar. Setiap aksara dapat typeface yang cocok, Arab dari kanan ke kiri, line break untuk CJK dan Thai. Semua bahasa dari Studio sekali jalan, unduh sebagai satu ZIP.

### Template dan Design

- Lumeo Design `/design` (9 Des): editor desain yang setiap frame-nya dicek terhadap kit saat bekerja. Ganti kit, semua frame berubah warna. Satu frame jadi semua format X. Ekspor PNG, SVG, video, dan video 3D.
- Ekspor video 3D (update 15): visual yang lolos jadi klip 16:9 full HD.
- Content calendar (update 21): seminggu post di Design, satu frame per hari, ekspor ZIP per hari.
- Template dan visual tambahan (10 Des): empat layout (Card, Badge, Quote, Big number), lima background (Grid, Dots, Spotlight, Bands, Split), sepuluh template post (Release, Update, Event, Milestone, Recap, Docs, Quote, Hiring, Stat, Heads-up).
- Post sendiri jadi template (update 37): "Make it my template" di `/audit`. Teks jadi slot bernama, ada slot foto.
- Template iklan (update 37): sekarang lima, yaitu Ribbon, Product shot, Two-tone, Big number, Color field. Sudah digambar ulang dua kali atas masukan owner (pertama gaya cetak, lalu gaya situs produk). Efek per layer: putar, bayangan, outline, sapuan warna.
- Design editor versi baru (11 Des): ukur dengan Alt, putar dengan Shift, Ctrl K untuk perintah, drag field angka, undo yang menyebut apa yang dibatalkan, pan dan zoom tetap halus dengan 32 frame.

### Agent dan Telegram

- Agent v0 dan v1 (update 5 dan 11), lihat bagian proof.
- Bot Telegram (update 29): kirim kalimat atau transaksi, dapat visual on-brand dengan caption. `/kit` memakai kit Hub. Kodenya live, tapi bot belum aktif karena `TELEGRAM_BOT_TOKEN` dan `TELEGRAM_WEBHOOK_SECRET` belum di-set. Post 29 menunggu bot menjawab.
- Autopilot, draft saja (update 30): rilis atau kontrak baru di Build Record jadi draft untuk owner Hub. Tidak ada yang terkirim tanpa orang.

### GPU nodes

- Update 2 (background asli di GPU nodes) dihentikan owner pada 8 Des. Video draft tetap ada, jangan diposting.
- GPU nodes dengan receipt (11 Des): job store di Neon, retry, cache job identik, kuota harian, halaman `/compute` dan receipt publik `/compute/r/<id>`, cadangan berlabel kalau jaringan tidak tersedia. Kodenya sudah live sejak deploy 4c801863, tapi berjalan mode mock karena secret GPU belum di-set. Jangan bilang render GPU sudah live.
- Nama provider tidak pernah disebut. Di publik cukup "GPU nodes".

## Timeline

Tanggal adalah tanggal live (deploy atau rekaman di lumeo.technology). Kolom video menyebut file di `brand/video/`.

| # | Update | Live | Video |
|---|---|---|---|
| | Situs, layout engine, Studio tiga langkah, editor canvas | 26 sampai 28 Nov | `lumeo-studio-demo.mp4`, `lumeo-teaser.mp4` |
| | Pindah ke Cloudflare Workers, API v1 pertama, ekspor video | 7 Des | `lumeo-launch-demo.mp4`, `lumeo-rundown.mp4` |
| 1 | AI art director | 8 Des | `lumeo-buildlog-1.mp4` |
| 2 | Background di GPU nodes | dihentikan | `lumeo-buildlog-2-DRAFT.mp4`, jangan diposting |
| 3 | API v1 publik | 8 Des | `lumeo-buildlog-3.mp4` |
| 4 | Kit siap pakai | 8 Des | `lumeo-buildlog-4.mp4` |
| 5 | Agent v0 | 8 Des | `lumeo-buildlog-5.mp4` |
| 6 | Render receipt | 8 Des | `lumeo-buildlog-6.mp4` |
| 7 | Warna dari logo | 8 Des | `lumeo-buildlog-7.mp4` |
| 8 | Batch, seminggu dalam satu ZIP | 8 Des | `lumeo-buildlog-8.mp4` |
| 9 | Enam cek dan Auto-fix | 8 Des | `lumeo-buildlog-9.mp4` |
| 10 | Video pendek di browser | 8 Des | `lumeo-buildlog-10.mp4` |
| 11 | Agent v1, tiga versi | 8 Des | `lumeo-buildlog-11.mp4` |
| 12 | API v1 menerima hash transaksi | 8 Des | `lumeo-buildlog-12.mp4` |
| 13 | Proof link dan playground `/try` | 8 Des | `lumeo-update-13.mp4` |
| | Hero 3D di home (sudah diganti 11 Des) | 8 Des | `lumeo-hero-3d.mp4` |
| 14 | Proof QR dan `/check` | 8 Des | masuk di video 16 |
| 15 | Ekspor video 3D | 8 Des | masuk di video Lumeo Design |
| | Lumeo Design `/design` | 9 Des | `lumeo-design.mp4` |
| 16 | `/check` menangkap screenshot palsu | 9 Des | `lumeo-update-16.mp4` |
| 17, 18, 19 | Brand audit, kit library, teks post | 9 Des | `lumeo-update-kits-audit.mp4` |
| 20, 23 | Preview on X, badge Verified | 9 Des | `lumeo-update-preview-badge.mp4` |
| 21 | Content calendar | 9 Des | `lumeo-update-calendar.mp4` |
| 24 | Satu visual, beberapa bahasa | 9 Des | `lumeo-update-languages.mp4` |
| 22 | Chart dari chain | 9 Des | `lumeo-update-chart.mp4` |
| 25 | Lumeo sebagai app | 9 Des | `lumeo-update-25-app.mp4` |
| 26 | Homepage dan delapan use case | 9 Des | `lumeo-update-26-use-cases.mp4` |
| 27 | Hub | 9 Des | `lumeo-update-27-hub.mp4` |
| 27b | Build Record | 9 Des | `lumeo-update-27b-build-record.mp4` |
| 28 | Community remix | 9 Des | `lumeo-update-28-remix.mp4` |
| 29 | Bot Telegram (kode live, bot belum aktif) | 9 Des | `lumeo-update-29-telegram.mp4`, tahan dulu |
| 30 | Autopilot, draft saja | 9 Des | `lumeo-update-30-autopilot.mp4` |
| | Video demo "Lumeo untuk apa" | 10 Des | `lumeo-demo-v2.mp4` |
| | Empat temuan keamanan diperbaiki | 10 Des | tidak ada |
| 31, 32, 33 | Delapan jenis card, data card, style card | 10 Des | `lumeo-update-cards.mp4` |
| | Template dan visual tambahan, lima kit baru | 10 Des | tidak ada |
| 34 | 14 bahasa | 10 Des (5e5badb6) | `lumeo-update-34-languages.mp4` |
| 35 | On brand, with proof di Hub | 10 Des (5e5badb6) | `lumeo-update-35-on-brand.mp4` |
| | Roadmap publik | diposting 10 Des | `lumeo-roadmap.mp4` |
| 36 | What is Lumeo, panduan langkah pertama | 11 Des (efa51fcb) | `lumeo-update-36-what-is-lumeo.mp4` |
| 37 | Template dari post sendiri, dashboard, template iklan | 11 Des (4c801863) | belum ada video untuk template sendiri dan dashboard |
| | GPU nodes dengan receipt (mode mock) | 11 Des (4c801863) | belum, tunggu secret |
| | Community designs | 11 Des (fef14f50, lalu f760266b) | `lumeo-community.mp4` |
| 39 | Kit dari link | 11 Des (fbe64e19, lalu c2de1439) | `lumeo-update-39-kit-from-your-link.mp4` |
| 37 | Share card PnL yang bergerak, unduh video | 11 Des (c2bb8d4a) | `lumeo-share-cards.mp4` |
| | Design editor versi baru | 11 Des (eeb8ebed, lalu a3d84d2f) | `lumeo-design-editor-rebuilt.mp4` |
| | Video share card di repo | 11 Des (386c97fb) | sama |
| | Home UI baru | 11 Des (723ead6d) | `lumeo-new-home.mp4` |

Nomor 38 tidak dipakai di post mana pun.

## Sudah dibangun, belum aktif

Semua kode situs di origin/main sudah live. Yang berikut ini live tapi belum menyala:

- GPU nodes: mode mock sampai secret di-set.
- Bot Telegram: menunggu `TELEGRAM_BOT_TOKEN` dan `TELEGRAM_WEBHOOK_SECRET`.
- Tombol hide di Community: menunggu var `COMMUNITY_ADMINS` (alamat wallet owner).
- Hub: siap, tapi belum ada proyek yang publish.

Yang masih di luar origin/main:

- Design for the feed (menyebut dirinya update 40): rencana sudah ada, belum dibangun, menunggu "ya" owner.
- Redesign situs bergaya Anime.js: rencana dan mockup ada di worktree `web-redesign-animejs-a62835`, menunggu "ya" owner. Sebagian sudah tertutup oleh home UI baru.
- Sesi "pendekatan UI baru navbar" masih berjalan.

## Menunggu owner

1. Secret GPU nodes: buat builder key, isi Compute Pass, `wrangler secret put` untuk `GPUNODE_API_KEY`, `GPUNODE_BASE_URL`, `GPUNODE_WEBHOOK_SECRET`, `LUMEO_ACCESS_CODE` (sudah ada), daftarkan webhook `https://lumeo.technology/api/compute/webhook`, lalu "ya" untuk deploy. Sesudahnya video dan post GPU nodes.
2. Secret bot Telegram, lalu post 29 dengan @username bot.
3. Alamat wallet untuk `COMMUNITY_ADMINS`.
4. Nomor update untuk Community designs.
5. "Ya" untuk rencana design for the feed (menyebut dirinya update 40, bentrok dengan nomor 40 di rencana 39 sampai 48).
6. "Ya" untuk rencana redesign Anime.js.
7. Video dan post untuk update 37 bagian A dan B (template dari post sendiri, dashboard) belum dibuat.
8. Video home UI baru (`lumeo-new-home.mp4`) dan teks post-nya sudah ada di origin/main (f3fa432), tinggal diposting.

## Roadmap update 40 sampai 48

Rencana 39 sampai 48 ini disetujui owner pada 11 Des ("Ya, mulai 39") di sesi induk. Update 39 sudah live. Nomor 40 sampai 48 adalah usulan dan urutannya bisa bergeser, karena sesudah rencana itu ada pekerjaan lain yang ikut memakai nomor:

- Design for the feed (format portrait 4:5, master 1:1 dan 4:5 untuk template iklan, slot proof, cek keterbacaan di feed) menyebut dirinya update 40 di `update-40-feed-plan.md`. Rencananya belum di-"ya"-kan owner.
- Community designs sudah live tapi belum punya nomor.

Tidak ada tanggal yang dijanjikan. Di konten publik tidak ada nomor dan tidak ada tanggal; pakai kata-kata roadmap 10 Des (Next, Then, Later).

| # | Rencana (usulan, urutan bisa bergeser) |
|---|---|
| 40 | Aturan sendiri sebagai cek ketujuh, plus alt text dalam 14 bahasa |
| 41 | Workspace tim dan approval, plus draft dikirim ke scheduler (tetap orang yang posting) |
| 42 | `/check` mengenali PnL palsu, plus kartu PnL yang menunjukkan masih pegang atau sudah jual |
| 43 | Receipt bertanda tangan plus Content Credentials (C2PA) |
| 44 | Badge Verified yang lebih kuat (domain plus tanda tangan wallet deployer kontrak) |
| 45 | Alert Telegram bergambar dari event on-chain, dengan opsi approve dulu |
| 46 | Lumeo di AI assistant (MCP) |
| 47 | Animasikan post apa pun (6 sampai 10 detik, di GPU nodes) |
| 48 | Format di luar X (LinkedIn, Instagram, Farcaster, banner Discord dan Telegram, thumbnail YouTube), plus gaya background yang dipelajari dari kit |

Di luar daftar ini: background GPU yang lebih cepat (sudah dibangun, menunggu secret) dan design for the feed.

Yang tetap: draft saja, orang yang posting. Tidak ada hadiah untuk posting. Model tidak pernah menggambar logo atau angka.

## Angka

| | |
|---|---|
| Update bernomor yang live | 37 (1, 3 sampai 37, 39) |
| Rilis tanpa nomor | 6 |
| Jenis card | 8 |
| Bahasa | 14 |
| Kit siap pakai | 10 |
| Template post | 10 |
| Template iklan | 5 |
| Desain awal di Community | 15 |
| Cek brand | 6 |
| Tes otomatis | 362 di 53 file |
| Commit di origin/main | 222 (sejak 26 Nov) |
| Video 16:9 di `brand/video/` | 56 (tanpa draft) |
