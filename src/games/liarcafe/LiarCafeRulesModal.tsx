import { Bomb, ShieldAlert, Sparkles, X } from 'lucide-react';

interface LiarCafeRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function LiarCafeRulesModal({ open, onClose }: LiarCafeRulesModalProps) {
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
            <Sparkles size={18} color="#f5b83d" />
            <span>Yalancı Kahvehane Kuralları</span>
          </h3>
          <button type="button" className="reka-bil-icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={17} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            fontSize: '0.86rem',
            lineHeight: 1.5,
            color: 'var(--text-secondary, #cbd5e1)',
          }}
        >
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              background: 'rgba(245, 184, 61, 0.12)',
              border: '1px solid rgba(245, 184, 61, 0.34)',
            }}
          >
            <strong style={{ display: 'block', marginBottom: 4, color: '#fde68a' }}>
              ☀️ 🌙 ⭐ Kart Sistemi & Ana Kart
            </strong>
            <span>
              Oyunda 3 temel kart bulunur: <strong>Güneş</strong>, <strong>Ay</strong> ve{' '}
              <strong>Yıldız</strong>. Her turun başında sunucu bunlardan birini rastgele{' '}
              <strong>Ana Kart</strong> seçer ve tüm hayatta kalan oyunculara 5 gizli kart dağıtır.
            </span>
          </div>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              background: 'rgba(94, 234, 212, 0.1)',
              border: '1px solid rgba(94, 234, 212, 0.28)',
            }}
          >
            <strong style={{ display: 'block', marginBottom: 4, color: '#99f6e4' }}>
              🃏 Kart Oynama & Blöf
            </strong>
            <span>
              Sırası gelen oyuncu elinden <strong>1, 2 veya 3 kart</strong> seçip masanın ortasına
              kapalı bırakır ve bunların o turun ana kartı olduğunu iddia eder. Gerçeği oynayabilir
              ya da farklı kartlarla blöf yapabilirsin!
            </span>
          </div>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              background: 'rgba(216, 180, 254, 0.1)',
              border: '1px solid rgba(216, 180, 254, 0.3)',
            }}
          >
            <strong
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 4,
                color: '#e9d5ff',
              }}
            >
              <ShieldAlert size={15} />
              <span>Sorgulama & Otomatik Sorgulama</span>
            </strong>
            <span>
              Sıradaki oyuncu ya kendi kartlarını oynar ya da <strong>SORGULA</strong> diyerek
              önceki oyuncunun bıraktığı kartları masada açtırır:
              <br />• Açılan kartlardan <strong>herhangi biri</strong> ana kart değilse{' '}
              <strong>blöf yapan</strong> cezalandırılır.
              <br />• Açılan kartların <strong>tamamı</strong> ana kartsa{' '}
              <strong>sorgulayan</strong> cezalandırılır.
              <br />• Kartı biten oyuncu o tur pasif kalır. Yalnızca bir oyuncunun elinde kart
              kaldığında sistem <strong>otomatik sorgulama</strong> başlatır.
            </span>
          </div>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.34)',
            }}
          >
            <strong
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 4,
                color: '#fca5a5',
              }}
            >
              <Bomb size={15} />
              <span>Kişisel Bomba Sistemi (1/3 → 1/2 → 1/1)</span>
            </strong>
            <span>
              Cezalandırılan oyuncu kendi masasındaki 3D bombadan bir kablo seçip keser:
              <br />• 1. kablo kesimi: <strong>1/3</strong> patlama riski
              <br />• 2. kablo kesimi: <strong>1/2</strong> patlama riski
              <br />• 3. (son) kablo kesimi: <strong>%100 patlama!</strong>
              <br />
              Kurtulan oyuncunun kablo riski turlar boyunca korunur. Patlayan oyuncu elenir; masada
              kalan son oyuncu kazanır!
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
