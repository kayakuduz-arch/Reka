import { Check, Loader2, Music2, Play, RotateCcw, Send, Square, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  getChatThemeSurface,
  getChatThemeSurfaceCssVars,
} from '../../services/chatThemeSurfaces';
import {
  VOICE_EFFECT_CATEGORIES,
  VOICE_EFFECTS,
  type VoiceEffectCategory,
  type VoiceEffectDef,
} from '../../services/voiceEffects';
import type { ChatThemeId } from '../../types/messaging';

interface VoiceEffectsSheetProps {
  open: boolean;
  mode?: 'voice_note' | 'live_call';
  chatThemeId?: ChatThemeId;
  activeEffectId: string | null;
  processingEffectId?: string | null;
  previewPlaying?: boolean;
  sending?: boolean;
  onClose: () => void;
  onSelectEffect: (effect: VoiceEffectDef | null) => void;
  onTogglePlayPreview?: () => void;
  onApplyAndSend?: () => void;
  sendLabel?: string;
}

export function VoiceEffectsSheet({
  open,
  mode = 'voice_note',
  chatThemeId,
  activeEffectId,
  processingEffectId = null,
  previewPlaying = false,
  sending = false,
  onClose,
  onSelectEffect,
  onTogglePlayPreview,
  onApplyAndSend,
  sendLabel = 'Gönder',
}: VoiceEffectsSheetProps) {
  const [category, setCategory] = useState<'all' | VoiceEffectCategory>('all');

  useEffect(() => {
    if (!open) setCategory('all');
  }, [open]);

  const filtered = useMemo(() => {
    if (category === 'all') return VOICE_EFFECTS;
    return VOICE_EFFECTS.filter((ef) => ef.category === category);
  }, [category]);

  if (!open) return null;

  const effectiveThemeId: ChatThemeId | undefined =
    chatThemeId ||
    (typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-app-theme') === 'dark'
      ? 'celik_gece'
      : 'mecnun_buz');
  const surface = getChatThemeSurface(effectiveThemeId);
  const themeVars = getChatThemeSurfaceCssVars(effectiveThemeId);
  const activeDef = activeEffectId
    ? VOICE_EFFECTS.find((e) => e.id === activeEffectId) || null
    : null;
  const isBusy = Boolean(processingEffectId) || sending;

  const isLiveCall = mode === 'live_call';
  const content = (
    <div
      className="reka-effects-sheet-backdrop reka-voice-ef-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Ses efektleri"
      onClick={onClose}
    >
      <div
        className={`reka-voice-effects-sheet ${
          surface.isDark ? 'reka-voice-effects-sheet--dark' : 'reka-voice-effects-sheet--light'
        }`}
        style={themeVars}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="reka-sheet-handle" />

        <div className="reka-effects-sheet-head">
          <div className="reka-effects-sheet-title-wrap">
            <Music2 size={18} aria-hidden="true" />
            <div>
              <h3>{isLiveCall ? 'Canlı Ses Efektleri' : 'Ses Efektleri'}</h3>
              <p>
                {activeDef
                  ? isLiveCall
                    ? `Canlı aktif: ${activeDef.icon} ${activeDef.label} (karşı tarafa bu ses gidiyor)`
                    : `Seçili: ${activeDef.icon} ${activeDef.label}`
                  : isLiveCall
                    ? 'Efekte dokun, aramada sesin anlık değişsin'
                    : 'Efekte dokun, anında önizle ve gönder'}
              </p>
            </div>
          </div>

          <div className="reka-voice-ef-head-actions">
            {!isLiveCall && onTogglePlayPreview && (
              <button
                type="button"
                className="reka-voice-ef-play-btn"
                onClick={onTogglePlayPreview}
                disabled={isBusy}
                aria-label={previewPlaying ? 'Önizlemeyi durdur' : 'Önizlemeyi dinle'}
                title={previewPlaying ? 'Durdur' : 'Dinle'}
              >
                {previewPlaying ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
                <span>{previewPlaying ? 'Durdur' : 'Dinle'}</span>
              </button>
            )}
            <button
              type="button"
              className="reka-msg-icon-btn"
              onClick={onClose}
              aria-label="Kapat"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="reka-effects-cats" role="tablist">
          {VOICE_EFFECT_CATEGORIES.map((cat) => {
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

        <div className="reka-voice-ef-grid">
          {filtered.map((ef) => {
            const isSelected = activeEffectId === ef.id;
            const isLoading = processingEffectId === ef.id;
            return (
              <button
                key={ef.id}
                type="button"
                disabled={Boolean(processingEffectId) || sending}
                className={`reka-voice-ef-card ${
                  isSelected ? 'reka-voice-ef-card--active' : ''
                }`}
                onClick={() => onSelectEffect(isSelected ? null : ef)}
              >
                <div className="reka-voice-ef-card-top">
                  <span className="reka-voice-ef-icon" aria-hidden="true">
                    {isLoading ? <Loader2 size={18} className="spin" /> : ef.icon}
                  </span>
                  {isSelected && !isLoading && (
                    <span className="reka-voice-ef-check" aria-hidden="true">
                      <Check size={12} />
                    </span>
                  )}
                </div>
                <strong className="reka-voice-ef-label">{ef.label}</strong>
                <span className="reka-voice-ef-desc">{ef.desc}</span>
              </button>
            );
          })}
        </div>

        <div className="reka-voice-ef-footer">
          <button
            type="button"
            className="reka-voice-ef-reset-btn"
            disabled={!activeEffectId || isBusy}
            onClick={() => onSelectEffect(null)}
          >
            <RotateCcw size={15} aria-hidden="true" />
            <span>Orijinal</span>
          </button>
          {isLiveCall ? (
            <button
              type="button"
              className="reka-voice-ef-send-btn"
              onClick={onClose}
            >
              <Check size={16} aria-hidden="true" />
              <span>{activeDef ? `${activeDef.label} Aktif` : 'Tamam'}</span>
            </button>
          ) : (
            <button
              type="button"
              className="reka-voice-ef-send-btn"
              disabled={isBusy}
              onClick={onApplyAndSend}
            >
              <Send size={15} aria-hidden="true" />
              <span>
                {sending
                  ? 'Gönderiliyor...'
                  : activeDef
                    ? `${activeDef.label} ile ${sendLabel}`
                    : sendLabel}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
