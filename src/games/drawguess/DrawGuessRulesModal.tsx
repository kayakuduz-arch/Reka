import { Palette, Sparkles, Trophy, X } from 'lucide-react';
import { DRAWGUESS_CATEGORIES, getTotalDrawGuessWordCount } from './wordbank';

interface DrawGuessRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function DrawGuessRulesModal({ open, onClose }: DrawGuessRulesModalProps) {
  if (!open) return null;

  return (
    <div className="reka-bil-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="reka-bil-modal-card"
        style={{ maxWidth: 460, maxHeight: '86dvh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="reka-bil-modal-head">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Palette size={18} color="#2563eb" />
            <span>Reka Çiz ve Tahmin Kuralları</span>
          </h3>
          <button type="button" className="reka-bil-icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={17} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 11, fontSize: '0.86rem', lineHeight: 1.5 }}>
          <div style={{ padding: '10px 12px', borderRadius: 12, background: 'rgba(37,99,235,0.1)', border: '1px solid rgba(37,99,235,0.28)' }}>
            <strong style={{ display: 'block', marginBottom: 3 }}>🎨 2–10 Oyuncu & {DRAWGUESS_CATEGORIES.length} Konu</strong>
            <span>
              {getTotalDrawGuessWordCount().toLocaleString('tr-TR')}+ özenle seçilmiş Türkçe kelime arasından
              seçtiğin kategorilerde her oyuncu sırayla çizim yapar.
            </span>
          </div>

          <div style={{ padding: '10px 12px', borderRadius: 12, background: 'rgba(250,204,21,0.15)', border: '1px solid rgba(202,138,4,0.3)' }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
              <Sparkles size={15} />
              <span>Kelime Seçimi & Anlık Çizim</span>
            </strong>
            <span>
              Sırası gelen oyuncuya <strong>2 farklı kelime</strong> sunulur. Seçilen kelimeyi yalnızca çizen
              görür; diğer oyuncular çizimi canlı izleyerek sohbetten tahmin gönderir.
            </span>
          </div>

          <div style={{ padding: '10px 12px', borderRadius: 12, background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.28)' }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
              <Trophy size={15} />
              <span>Hızlı Tahmin Puanı</span>
            </strong>
            <span>
              • İlk doğru tahmin: <strong>100 puana kadar</strong> (kalan süreye göre)<br />
              • İkinci doğru tahmin: <strong>90 puana kadar</strong>, üçüncü: <strong>80 puana kadar</strong><br />
              • Çizen oyuncu her doğru tahmin için <strong>+20 ek puan</strong> kazanır.<br />
              • Hedef puana ulaşan veya belirlenen turların sonunda lider olan oyuncu kazanır!
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
