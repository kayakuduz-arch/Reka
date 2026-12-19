export type SquidTournamentMode = 'bot_tournament' | 'multiplayer_20plus';

export type SquidBotDifficulty = 'easy' | 'normal' | 'hard';

export type SquidGraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type SquidGuardRank = 'circle' | 'triangle' | 'square';

export type SquidStageId =
  | 'dormitory'
  | 'staircase'
  | 'ddakji'
  | 'red_light'
  | 'dalgona'
  | 'tug_of_war'
  | 'marbles'
  | 'glass_bridge'
  | 'squid_final'
  | 'champion';

export type DalgonaShape = 'circle' | 'triangle' | 'star' | 'umbrella';

export type MarbleSubGame =
  | 'odd_even'
  | 'line_throw'
  | 'target_marble'
  | 'ring_capture'
  | 'distance_guess';

export type SquidAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'stop_freeze'
  | 'panic'
  | 'pull_rope'
  | 'jump'
  | 'fall'
  | 'push'
  | 'eliminated'
  | 'victory';

export interface SquidBotPersonality {
  reactionMs: number; // 110..650 ms
  riskLevel: number; // 0.1..0.95
  skill: number; // 0.2..0.98
  patience: number; // 0.1..0.95
  memoryAccuracy: number; // 0.3..0.98
  paceBias: number; // 0.85..1.18
}

export interface SquidContestant {
  id: string;
  userId: string | null;
  playerNumber: number; // 1..456 formatted as '001'..'456'
  displayName: string;
  username: string;
  avatarUrl: string | null;
  isBot: boolean;
  isHuman: boolean;
  isMe: boolean;
  // Persistent 3D Human Appearance (locked for entire tournament!)
  faceModelId: 0 | 1 | 2 | 3;
  hairStyleId: 0 | 1 | 2 | 3 | 4 | 5;
  hairColor: string;
  heightScale: number; // 0.93..1.07
  buildScale: number; // 0.92..1.08
  walkStyleOffset: number;
  // Tournament state
  alive: boolean;
  eliminatedAtStage: SquidStageId | null;
  qualifiedCurrentStage: boolean;
  ddakjiBonus: boolean;
  teamSide: 'left' | 'right' | null; // Tug of War
  bridgeOrder: number; // Glass Bridge queue order
  marblesCount: number; // Marbles (starts at 10)
  // Live 3D position & kinematics
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  anim: SquidAnimState;
  animTime: number;
  // Bot AI brain
  ai: SquidBotPersonality;
  // Stage-specific bot/runtime helpers
  rlRedReactionTimer: number;
  rlStopTarget: boolean;
  bridgeStep: number;
  finalStamina: number;
  finalCooldown: number;
}

export interface SquidRoomSettings {
  mode: SquidTournamentMode;
  capacity: 20 | 30 | 50 | 100 | 200 | 456;
  fillBots: boolean;
  botDifficulty: SquidBotDifficulty;
  includeDdakji: boolean;
  visibility: 'public' | 'private';
}

export interface SquidRoomRecord {
  id: string;
  room_code: string;
  conversation_id: string | null;
  host_id: string;
  mode: SquidTournamentMode;
  visibility: 'public' | 'private';
  capacity: number;
  fill_bots: boolean;
  bot_difficulty: SquidBotDifficulty;
  include_ddakji: boolean;
  phase: 'lobby' | 'dormitory' | 'playing' | 'finished' | 'cancelled';
  current_stage: SquidStageId;
  stage_index: number;
  stage_seed: number;
  alive_count: number;
  eliminated_count: number;
  winner_user_id: string | null;
  winner_number: number | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface SquidOpenRoomItem {
  id: string;
  room_code: string;
  host_id: string;
  mode: SquidTournamentMode;
  capacity: number;
  human_count: number;
  fill_bots: boolean;
  bot_difficulty: SquidBotDifficulty;
  created_at: string;
  host?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  };
}

export interface SquidLifetimeStats {
  user_id: string;
  tournaments_played: number;
  championships_won: number;
  stages_cleared: number;
  best_rank: number | null;
  prize_won: number;
  preferred_face: number;
  preferred_hair: number;
}

export interface SquidMatchHistoryItem {
  id: string;
  room_id: string;
  mode: SquidTournamentMode;
  capacity: number;
  winner_user_id: string | null;
  winner_number: number | null;
  stages_completed: number;
  results_json: Array<{
    user_id: string;
    player_number: number;
    display_name: string;
    survived_stages: number;
    won: boolean;
  }>;
  played_at: string;
}

export interface SquidRemotePose {
  userId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: SquidAnimState;
  alive: boolean;
  qualified: boolean;
  ts: number;
}

export const SQUID_STAGE_META: Record<
  SquidStageId,
  { numberLabel: string; title: string; subtitle: string; instruction: string; guardRole: string }
> = {
  dormitory: {
    numberLabel: 'YATAKHANE',
    title: 'Ana Yatakhane',
    subtitle: 'Yarışmacılar toplanıyor — görevliler sonraki etabı duyuruyor',
    instruction: 'Yatakhanede serbestçe dolaş, diğer yarışmacı numaralarını incele ve sonraki oyuna hazırlan.',
    guardRole: '□ Yönetici Görevli',
  },
  staircase: {
    numberLabel: 'GEÇİŞ',
    title: 'Pembe Merdiven Koridoru',
    subtitle: 'Görevliler eşliğinde sonraki oyun alanına ilerleniyor...',
    instruction: 'Sırayı bozmadan oyun alanına ilerle.',
    guardRole: '○ Genel Görevli',
  },
  ddakji: {
    numberLabel: 'OYUN 0',
    title: 'Ddakji (Kâğıt Çevirme)',
    subtitle: 'İsteğe Bağlı Başlangıç Düellosu',
    instruction: 'Açı ve gücü ayarla, kâğıdını rakibin Ddakji kâğıdına vurup ters çevir! Kazanan ekstra avantaj kazanır.',
    guardRole: '□ Davetçi',
  },
  red_light: {
    numberLabel: 'OYUN 1',
    title: 'Kırmızı Işık, Yeşil Işık',
    subtitle: 'Dev Oyuncak Bebek Avlusu',
    instruction: 'YEŞİL IŞIKTA bitiş çizgisine koş! KIRMIZI IŞIKTA bebek döndüğünde tamamen don — en ufak hareket elenmene yol açar.',
    guardRole: '△ Güvenlik Görevlisi',
  },
  dalgona: {
    numberLabel: 'OYUN 2',
    title: 'Dalgona Şeker Kalıbı',
    subtitle: 'Renkli Kapalı Oyun Salonu',
    instruction: 'İğneyi parmağınla veya fareyle şeklin dış çizgisi üzerinde hassasça gezdir. Çok hızlı veya çizgi dışı hareket şekeri kırar!',
    guardRole: '○ Alan Görevlisi',
  },
  tug_of_war: {
    numberLabel: 'OYUN 3',
    title: 'Halat Çekme',
    subtitle: 'Yüksek Çelik Platform',
    instruction: 'Ritim çubuğu yeşil bölgedeyken ÇEK butonuna bas! Takım koordinasyonuyla rakip takımı sarı çizginin ötesine çek.',
    guardRole: '△ Güvenlik Görevlisi',
  },
  marbles: {
    numberLabel: 'OYUN 4',
    title: 'Misket',
    subtitle: 'Gün Batımı Mahalle Sokakları',
    instruction: 'Rakibinin 10 misketini almak için 5 farklı alt oyunda (Tek/Çift, Çizgi Atışı, Hedef, Çember, Mesafe) strateji kur!',
    guardRole: '○ Hakem Görevli',
  },
  glass_bridge: {
    numberLabel: 'OYUN 5',
    title: 'Cam Köprü',
    subtitle: 'Yüksek Cam Panel Köprüsü',
    instruction: 'Sıra numaranla ilerle! Her adımda SOL veya SAĞ cam panelden güvenli olanı seç. Önceki oyuncuların izlerini unutma!',
    guardRole: '□ Yönetici Görevli',
  },
  squid_final: {
    numberLabel: 'OYUN 6 · FİNAL',
    title: 'Squid Game Finali',
    subtitle: 'Son 2 Yarışmacı · Büyük Şampiyonluk',
    instruction: 'Kalamar sahası sınırları içinde kal! Rakibini hamlelerle savuştur, saha dışına çıkma ve üstteki BAŞ dairesine ulaş!',
    guardRole: '□ Baş Yönetici',
  },
  champion: {
    numberLabel: 'ŞAMPİYON',
    title: 'Turnuva Tamamlandı',
    subtitle: 'Son Hayatta Kalan Kazandı',
    instruction: 'Tebrikler! Turnuva sonuçları kaydedildi.',
    guardRole: '□ Baş Yönetici',
  },
};

export function formatPlayerNum(n: number): string {
  return String(Math.max(1, Math.min(456, Math.round(n)))).padStart(3, '0');
}
