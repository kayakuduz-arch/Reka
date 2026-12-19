import { BookOpen, Heart, Sparkles, Trophy, Users, X } from 'lucide-react';
import { HANGMAN_TOPICS, HANGMAN_TOTAL_WORD_COUNT } from './topics';

interface HangmanRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function HangmanRulesModal({ open, onClose }: HangmanRulesModalProps) {
  if (!open) return null;

  return (
    <div className="reka-bil-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="reka-hm-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="reka-hm-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={19} color="#f5cf74" />
            <h3>Adam Asmaca 3D Kuralları</h3>
          </div>
          <button type="button" className="reka-hm-wood-icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={17} />
          </button>
        </div>

        <div className="reka-hm-rules-list">
          <div className="reka-hm-rule-item">
            <Users size={17} color="#f5cf74" />
            <div>
              <strong>Bağımsız Yarış (İlk Bitiren Kazanır)</strong>
              <p>
                2–6 kişilik online odalarda veya Bot yarışında herkes aynı gizli kelimeyi kendi
                tahtasında bağımsız çözer. Senin açtığın harf <strong>yalnızca sende açılır</strong>;
                rakipler hangi harfi bulduğunu göremez!
              </p>
            </div>
          </div>

          <div className="reka-hm-rule-item">
            <Heart size={17} color="#fb7185" />
            <div>
              <strong>Her Oyuncunun 5 Kalp Hakkı Var</strong>
              <p>
                Her yanlış harf tahmininde 1 kalp gider ve 3D ahşap kuklanın bir parçası darağacına
                eklenir (1: Baş, 2: Gövde, 3: Kollar, 4: Sol Bacak, 5: Sağ Bacak). 5 kalbi biten
                oyuncu o turda elenir.
              </p>
            </div>
          </div>

          <div className="reka-hm-rule-item">
            <Sparkles size={17} color="#fde047" />
            <div>
              <strong>20 Konu · {HANGMAN_TOTAL_WORD_COUNT.toLocaleString('tr-TR')} Seçkin Kelime</strong>
              <p>
                {HANGMAN_TOPICS.length} farklı temada toplam{' '}
                <strong>{HANGMAN_TOTAL_WORD_COUNT.toLocaleString('tr-TR')}</strong> özenle seçilmiş,
                gerçek ve tahmin edilebilir kelime bulunur. Her turda rastgele yeni bir kelime gelir;
                3D sahneyi parmağınla çevirip inceleyebilirsin.
              </p>
            </div>
          </div>

          <div className="reka-hm-rule-item">
            <Trophy size={17} color="#4ade80" />
            <div>
              <strong>Puanlama ve İpucu</strong>
              <p>
                Kelimeyi ilk çözen oyuncu 100 taban puan + kalan her kalp için +25 puan + hız
                bonusu kazanır. Tur başına en fazla 2 kez İpucu kullanarak yalnızca kendi tahtanda 1
                harf açabilirsin.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
