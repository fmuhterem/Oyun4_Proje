# Arka plan teması görselleri

Her tema için `assets/backgrounds/<tema_id>/` altında 2-3 statik WebP katman koy:

| Dosya | İçerik |
|-------|--------|
| `sky.webp`  | Gökyüzü / üst plan (derinlik 0) |
| `mid.webp`  | Orta plan — tepe binalar, dağlar (derinlik 1) |
| `fg.webp`   | Ön plan — çiçek/kenar öğeleri tahtaya hafif binsin (derinlik 2) |

Kurallar:
- WebP, kalite ~80, maks 1080×2340, her dosya < 350 KB
- `object-fit: cover` ile doldurulur; tahta merkezde kalsın (güvenli bölge orta %60)
- Statik olmalı — animasyon yok
- Dosya eksik/bozuksa tema otomatik placeholder gradient'e düşer
- Tema id'leri `assets/themes.json` içindeki `id` alanlarıyla birebir aynı olmalı
