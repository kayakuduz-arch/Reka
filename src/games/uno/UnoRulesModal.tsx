import { BookOpen, X } from 'lucide-react';

interface UnoRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function UnoRulesModal({ open, onClose }: UnoRulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="reka-bil-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reka-uno-rules-title"
      onClick={onClose}
    >
      <div className="reka-bil-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="reka-bil-modal-head">
          <h3 id="reka-uno-rules-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={17} />
            <span>UNO Nasıl Oynanır?</span>
          </h3>
          <button
            type="button"
            className="reka-bil-icon-btn"
            onClick={onClose}
            aria-label="Kuralları kapat"
          >
            <X size={17} />
          </button>
        </div>

        <div className="reka-bg-rules-list">
          <div className="reka-bg-rule-item">
            <strong>1. Klasik 108 Kartlık Deste &amp; Dağıtım</strong>
            <p>
              2–6 oyuncuyla oynanır. Her oyuncuya <strong>7 kart</strong> dağıtılır. Kırmızı (◆K),
              Sarı (▲S), Yeşil (●Y) ve Mavi (■M) renklerinde birer 0, ikişer 1–9 ve ikişer Pas, Yön
              Değiştir, +2 Çek kartı ile 4 Renk Değiştir ve 4 Dört Kart Çek jokeri bulunur.
            </p>
          </div>

          <div className="reka-bg-rule-item">
            <strong>2. Kart Oynama &amp; Tek Kart Çekme</strong>
            <p>
              Sıran geldiğinde ortadaki kartla aynı <strong>renk, sayı veya sembole</strong> sahip
              bir kart ya da Joker oynayabilirsin. Oynayacağın kart yoksa desteden yalnızca{' '}
              <strong>1 kart</strong> çekersin. Çektiğin kart oynanabiliyorsa hemen oynayabilir veya
              Pas Geçebilirsin; oynanamıyorsa sıra geçer.
            </p>
          </div>

          <div className="reka-bg-rule-item">
            <strong>3. Aksiyon Kartları</strong>
            <p>
              • <strong>Pas (⊘):</strong> Sıradaki oyuncunun turunu atlar.
              <br />• <strong>Yön Değiştir (⇄):</strong> Oyun yönünü tersine çevirir. 2 kişilik
              oyunda Pas gibi işler ve sıra yeniden sana gelir.
              <br />• <strong>2 Kart Çek (+2):</strong> Sonraki oyuncu 2 kart çeker ve turunu
              kaybeder. (Klasik kurallarda +2/+4 üst üste eklenmez.)
            </p>
          </div>

          <div className="reka-bg-rule-item">
            <strong>4. Joker &amp; Dört Kart Çek (+4) İtiraz Kuralı</strong>
            <p>
              • <strong>Renk Değiştir:</strong> İstediğin zaman oynayıp yeni rengi seçebilirsin.
              <br />• <strong>Dört Kart Çek (+4):</strong> Yalnızca elinde aktif renkle eşleşen başka
              kart yoksa yasaldır. Sonraki oyuncu <strong>İtiraz Et</strong> diyebilir: sunucu
              doğrular — hamle yasadışıysa +4’ü oynayan <strong>4 kart</strong> çeker; yasalsa itiraz
              eden <strong>6 kart</strong> çeker!
            </p>
          </div>

          <div className="reka-bg-rule-item">
            <strong>5. “UNO!” Bildirimi &amp; Yakalama</strong>
            <p>
              Elinde tek kart kalmadan hemen önce <strong>UNO!</strong> demelisin. Unutursan sıradaki
              oyuncu hamle yapmadan önce yakalandığında <strong>+2 kart cezası</strong> alırsın.
            </p>
          </div>

          <div className="reka-bg-rule-item">
            <strong>6. Tur Bitişi, Deste Yenileme &amp; Puanlama</strong>
            <p>
              Elindeki son kartı oynayan turu kazanır (son kart +2 veya +4 ise önce ceza/itiraz
              çözülür). Rakiplerin elinde kalan kartlar kazanana puan olarak yazılır: Sayılar yüz
              değerinde, Aksiyon kartları <strong>20</strong>, Jokerler <strong>50</strong> puan.
              Oda ayarına göre <strong>Tek Tur</strong> veya ilk <strong>500 puana</strong> ulaşan
              oyunu kazanır. Çekme destesi biterse üstteki kart korunup kalanlar karıştırılır.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="reka-bg-primary-cta"
          style={{ width: '100%' }}
          onClick={onClose}
        >
          Anladım
        </button>
      </div>
    </div>
  );
}
