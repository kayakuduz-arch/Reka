import { BookOpen, EyeOff, HelpCircle, Lock, RotateCcw, Target, Users, X } from 'lucide-react';

interface WhoAmIRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function WhoAmIRulesModal({ open, onClose }: WhoAmIRulesModalProps) {
  if (!open) return null;

  return (
    <div className="reka-wa-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="reka-wa-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="reka-wa-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={18} color="#fde68a" />
            <h3>Ben Kimim? 3D Kuralları</h3>
          </div>
          <button type="button" className="reka-wa-icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <div className="reka-wa-rules-list">
          <div className="reka-wa-rule-item">
            <Lock size={16} color="#a78bfa" />
            <div>
              <strong>30 Rastgele Kilitli Tahta × 60 Karakter</strong>
              <p>
                Her maç başında sunucu 30 temalı tahtadan 1 tanesini rastgele seçer ve maç boyunca
                kilitler. İki oyuncu da aynı 60 karakterlik 3D tahta ile oynar; rövanşta yeni bir
                rastgele tahta açılır.
              </p>
            </div>
          </div>

          <div className="reka-wa-rule-item">
            <EyeOff size={16} color="#93c5fd" />
            <div>
              <strong>Tam Gizlilik & Bağımsız Seçim</strong>
              <p>
                Maç başında gizli karakterini seçip onaylarsın; onaylandıktan sonra değiştirilemez.
                Gizli karakterin ve kapattığın kartlar rakibine <strong>asla</strong> gösterilmez.
              </p>
            </div>
          </div>

          <div className="reka-wa-rule-item">
            <HelpCircle size={16} color="#fde68a" />
            <div>
              <strong>60 Özel Evet / Hayır Sorusu</strong>
              <p>
                Sesli sohbet veya mesajlaşma yoktur. Sıran geldiğinde tahtadaki karakterlere özel
                60 Evet/Hayır sorusundan 1 tane seçersin (30 sn). Rakibin yalnızca{' '}
                <strong>EVET</strong> veya <strong>HAYIR</strong> ile cevaplar (15 sn).
              </p>
            </div>
          </div>

          <div className="reka-wa-rule-item">
            <RotateCcw size={16} color="#4ade80" />
            <div>
              <strong>Manuel 3D Kart Eleme</strong>
              <p>
                Aldığın cevaplara göre 3D menteşeli kartlara dokunarak öne doğru kapatabilir,
                yanlış kapattığın kartı tekrar dokunarak veya <strong>Son Seçimi Geri Al</strong>{' '}
                ile açabilirsin.
              </p>
            </div>
          </div>

          <div className="reka-wa-rule-item">
            <Target size={16} color="#fb7185" />
            <div>
              <strong>2 Tahmin Hakkı (Stratejik Risk)</strong>
              <p>
                Sıran geldiğinde soru yerine <strong>Tahmin Et</strong> kullanabilirsin. Doğru
                tahmin anında kazandırır; 1. yanlış tahminde hakkın 1/2'ye düşer ve sıra rakibe
                geçer; <strong>2. yanlış tahminde maçı kaybedersin!</strong>
              </p>
            </div>
          </div>

          <div className="reka-wa-rule-item">
            <Users size={16} color="#60a5fa" />
            <div>
              <strong>Sadece 2 Oyuncu · 16:9 Yatay Ekran</strong>
              <p>
                10 sütun × 6 sıra 3D tahta tüm 60 karakteri aynı anda net göreceğin şekilde mobil
                yatay ekrana göre optimize edilmiştir.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
