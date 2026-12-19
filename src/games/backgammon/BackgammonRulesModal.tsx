import { BookOpen, X } from 'lucide-react';

interface BackgammonRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function BackgammonRulesModal({ open, onClose }: BackgammonRulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="reka-bil-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reka-bg-rules-title"
      onClick={onClose}
    >
      <div className="reka-bil-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="reka-bil-modal-head">
          <h3 id="reka-bg-rules-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={17} />
            <span>Standart Tavla Kuralları</span>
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
            <strong>1. Başlangıç Dizilimi &amp; Yönler</strong>
            <p>
              Her oyuncu 15 taşla başlar. <strong>Açık taşlar (○)</strong> 24. haneden 1. haneye doğru
              (24’te 2, 13’te 5, 8’de 3, 6’da 5) ilerler; iç sahası 1–6 arasıdır.{' '}
              <strong>Koyu taşlar (●)</strong> zıt yönde 1. haneden 24. haneye doğru (1’de 2, 12’de 5,
              17’de 3, 19’da 5) ilerler; iç sahası 19–24 arasıdır.
            </p>
          </div>

          <div className="reka-bg-rule-item">
            <strong>2. Zar Kullanımı &amp; Büyük Zar Kuralı</strong>
            <p>
              Zarlar sunucu tarafından adil biçimde üretilir ve değiştirilemez. Her zar ayrı bir
              hamledir; oyuncu mümkün olan tüm zarları oynamak zorundadır. İki farklı zardan yalnızca
              biri oynanabiliyorsa <strong>büyük zar</strong> oynanır. Hiç geçerli hamle yoksa sıra
              otomatik olarak rakibe geçer.
            </p>
          </div>

          <div className="reka-bg-rule-item">
            <strong>3. Çift Zar</strong>
            <p>
              İki zar aynı gelirse (ör. 4–4) bu sayı toplam <strong>4 kez</strong> oynanır. Dört
              hamlenin tamamı mümkünse kullanılmalıdır; kalan hamleler kapalıysa sıra geçer.
            </p>
          </div>

          <div className="reka-bg-rule-item">
            <strong>4. Kırma (Tek Taş) &amp; Kapalı Hane</strong>
            <p>
              Bir hanede rakibin 2 veya daha fazla taşı varsa o hane kapalıdır ve inilemez. Rakibin
              yalnızca <strong>1 taşı</strong> bulunan haneye inilirse o taş kırılır ve orta bara
              gönderilir.
            </p>
          </div>

          <div className="reka-bg-rule-item">
            <strong>5. Bar Girişi Önceliği</strong>
            <p>
              Barında kırık taşı olan oyuncu, başka hiçbir taşını oynatmadan önce bardaki taşını
              rakibin iç sahasındaki zarına uygun açık bir haneden oyuna sokmalıdır (Açık taş: 19–24,
              Koyu taş: 1–6). Uygun boş/tekli hane yoksa sıra rakibe geçer.
            </p>
          </div>

          <div className="reka-bg-rule-item">
            <strong>6. Taş Toplama (Bear-Off)</strong>
            <p>
              Tüm 15 taş kendi iç sahana ulaşmadan ve barın tamamen boşalmadan toplama yapılamaz.
              Toplama sırasında zarın denk geldiği haneden taş çıkar. Daha yüksek bir zar, ancak daha
              yüksek hanelerde hiç taşın kalmadıysa en uzaktaki taşı toplamak için kullanılabilir.
              Toplama aşamasında taşın kırılırsa, o taş oyuna dönüp iç sahana girene kadar toplama
              durur.
            </p>
          </div>

          <div className="reka-bg-rule-item">
            <strong>7. Galibiyet, Mars &amp; Katmerli Mars</strong>
            <p>
              15 taşını ilk toplayan kazanır:
              <br />• <strong>Normal Galibiyet (1 Puan):</strong> Rakip en az 1 taş toplamıştır.
              <br />• <strong>Mars (2 Puan):</strong> Rakip henüz hiç taş toplayamamıştır.
              <br />• <strong>Katmerli Mars (3 Puan):</strong> Rakip hiç taş toplayamamış ve en az
              bir taşı barda veya kazananın iç sahasında kalmıştır.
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
