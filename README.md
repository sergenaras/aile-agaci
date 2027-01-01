# Aile Ağacı ve Organizasyon Şeması

Yerelde çalışan basit bir aile ağacı ve şirket organizasyon şeması uygulaması. Üst çubuktan `Aile` veya `Organizasyon` modları arasında geçiş yapılabilir; her iki modun verisi ayrı JSON dosyalarında tutulur (`data/tree.json` ve `data/org.json`).

![Aile ağacı görünümü](docs/aile-agaci.png)

![Organizasyon şeması görünümü](docs/organizasyon.png)

## İndir ve tek tıkla çalıştır

GitHub **Releases** sayfasından veya **Actions** artifact bölümünden iki paketten birini indirebilirsiniz:

1. **`aile-agaci.html` (kurulumsuz tek dosya):** Çift tıklayınca doğrudan tarayıcıda açılır, Node.js gerekmez. Veriler tarayıcıda saklanır; istediğiniz zaman `JSON`, `GEDCOM` veya `SVG` olarak dışa aktarabilirsiniz.
2. **`aile-agaci-portable.zip` (yerel dosya kayıtlı paket):** Klasöre çıkartın ve işletim sisteminize göre başlatın (`Node.js 18+` gerekir):
   - macOS: `start.command` dosyasına çift tıklayın.
   - Windows: `start.bat` dosyasına çift tıklayın.
   - Linux: `./start.sh` çalıştırın.

## Kaynak koddan çalıştırma

Gereksinim: Node.js (v18 veya üzeri).

### macOS

Klasördeki `start.command` dosyasına çift tıklayabilirsiniz. İlk çalıştırmada bağımlılıkları kurar, arayüzü derler ve tarayıcıda açar.

Terminalden çalıştırmak için:

```bash
npm install
npm run build
npm start
```

### Windows ve Linux

```bash
npm install
npm run build
npm start
```

Komut çalıştığında `http://127.0.0.1:3456` adresi açılır.

## Nasıl çalışır?

- Her kişi kartında kare profil fotoğrafı (yüklenmezse varsayılan silüet), ad soyad (varsa parantez içinde kızlık soyadı), doğum/vefat tarihi, yaş ve anne-baba bilgisi görünür.
- Girilen isimler Türkçe kurallarına göre otomatik büyük harfle başlar (`ahmet can` yazıldığında `Ahmet Can` olur).
- Aynı anne ve baba adına sahip kişiler `kardeş` çizgisiyle (yeşil), eşler `eş` çizgisiyle (bordo), anne-babadan çocuklara inen bağlar `ebeveyn` çizgisiyle (mavi) birleşir.
- Evli bir kadının kartından anne veya baba kartı oluştururken program varsa kızlık soyadını, yoksa erkek kardeşinin soyadını önerir.
- Üst çubuktaki `Akrabalık` aracı iki kişi arasındaki bağı (hala, dayı, amca, teyze, kuzen, yenge, görümce vb.) bulur ve yolu vurgular.
- Karttaki `Atalar` / `Alt soy` / `Yakın soy` düğmeleriyle ya da bir kişiyi seçip üstteki `Odakla` (`Odak boz`) tuşuyla yalnızca o kişiyi, kardeşlerini ve yukarı doğru atalarını görebilirsiniz.
- `Toplu seç` (veya `Shift` ile tıklama / alan çizme) ile birden fazla kartı seçip birlikte sürükleyebilir, aynı satır/sütuna hizalayabilir veya aralarındaki piksel mesafesini ayarlayabilirsiniz.
- `Kontrol` düğmesi tarih ve tekrar tutarsızlıklarını listeler; `Dosya ▾` menüsünden JSON, SVG, GEDCOM (`.ged`) dışa/içe aktarımı ve yatay yazdırma yapılabilir.
- **Organizasyon modu:** Doğrudan yönetici (`yonetici`) üzerinden dikey veya yatay şirket şeması kurar; departman renkleri, toplam ekip sayısı, `Açık pozisyon` kartları ve kesikli `matris` yönetici bağlarını destekler.
- Veriler ayrı bir veritabanında değil, proje içindeki `data/tree.json` (aile) ve `data/org.json` (organizasyon) dosyalarında tutulur.
