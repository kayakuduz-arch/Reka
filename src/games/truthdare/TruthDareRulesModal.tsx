import { AlertTriangle, BookOpen, CheckCircle2, Flame, ShieldCheck, Users, X } from 'lucide-react';

interface TruthDareRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function TruthDareRulesModal({ open, onClose }: TruthDareRulesModalProps) {
  if (!open) return null;

  return (
    <div className="reka-td-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="reka-td-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="reka-td-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={18} color="#fde68a" />
            <h3>Doğruluk mu Cesaret mi? Kuralları</h3>
          </div>
          <button type="button" className="reka-td-icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <div className="reka-td-rules-list">
          <div className="reka-td-rule-item">
            <Users size={16} color="#93c5fd" />
            <div>
              <strong>3–12 Oyuncu · 3D Fiziksel Cam Şişe</strong>
              <p>
                Şişenin <strong>arka tarafı</strong> soruyu/görevi verecek kişiyi (A),{' '}
                <strong>ağız kısmı</strong> ise görevi yapacak kişiyi (B) belirler. Şişe sonucu
                sunucu tarafından belirlenir ve 3D masada gerçekçi fizikle döner.
              </p>
            </div>
          </div>

          <div className="reka-td-rule-item">
            <Flame size={16} color="#fb923c" />
            <div>
              <strong>Hazır Görev Yok — Her Şey Oyunculara Ait</strong>
              <p>
                Sistem hazır soru veya cesaret görevi vermez. B seçimi yaptıktan sonra A kendi
                Doğruluk sorusunu veya Cesaret görevini (en fazla 180 karakter) yazar.
              </p>
            </div>
          </div>

          <div className="reka-td-rule-item">
            <CheckCircle2 size={16} color="#4ade80" />
            <div>
              <strong>İkili Onay & Puanlama</strong>
              <p>
                B görevi yaptığını işaretlediğinde son onay görevi veren A'ya aittir. Tamamlanan
                Doğruluk <strong>+1</strong>, Cesaret <strong>+2</strong> puan kazandırır; üst
                üste 3 başarıda <strong>CESUR SERİ ×3</strong> kutlaması açılır!
              </p>
            </div>
          </div>

          <div className="reka-td-rule-item">
            <ShieldCheck size={16} color="#a78bfa" />
            <div>
              <strong>2 Pas Hakkı, Görevi Reddetme & Güvenlik Filtresi</strong>
              <p>
                Hiçbir oyuncu istemediği bir görevi yapmak zorunda değildir — her zaman{' '}
                <strong>Görevi Reddet</strong> veya maç başına <strong>2 Pas Hakkı</strong>{' '}
                kullanabilir (ceza yoktur). Tehlikeli, yasa dışı veya mahremiyet ihlali içeren
                yazılar güvenlik filtresiyle engellenir.
              </p>
            </div>
          </div>

          <div className="reka-td-rule-item">
            <AlertTriangle size={16} color="#fde047" />
            <div>
              <strong>Normal Tamamlanmadı ≠ Moderasyon Raporu</strong>
              <p>
                “Sadece Tamamlanmadı” yalnızca oyun puanını etkiler ve hesap cezası oluşturmaz.
                Gerçek topluluk ihlallerinde ayrı Rapor sistemi moderasyon inceleme kuyruğuna kayıt
                bırakır.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
