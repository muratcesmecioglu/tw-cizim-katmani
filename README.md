# Çizim Katmanı

TradingView grafiğinin üzerine kendi çizim araçlarını ekleyen Chrome eklentisi. Çizimler TradingView'in çizim sistemine değil, grafiğin üstündeki ayrı bir katmana yapılır ve sembole göre yalnızca tarayıcıda saklanır. Çizim sayısında sınır yoktur.

> Bağımsız bir projedir, TradingView ile bağlantısı yoktur.

## Kurulum

Chrome 111 veya üstü gerekir.

1. Bu klasörü kalıcı bir yere koyun. Klasör silinirse eklenti çalışmaz.
2. `chrome://extensions` sayfasında **Geliştirici modu**'nu açın.
3. **Paketlenmemiş öğe yükle** ile bu klasörü seçin.
4. TradingView grafik sayfasını (`tradingview.com/chart/...`) yenileyin.

### Güncelleme

1. Zip'teki `cizim-katmani` klasörünün **içindeki dosyaları** mevcut eklenti klasörüne kopyalayıp üzerine yazın. Zip'i eski klasörün içine çıkarmayın: dosyalar `cizim-katmani\cizim-katmani` altında kalır ve eski sürüm çalışmaya devam eder.
2. `chrome://extensions` sayfasında eklentinin yenile (↻) simgesine basın.
3. TradingView sekmesini yenileyin.
4. Fareyi panelin **Çizim** başlığında bekletip sürüm numarasını kontrol edin.

Chrome'un hangi klasörü okuduğu, eklentinin **Ayrıntılar** sayfasındaki **Kaynak** satırında yazar.

**Eklentiyi kaldırmayın veya başka klasörden yeniden yüklemeyin.** Kaldırınca çizimler silinir; başka klasörden yüklenen kopyayı ise Chrome ayrı bir eklenti sayar ve çizimler orada görünmez. Klasörü taşımanız gerekiyorsa önce yedek alın, sonra yeni kopyaya geri yükleyin.

## Kullanım

Grafiğin üzerindeki **Çizim** panelinden araç seçin. Noktaları tek tek tıklayarak ya da sürükleyerek çizebilirsiniz. Panel başlığından tutulup taşınabilir.

### Araçlar

| Araç | Kısayol |
|---|---|
| Trend çizgisi | Alt+T |
| Yatay çizgi | Alt+H |
| Yatay ışın | Alt+J |
| Dikey çizgi | Alt+V |
| Fibonacci düzeltme | Alt+F |
| Işın, uzatılmış çizgi, ok | – |
| Paralel kanal, dikdörtgen | – |
| Fiyat/zaman ölçümü | – |
| Serbest çizim, metin | – |

Bu kısayollar grafik sayfasında TradingView'in aynı kısayollarının yerine geçer.

### Tuşlar

| Tuş | İşlev |
|---|---|
| Shift (çizerken) | Açıyı 45°'nin katlarına sabitler (çizgi ve kanal) |
| Ctrl (çizerken) | Mıknatısı geçici olarak tersine çevirir |
| Esc veya sağ tık | Çizimi iptal eder |
| Delete / Backspace | Seçili çizimi siler |
| Ctrl+Z / Ctrl+Y | Geri alır / yineler (son tıklama eklentideyse) |
| Çift tık | Seçili çizimin metnini düzenler |
| Shift+Enter | Metinde alt satıra geçer |

### Düzenleme

Bir çizime tıklayınca üstte özellik çubuğu açılır: renk, kalınlık, stil, metin, sağa uzatma, kilit, çoğaltma ve silme. Fare çizimin üzerine gelince veya çizim seçilince yuvarlak tutamaçlar görünür. Tutamaçlar boyutlandırır; çizimin kendisi ya da üzerindeki yazı sürüklenince çizim taşınır.

Panelin altında mıknatıs, aynı araçla çizmeye devam etme, geri al/yinele, tümünü gizleme ve çizim listesi bulunur.

## Veriler ve yedekleme

- Çizimler `chrome.storage.local` içinde, bu tarayıcı profilinde durur. Eklenti hiçbir sunucuya veri göndermez.
- Site verilerini temizlemek çizimleri silmez, eklentiyi kaldırmak siler.
- Aynı sembolün açık olduğu sekmeler birbiriyle eşitlenir.
- `BIST_DLY:THYAO` ve `BIST:THYAO` gibi gecikmeli/canlı semboller aynı kaydı kullanır.

Yedek almak veya geri yüklemek için araç çubuğundaki eklenti simgesine tıklayın. Geri yükleme mevcut çizimleri korur; aynı çizim yedekte de varsa yedekteki hâli geçerli olur.

## Bilinen sınırlar

- Yalnızca ana fiyat grafiğine çizilir, RSI gibi alt panellere çizilmez.
- Çizimlere alarm kurulamaz.
- TradingView'in kendi ekran görüntüsünde çizimler görünmeyebilir.
- Son mumun sağına konan noktalar, tatil ve seans araları yüzünden birkaç bar kayabilir.
- Ölçek, TradingView'in belgelenmemiş iç API'sinden okunur. Site güncellenirse eklenti bozulabilir.

## Sorun giderme

| Belirti | Çözüm |
|---|---|
| Güncelleme sonrası eski hata sürüyor | Sürüm numarasını kontrol edin; eskiyse [Güncelleme](#güncelleme) adımlarını izleyin |
| Çizimler kayboldu | Eklenti başka klasörden yüklenmiş olabilir; `chrome://extensions` sayfasında iki kopya olup olmadığına bakın |
| Panel görünmüyor | Eklentinin etkin olduğunu kontrol edip sayfayı yenileyin |
| "Çizim kaydedilemedi" | Eklenti yeni güncellenmiştir, sayfayı yenileyin |
| "Grafik bulunamadı" veya "Grafik ölçeği okunamıyor" | TradingView değişmiş olabilir; konsolda `[Çizim Katmanı]` hatasına bakın |

## Dosyalar

| Dosya | Görevi |
|---|---|
| `manifest.json` | Eklenti tanımı (Manifest V3) |
| `main.js` | Çizim araçları, arayüz ve grafik ölçeğini okuyan bölüm |
| `bridge.js` | Sayfa ile `chrome.storage.local` arasındaki köprü |
| `options.html`, `options.js` | Kayıt listesi ve yedekleme sayfası |
| `background.js` | Eklenti simgesine tıklanınca kayıt sayfasını açar |

TradingView'e bağımlı kod `main.js` içinde **"Grafik bağdaştırıcısı"** başlığı altındadır. Derleme adımı ve dış bağımlılık yoktur.

## Sürümler

- **1.0.2:** Çizginin yazısı da çizginin parçası sayılıyor: yazıya gelince veya tıklayınca tutamaçlar kaybolmuyor. Çizimi önceden seçmeden ucundan tutup boyutlandırmak mümkün. Yatay çizginin yazısı panelin altında kalmasın diye sağa alındı. Sürüm numarası panel başlığının ipucunda görünüyor.
- **1.0.1:** Metin eklenen çizgilerde tutamaçların yanlış yerde görünmesi düzeltildi.
- **1.0.0:** İlk sürüm.
