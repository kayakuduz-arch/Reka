import type {
  ChaosBackId,
  ChaosCharacterCosmetics,
  ChaosHatId,
  ChaosPatternId,
} from './types';

export const CHAOS_BODY_COLORS = [
  { id: 'sky_blue', name: 'Reka Mavi', primary: '#2563eb', secondary: '#ffe14d' },
  { id: 'bubblegum', name: 'Şeker Pembe', primary: '#ec4899', secondary: '#fef08a' },
  { id: 'mint_pop', name: 'Nane Yeşili', primary: '#10b981', secondary: '#a7f3d0' },
  { id: 'sunny_gold', name: 'Güneş Sarı', primary: '#f59e0b', secondary: '#fef3c7' },
  { id: 'coral_red', name: 'Mercan Kızıl', primary: '#ef4444', secondary: '#fed7aa' },
  { id: 'royal_violet', name: 'Kraliyet Mor', primary: '#8b5cf6', secondary: '#fbcfe8' },
  { id: 'cyber_cyan', name: 'Siber Turkuaz', primary: '#06b6d4', secondary: '#c084fc' },
  { id: 'tangerine', name: 'Mandalina', primary: '#f97316', secondary: '#ffffff' },
  { id: 'frost_white', name: 'Kar Beyazı', primary: '#e2e8f0', secondary: '#38bdf8' },
  { id: 'obsidian', name: 'Gece Siyahı', primary: '#1e293b', secondary: '#facc15' },
  { id: 'lime_zest', name: 'Limon Yeşil', primary: '#84cc16', secondary: '#ecfccb' },
  { id: 'berry_punch', name: 'Böğürtlen', primary: '#c026d3', secondary: '#67e8f9' },
];

export const CHAOS_PATTERNS: Array<{ id: ChaosPatternId; name: string; cost: number }> = [
  { id: 'solid', name: 'Parlak Düz', cost: 0 },
  { id: 'chevron', name: 'Reka Okları', cost: 0 },
  { id: 'stripes', name: 'Şeker Çizgi', cost: 80 },
  { id: 'spots', name: 'Benekli', cost: 100 },
  { id: 'stars', name: 'Yıldızlı', cost: 140 },
  { id: 'gradient', name: 'Gökkuşağı', cost: 180 },
];

export const CHAOS_HATS: Array<{ id: ChaosHatId; name: string; emoji: string; cost: number }> = [
  { id: 'none', name: 'Şapkasız', emoji: '🙂', cost: 0 },
  { id: 'bunny', name: 'Tavşan Kulak', emoji: '🐰', cost: 0 },
  { id: 'visor', name: 'Siber Vizör', emoji: '🕶️', cost: 0 },
  { id: 'viking', name: 'Viking Miğfer', emoji: '⚔️', cost: 120 },
  { id: 'pirate', name: 'Korsan Şapkası', emoji: '🏴‍☠️', cost: 150 },
  { id: 'astro', name: 'Astronot Kask', emoji: '👩‍🚀', cost: 180 },
  { id: 'wizard', name: 'Büyücü Şapkası', emoji: '🧙', cost: 200 },
  { id: 'dino', name: 'Dino Başlık', emoji: '🦖', cost: 240 },
  { id: 'halo', name: 'Altın Hale', emoji: '😇', cost: 280 },
  { id: 'crown', name: 'Şampiyon Tacı', emoji: '👑', cost: 350 },
];

export const CHAOS_BACKS: Array<{ id: ChaosBackId; name: string; emoji: string; cost: number }> = [
  { id: 'none', name: 'Aksesuarsız', emoji: '✨', cost: 0 },
  { id: 'cape', name: 'Kahraman Pelerini', emoji: '🦸', cost: 0 },
  { id: 'bow', name: 'Dev Fiyonk', emoji: '🎀', cost: 100 },
  { id: 'shell', name: 'Kaplumbağa Kabuk', emoji: '🐢', cost: 160 },
  { id: 'jetpack', name: 'Roket Sırt Çantası', emoji: '🚀', cost: 240 },
  { id: 'wings', name: 'Melek Kanatları', emoji: '🪽', cost: 300 },
];

const BOT_NAMES = [
  'ZıpzıpCan', 'PufEce', 'JelibonKerem', 'RüzgarMert', 'KaosElif',
  'TurboArda', 'ŞekerZeynep', 'PudingKaan', 'KralEmir', 'BulutDuru',
  'MantarAlp', 'NeonDefne', 'YıldızBatu', 'KorsanEge', 'BuzulNehir',
  'LavYusuf', 'SiberMira', 'ÇarkTuna', 'ZirveSelin', 'KüpOzan',
  'FırtınaAda', 'AstronotAli', 'GökkuşağıSu', 'EjderYiğit', 'AynaDeniz',
  'KöpükLina', 'VinçEren', 'TünelBeren', 'TaçBaran',
];

export function generateBotIdentity(index: number): {
  displayName: string;
  username: string;
  cosmetics: ChaosCharacterCosmetics;
} {
  const name = BOT_NAMES[index % BOT_NAMES.length];
  const color = CHAOS_BODY_COLORS[index % CHAOS_BODY_COLORS.length];
  const pat = CHAOS_PATTERNS[index % CHAOS_PATTERNS.length].id;
  const hat = CHAOS_HATS[(index * 3 + 1) % CHAOS_HATS.length].id;
  const back = CHAOS_BACKS[(index * 2) % CHAOS_BACKS.length].id;
  return {
    displayName: name,
    username: name.toLowerCase(),
    cosmetics: {
      primaryColor: color.primary,
      secondaryColor: color.secondary,
      faceColor: '#fff5e4',
      pattern: pat,
      hat,
      back,
    },
  };
}
