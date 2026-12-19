import React from 'react';
import { EMOJI_CATEGORY_COUNT, EMOJI_TOTAL_WORD_COUNT } from './wordbank/manifest';

interface EmojiGuessRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export const EmojiGuessRulesModal: React.FC<EmojiGuessRulesModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="eg-modal-backdrop" onClick={onClose}>
      <div className="eg-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="eg-modal-header">
          <div>
            <span className="eg-badge-pill">😎 EMOJİ ANLAT VE TAHMİN ET</span>
            <h3>Nasıl Oynanır?</h3>
          </div>
          <button type="button" className="eg-icon-close" onClick={onClose} aria-label="Kapat">
            ✕
          </button>
        </div>

        <div className="eg-modal-body">
          <div className="eg-rule-box">
            <h4>🎭 Gerçek Oyuncularla Sıra Tabanlı Oyun</h4>
            <p>
              2–10 gerçek oyuncu aynı odada Gartic.io mantığında sırayla anlatıcı olur! Sistem hazır
              emoji sorusu sormaz — sırası gelen oyuncu gizli kelimeyi kendi seçtiği emojilerle
              anlatır.
            </p>
          </div>

          <div className="eg-rule-box">
            <h4>😎 Anlatıcı Kuralları</h4>
            <ul>
              <li>Gizli kelime yalnızca sıradaki anlatıcıya görünür.</li>
              <li>Anlatıcı 12 kategorili emoji panelinden istediği kadar emoji seçer, sırasını düzenler ve gönderir.</li>
              <li>Anlatıcı yazı, harf veya sesle ipucu veremez ve kendi sorusuna cevap yazamaz.</li>
            </ul>
          </div>

          <div className="eg-rule-box">
            <h4>🏆 Hıza Göre Puanlama</h4>
            <ul>
              <li><strong>1. Doğru Tahmin:</strong> +100 puan</li>
              <li><strong>2. Doğru Tahmin:</strong> +80 puan</li>
              <li><strong>3. Doğru Tahmin:</strong> +60 puan</li>
              <li><strong>Diğer Doğru Tahminler:</strong> +40 puan</li>
              <li><strong>Anlatıcı:</strong> Doğru bilen her oyuncu başına +35 puan (kimse bilemezse 0 puan)</li>
            </ul>
          </div>

          <div className="eg-rule-box">
            <h4>📚 Devasa Kelime Havuzu</h4>
            <p>
              Tam <strong>{EMOJI_CATEGORY_COUNT} kategori</strong> ve global tekrarsız{' '}
              <strong>{EMOJI_TOTAL_WORD_COUNT.toLocaleString('tr-TR')}</strong> kelime (%50 kolay,
              %35 orta, %15 zor)!
            </p>
          </div>
        </div>

        <div className="eg-modal-footer">
          <button type="button" className="eg-btn eg-btn-yellow" onClick={onClose}>
            Anladım, Hadi Başlayalım!
          </button>
        </div>
      </div>
    </div>
  );
};
