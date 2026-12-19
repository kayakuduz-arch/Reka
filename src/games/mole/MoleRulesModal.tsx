import React from 'react';
import { MOLE_CATEGORY_COUNT, MOLE_TOTAL_WORD_COUNT } from './wordbank/manifest';

interface MoleRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export const MoleRulesModal: React.FC<MoleRulesModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="mole-modal-backdrop" onClick={onClose}>
      <div className="mole-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="mole-modal-header">
          <div>
            <span className="mole-badge-pill">🕵️ KÖSTEBEK KİM?</span>
            <h3>Nasıl Oynanır?</h3>
          </div>
          <button type="button" className="mole-icon-close" onClick={onClose} aria-label="Kapat">
            ✕
          </button>
        </div>

        <div className="mole-modal-body">
          <div className="mole-rule-box">
            <h4>🎭 İki Farklı Oyun Modu</h4>
            <p>
              <strong>Klasik Köstebek:</strong> Normal oyuncuların tamamı aynı gizli kelimeyi görür; Köstebek ise kelimeyi görmez ve yalnızca <em>KÖSTEBEK</em> yazar. İpuçlarından kelimeyi çözmeye çalışır!
            </p>
            <p>
              <strong>Yakın Kelimeli Köstebek:</strong> Normal oyuncular ana kelimeyi (örn. <em>Çay</em>), Köstebek ise aynı kategoriden yakın bir kelimeyi (örn. <em>Kahve</em>) görür. Kimin farklı kelimeye sahip olduğunu ipuçlarından yakalayın!
            </p>
          </div>

          <div className="mole-rule-box">
            <h4>🧭 5 Aşamalı Oyun Akışı</h4>
            <ol>
              <li><strong>Gizli Rol Dağıtımı:</strong> Herkes yalnızca kendi ekranında rolünü ve kelimesini görür.</li>
              <li><strong>Sırayla İpucu Verme:</strong> Her oyuncu gizli kelimeyi doğrudan söylemeden bir ipucu verir.</li>
              <li><strong>Tartışma:</strong> Yazılı sohbet, emoji tepkileri ve canlı sesli sohbetle şüphelileri tartışın.</li>
              <li><strong>Gizli Oylama:</strong> Herkes 1 kez gizli oy verir (değiştirilemez). Eşitlikte sadece eşit oy alanlar arasında 2. oylama yapılır; yine eşitse kimse elenmez.</li>
              <li><strong>Köstebeğin Son Şansı:</strong> Köstebek oylamayla elenirse gizli kelimeyi bilmek için <strong>son 1 tahmin hakkı</strong> kazanır! Bilirse Köstebek kazanır, bilemezse normal oyuncular kazanır.</li>
            </ol>
          </div>

          <div className="mole-rule-box">
            <h4>📚 Dev Kelime Veritabanı</h4>
            <p>
              Tam <strong>{MOLE_CATEGORY_COUNT} kategori</strong> ve doğrulanmış{' '}
              <strong>{MOLE_TOTAL_WORD_COUNT.toLocaleString('tr-TR')}</strong> günlük Türkçe kelime ile her oyunda yepyeni sürprizler!
            </p>
          </div>
        </div>

        <div className="mole-modal-footer">
          <button type="button" className="mole-btn mole-btn-yellow" onClick={onClose}>
            Anladım, Hadi Oynayalım!
          </button>
        </div>
      </div>
    </div>
  );
};
