import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getChatThemeSurface,
  getChatThemeSurfaceCssVars,
} from '../../services/chatThemeSurfaces';
import type { ChatThemeId } from '../../types/messaging';

interface ScheduleMessageSheetProps {
  open: boolean;
  draftText: string;
  chatThemeId: ChatThemeId;
  onClose: () => void;
  onConfirmSchedule: (scheduledTimestamp: number) => void;
}

const ITEM_HEIGHT = 44;

const MONTHS_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const WEEKDAYS_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

interface WheelColumnProps {
  items: Array<{ key: string; label: string }>;
  selectedIndex: number;
  onSelectIndex: (idx: number) => void;
  ariaLabel: string;
}

function WheelColumn({ items, selectedIndex, onSelectIndex, ariaLabel }: WheelColumnProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const syncingRef = useRef(false);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const targetTop = selectedIndex * ITEM_HEIGHT;
    if (Math.abs(el.scrollTop - targetTop) > 2) {
      syncingRef.current = true;
      el.scrollTo({ top: targetTop, behavior: 'auto' });
      window.setTimeout(() => {
        syncingRef.current = false;
      }, 60);
    }
  }, [selectedIndex, items.length]);

  const handleScroll = () => {
    if (syncingRef.current) return;
    const el = listRef.current;
    if (!el) return;
    if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      const idx = Math.min(
        items.length - 1,
        Math.max(0, Math.round(el.scrollTop / ITEM_HEIGHT))
      );
      if (idx !== selectedIndex) {
        onSelectIndex(idx);
      }
      el.scrollTo({ top: idx * ITEM_HEIGHT, behavior: 'smooth' });
    }, 75);
  };

  return (
    <div
      ref={listRef}
      className="reka-wheel-col"
      role="listbox"
      aria-label={ariaLabel}
      onScroll={handleScroll}
    >
      <div className="reka-wheel-spacer" aria-hidden="true" />
      {items.map((item, idx) => {
        const active = idx === selectedIndex;
        return (
          <button
            key={item.key}
            type="button"
            role="option"
            aria-selected={active}
            className={`reka-wheel-item ${active ? 'reka-wheel-item--active' : ''}`}
            onClick={() => {
              onSelectIndex(idx);
              listRef.current?.scrollTo({ top: idx * ITEM_HEIGHT, behavior: 'smooth' });
            }}
          >
            {item.label}
          </button>
        );
      })}
      <div className="reka-wheel-spacer" aria-hidden="true" />
    </div>
  );
}

export function ScheduleMessageSheet({
  open,
  draftText,
  chatThemeId,
  onClose,
  onConfirmSchedule,
}: ScheduleMessageSheetProps) {
  const days = useMemo(() => {
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    return Array.from({ length: 30 }, (_, i) => {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
      const dd = String(d.getDate()).padStart(2, '0');
      const month = MONTHS_TR[d.getMonth()];
      const weekday = WEEKDAYS_TR[d.getDay()];
      return {
        date: d,
        key: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
        label: `${dd} ${month} ${weekday}`,
        shortDate: `${dd} ${month}`,
      };
    });
  }, [open]);

  const hours = useMemo(
    () =>
      Array.from({ length: 24 }, (_, h) => ({
        key: `h-${h}`,
        label: String(h),
      })),
    []
  );

  const minutes = useMemo(
    () =>
      Array.from({ length: 60 }, (_, m) => ({
        key: `m-${m}`,
        label: String(m).padStart(2, '0'),
      })),
    []
  );

  const [dayIdx, setDayIdx] = useState(0);
  const [hourIdx, setHourIdx] = useState(9);
  const [minuteIdx, setMinuteIdx] = useState(0);

  useEffect(() => {
    if (!open) return;
    const def = new Date(Date.now() + 5 * 60 * 1000);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const defDay = new Date(def.getFullYear(), def.getMonth(), def.getDate());
    const diffDays = Math.round((defDay.getTime() - today.getTime()) / 86400000);
    setDayIdx(Math.max(0, Math.min(29, diffDays)));
    setHourIdx(def.getHours());
    setMinuteIdx(def.getMinutes());
  }, [open]);

  if (!open) return null;

  const surface = getChatThemeSurface(chatThemeId);
  const themeVars = getChatThemeSurfaceCssVars(chatThemeId);

  const chosenDay = days[dayIdx] || days[0];
  const scheduledDate = new Date(
    chosenDay.date.getFullYear(),
    chosenDay.date.getMonth(),
    chosenDay.date.getDate(),
    hourIdx,
    minuteIdx,
    0,
    0
  );

  const isInFuture = scheduledDate.getTime() > Date.now() + 10_000;
  const timeText = `${hourIdx}:${String(minuteIdx).padStart(2, '0')}`;
  const ctaLabel =
    dayIdx === 0
      ? `Bugün şu saatte gönder: ${timeText}`
      : dayIdx === 1
        ? `Yarın şu saatte gönder: ${timeText}`
        : `${chosenDay.shortDate} şu saatte gönder: ${timeText}`;

  return (
    <div
      className="reka-schedule-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Mesaj planla"
      onClick={onClose}
    >
      <div
        className={`reka-schedule-sheet ${
          surface.isDark ? 'reka-schedule-sheet--dark' : 'reka-schedule-sheet--light'
        }`}
        style={themeVars}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="reka-sheet-handle" />

        <div className="reka-schedule-head">
          <button type="button" className="reka-schedule-cancel" onClick={onClose}>
            İptal
          </button>
          <h3>Mesaj planla</h3>
          <span className="reka-schedule-head-spacer" aria-hidden="true" />
        </div>

        <p className="reka-schedule-sub">
          Mesajın gönderileceği tarih ve saati seç. Saat dilimi cihazının ayarlarına bağlıdır.
        </p>

        {draftText.trim() && (
          <div className="reka-schedule-draft-preview" title={draftText.trim()}>
            “{draftText.trim()}”
          </div>
        )}

        <div className="reka-wheel-picker">
          <div className="reka-wheel-center-band" aria-hidden="true" />
          <div className="reka-wheel-col-wrap reka-wheel-col-wrap--date">
            <WheelColumn
              items={days}
              selectedIndex={dayIdx}
              onSelectIndex={setDayIdx}
              ariaLabel="Tarih seç"
            />
          </div>
          <div className="reka-wheel-col-wrap reka-wheel-col-wrap--time">
            <WheelColumn
              items={hours}
              selectedIndex={hourIdx}
              onSelectIndex={setHourIdx}
              ariaLabel="Saat seç"
            />
          </div>
          <div className="reka-wheel-col-wrap reka-wheel-col-wrap--time">
            <WheelColumn
              items={minutes}
              selectedIndex={minuteIdx}
              onSelectIndex={setMinuteIdx}
              ariaLabel="Dakika seç"
            />
          </div>
        </div>

        {!isInFuture && (
          <p className="reka-schedule-warn">
            Lütfen şu andan ileri bir saat veya tarih seç.
          </p>
        )}

        <button
          type="button"
          className="reka-schedule-confirm-btn"
          disabled={!isInFuture || !draftText.trim()}
          onClick={() => onConfirmSchedule(scheduledDate.getTime())}
        >
          {ctaLabel}
        </button>
      </div>
    </div>
  );
}
