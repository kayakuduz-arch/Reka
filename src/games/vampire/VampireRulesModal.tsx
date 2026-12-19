import { BookOpen, Eye, Ghost, Mic, Moon, Shield, Users, Vote, X } from 'lucide-react';
import { VAMPIRE_ROLE_INFO } from './vampireRoles';

interface VampireRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function VampireRulesModal({ open, onClose }: VampireRulesModalProps) {
  if (!open) return null;

  const roles = [
    VAMPIRE_ROLE_INFO.vampire,
    VAMPIRE_ROLE_INFO.doctor,
    VAMPIRE_ROLE_INFO.detective,
    VAMPIRE_ROLE_INFO.villager,
  ];

  return (
    <div className="reka-vv-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="reka-vv-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="reka-vv-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={19} color="#93c5fd" />
            <h3>Vampir Köylü 3D Kuralları</h3>
          </div>
          <button
            type="button"
            className="reka-vv-icon-btn"
            onClick={onClose}
            aria-label="Kapat"
          >
            <X size={17} />
          </button>
        </div>

        <div className="reka-vv-rules-body">
          <div className="reka-vv-role-grid">
            {roles.map((r) => (
              <div
                key={r.role}
                className="reka-vv-role-mini"
                style={{
                  background: `linear-gradient(155deg, ${r.cardPrimary} 0%, ${r.cardSecondary} 100%)`,
                  borderColor: r.cardBorder,
                }}
              >
                <div className="reka-vv-role-mini-head">
                  <span>{r.badge}</span>
                  <strong>{r.title}</strong>
                </div>
                <p>{r.shortMission}</p>
              </div>
            ))}
          </div>

          <div className="reka-vv-rules-list">
            <div className="reka-vv-rule-row">
              <Users size={17} color="#93c5fd" />
              <div>
                <strong>7–20 Oyunculu Otomatik Rol Dağılımı</strong>
                <p>
                  7–9 kişi: 2 Vampir, 1 Doktor, 1 Dedektif · 10–14 kişi: 3 Vampir, 1 Doktor, 1
                  Dedektif · 15–20 kişi: 4 Vampir, 1–2 Doktor, 1–2 Dedektif ve kalanlar Köylü.
                </p>
              </div>
            </div>

            <div className="reka-vv-rule-row">
              <Moon size={17} color="#fb7185" />
              <div>
                <strong>Gece Evresi & Vampir Ortak Kararı</strong>
                <p>
                  Vampirler her gece <strong>en fazla 1 kişiyi</strong> ortadan kaldırabilir. Oda
                  ayarına göre oy fazlalığı veya tam ortak karar gerekir; oylar eşit kalırsa o gece
                  kimse ölmez!
                </p>
              </div>
            </div>

            <div className="reka-vv-rule-row">
              <Shield size={17} color="#2dd4bf" />
              <div>
                <strong>Doktor Koruması & Dedektif İpuçları</strong>
                <p>
                  Doktor her gece bir kişiyi korur (kendini üst üste iki gece koruyamaz). Dedektif
                  araştırdığı oyuncudan sabah gizlice <strong>“Şüpheli”</strong> veya{' '}
                  <strong>“Temiz”</strong> sonucu alır.
                </p>
              </div>
            </div>

            <div className="reka-vv-rule-row">
              <Vote size={17} color="#c4b5fd" />
              <div>
                <strong>Tartışma, Oylama & Işık Portalı</strong>
                <p>
                  Gündüz tüm yaşayanlar kamp ateşi etrafında toplanır. En çok oyu alan oyuncu ışık
                  ve sis portalıyla oyundan uğurlanır; istersen <strong>Oylamayı Geç</strong>{' '}
                  kullanabilirsin.
                </p>
              </div>
            </div>

            <div className="reka-vv-rule-row">
              <Ghost size={17} color="#cbd5e1" />
              <div>
                <strong>Hayalet Modu & Yakınlık Sesli Sohbeti</strong>
                <p>
                  Elenen oyuncular hayalet olarak 3D köyde gezmeye devam eder; yaşayanlara görünmez
                  ve yalnızca diğer hayaletlerle sohbet edebilir. Lobide ve tartışmada sesli sohbet
                  kullanılabilir.
                </p>
              </div>
            </div>

            <div className="reka-vv-rule-row">
              <Eye size={17} color="#fcd34d" />
              <div>
                <strong>Kazanma Koşulları</strong>
                <p>
                  <strong>Köylüler:</strong> Tüm vampirler bulunduğunda kazanır.{' '}
                  <strong>Vampirler:</strong> Yaşayan vampir sayısı köylü tarafına eşit veya fazla
                  olduğunda kazanır.
                </p>
              </div>
            </div>

            <div className="reka-vv-rule-row">
              <Mic size={17} color="#60a5fa" />
              <div>
                <strong>3D Köy Kontrolleri</strong>
                <p>
                  Sol alt joystick ile yürü, sağ taraftan kamerayı çevir, zıpla ve emote kullan.
                  Merkez Meydan, Doktor Evi, Dedektif Ofisi, Belediye, Çeşme, Mezarlık ve Gizli
                  Alanı keşfet!
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
