import { Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  getChatThemeSurface,
  getChatThemeSurfaceCssVars,
} from '../../services/chatThemeSurfaces';
import {
  getMessageEffectInlineStyle,
  MESSAGE_EFFECT_CATEGORIES,
  MESSAGE_EFFECTS,
  type MessageEffectCategory,
  type MessageEffectDef,
} from '../../services/messageEffects';
import type { ChatThemeId } from '../../types/messaging';

interface MessageEffectsSheetProps {
  open: boolean;
  draftText: string;
  chatThemeId: ChatThemeId;
  onClose: () => void;
  onSendWithEffect: (effect: MessageEffectDef) => void;
}

export function MessageEffectsSheet({
  open,
  draftText,
  chatThemeId,
  onClose,
  onSendWithEffect,
}: MessageEffectsSheetProps) {
  const [category, setCategory] = useState<'all' | MessageEffectCategory>('all');

  const filteredEffects = useMemo(() => {
    if (category === 'all') return MESSAGE_EFFECTS;
    return MESSAGE_EFFECTS.filter((ef) => ef.category === category);
  }, [category]);

  if (!open) return null;

  const surface = getChatThemeSurface(chatThemeId);
  const themeVars = getChatThemeSurfaceCssVars(chatThemeId);
  const previewText = draftText.trim() || 'Merhaba!';

  return (
    <div
      className="reka-effects-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Mesaj efektleri"
      onClick={onClose}
    >
      <div
        className={`reka-effects-sheet ${
          surface.isDark ? 'reka-effects-sheet--dark' : 'reka-effects-sheet--light'
        }`}
        style={themeVars}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="reka-sheet-handle" />

        <div className="reka-effects-sheet-head">
          <div className="reka-effects-sheet-title-wrap">
            <Sparkles size={18} aria-hidden="true" />
            <div>
              <h3>Mesaj Efektleri</h3>
              <p>Mesajı efektle göndermek için dokun</p>
            </div>
          </div>
          <button
            type="button"
            className="reka-msg-icon-btn"
            onClick={onClose}
            aria-label="Kapat"
          >
            <X size={20} />
          </button>
        </div>

        <div className="reka-effects-cats" role="tablist">
          {MESSAGE_EFFECT_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`reka-effects-cat-pill ${
                  active ? 'reka-effects-cat-pill--active' : ''
                }`}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="reka-effects-grid">
          {filteredEffects.map((ef) => (
            <button
              key={ef.id}
              type="button"
              className="reka-effects-card"
              onClick={() => onSendWithEffect(ef)}
            >
              <div
                className={`reka-effect-preview-pill reka-msg-effect--${ef.anim} ${
                  ef.revealMode ? `reka-msg-effect-reveal--${ef.revealMode}` : ''
                } ${ef.fontStyle ? `reka-msg-effect-font--${ef.fontStyle}` : ''}`}
                style={getMessageEffectInlineStyle(ef)}
              >
                <span className="reka-effect-corner-badge reka-effect-corner-badge--tl" aria-hidden="true">
                  {ef.icon}
                </span>
                <span className="reka-effect-corner-badge reka-effect-corner-badge--br" aria-hidden="true">
                  {ef.particles[1] || ef.icon}
                </span>
                {ef.revealMode === 'gift' ? (
                  <span className="reka-effect-gift-preview">
                    <span className="reka-effect-gift-ribbon-h" aria-hidden="true" />
                    <span className="reka-effect-gift-ribbon-v" aria-hidden="true" />
                    <span className="reka-effect-gift-bow" aria-hidden="true">🎀</span>
                  </span>
                ) : ef.revealMode === 'envelope' ? (
                  <span className="reka-effect-envelope-preview">
                    <span>💌 Açmak için dokun</span>
                  </span>
                ) : ef.revealMode === 'capsule' ? (
                  <span className="reka-effect-envelope-preview">
                    <span>⏳ Zaman Kapsülü</span>
                  </span>
                ) : ef.revealMode === 'spoiler' ? (
                  <span className="reka-effect-spoiler-blur">{previewText}</span>
                ) : (
                  <span className="reka-effect-preview-text">{previewText}</span>
                )}
              </div>
              <span className="reka-effects-card-label">
                {ef.icon} {ef.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
