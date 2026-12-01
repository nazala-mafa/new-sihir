# Game Sihir

Game first-person berbasis browser (Three.js) dengan tangan ber-rig yang bisa merapal sihir ala ability Valorant: tekan tombol untuk menyiapkan, tangan berganti gestur dan efek mulai mengisi, lalu klik untuk melepaskan.

## Menjalankan

Butuh **Node.js 20+** dan **koneksi internet** (model tangan dimuat dari CDN jsDelivr).

```bash
make install   # npm install
make dev       # server pengembangan + hot-reload (buka URL yang ditampilkan)
```

Perintah lain (`make help` untuk daftar lengkap):

| Perintah | Fungsi |
|---|---|
| `make build` | Typecheck lalu build versi rilis ke `dist/` |
| `make preview` | Build lalu sajikan isi `dist/` |
| `make typecheck` | Periksa tipe TypeScript saja |
| `make clean` | Hapus `dist/` |

Tanpa `make`: `npm install`, `npm run dev`, `npm run build`, `npm run preview`, `npm run typecheck`.

> Game ini tidak bisa dibuka langsung dengan klik ganda `index.html` (`file://`), karena browser memblokir import modul lokal. Selalu jalankan lewat `make dev` atau `make preview`.

## Kontrol

| Tombol | Aksi |
|---|---|
| W A S D | Bergerak |
| Mouse | Melihat |
| Shift | Lari |
| Spasi | Lompat |
| C / Q / E / X | Siapkan sihir (tekan lagi untuk batal) |
| Klik kiri | Lepaskan sihir |
| Klik kanan | Batal |
| Esc | Jeda |

## Sihir

| Tombol | Sihir | Efek | Cooldown |
|---|---|---|---|
| C | Perisai | Dinding energi heksagon selama 10 detik; menahan proyektil dan menghalangi goblin | 12 dtk |
| Q | Bola Api | Proyektil yang meledak dan melukai area sekitar | 2,5 dtk |
| E | Petir | Sambaran instan ke titik bidik, menyambar berantai ke 2 goblin terdekat | 4 dtk |
| X | Nova | Bola energi besar dengan ledakan dan gelombang kejut (ultimate) | 25 dtk |

## Mode permainan

- **Latihan**: uji sihir pada kristal target yang pecah lalu muncul lagi.
- **Serbuan Goblin**: goblin kecil berpentungan hijau keluar dari gua bergelombang. Ada tiga jenis: biasa, pelari (mulai gelombang 2), dan raksasa (mulai gelombang 3). Selesai satu gelombang, HP bertambah 25. Bertahanlah selama mungkin.

## Struktur kode

```
index.html              markup HTML (overlay, HUD)
src/
  main.ts               bootstrap: membangun semua sistem, loop utama, ganti mode
  config.ts             angka penyetelan global (ukuran arena, kecepatan, dll.)
  core/                 kontrak antarmuka (types.ts), event bus, renderer, input, audio, util matematika
  fx/                   partikel, pita petir, tekstur prosedural, kolam lampu, ledakan, bekas hangus
  world/                arena, perisai, kristal, gua
  combat/               bidikan (raycast), damage area, tabrakan proyektil
  player/               gerak pemain + viewmodel/ (rig tangan, pose, material, lengan)
  spells/               definisi sihir, state machine siapkan→lepas, efek tangan, proyektil, petir
  enemies/goblin/       tipe, model, animator pose, AI, sistem goblin
  modes/                mode Latihan & Serbuan Goblin
  ui/                   HUD, menu, banner, CSS
```

Arsitekturnya: setiap fitur adalah sistem dengan factory `createX(ctx)` yang mengimplementasikan antarmuka di `src/core/types.ts`. Semua sistem berbagi satu `GameContext`, bukan variabel global. Urusan lintas modul (pemain terluka, goblin mati, gelombang dimulai) memakai event bus bertipe di `src/core/events.ts`.

Beberapa cara memperluas game:

- **Sihir baru**: tambahkan definisi di `src/spells/defs.ts`, pose tangannya di `src/player/viewmodel/poses.ts`, lalu efek lepasnya di `src/spells/`.
- **Jenis goblin baru**: tambahkan entri di `src/enemies/goblin/types.ts`.
- **Mode baru**: buat modul di `src/modes/` yang mengimplementasikan `GameMode`, lalu daftarkan di `main.ts`.

## Debug

Di konsol browser tersedia `window.game`, misalnya:

```js
game.startMode('raid')
game.spawnGoblin('brute', { x: 0, y: 0, z: 4 })
game.equip('KeyQ'); game.cast()
game.debugRun = true   // simulasi tetap jalan walau pointer tidak terkunci
```

## Aset & lisensi pihak ketiga

- [three.js](https://threejs.org/) (MIT), dikunci di versi 0.160.0.
- Model tangan dari [WebXR Input Profiles](https://github.com/immersive-web/webxr-input-profiles) `generic-hand` (MIT).
- Semua efek suara disintesis dengan WebAudio; tidak ada file audio.
