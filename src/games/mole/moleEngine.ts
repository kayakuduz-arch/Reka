// ============================================================================
// REKA "KÖSTEBEK KİM?" — OYUN MANTIĞI, KELİME KONTROLÜ VE PRATİK BOT MOTORU
// ============================================================================

import type {
  MoleChatMessage,
  MoleClueEntry,
  MoleMyRoleRecord,
  MoleRoomPlayerRecord,
  MoleRoomRecord,
  MoleRoomSettings,
  MoleVoteHistoryEntry,
  MoleVoteTallyItem,
  MoleWinningTeam,
  MoleWordEntry,
} from './types';
import { MOLE_CATEGORIES, loadMoleWordsForCategories } from './wordbank/manifest';

/** Türkçe duyarlı normalize edici (sunucudaki _mole_normalize_tr ile birebir aynı mantık) */
export function normalizeTurkishMoleText(input: string): string {
  return (input || '')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .toLowerCase()
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  const n = a.length;
  const m = b.length;
  if (n === 0) return m;
  if (m === 0) return n;
  if (Math.abs(n - m) > 3) return Math.abs(n - m);

  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  let curr = new Array<number>(m + 1);

  for (let i = 1; i <= n; i++) {
    curr[0] = i;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[m];
}

/** İpucunda gizli kelimenin doğrudan geçip geçmediğini kontrol eder */
export function clueContainsSecretWord(clue: string, secretWord: string | null | undefined): boolean {
  if (!secretWord) return false;
  const normClue = normalizeTurkishMoleText(clue);
  const normSecret = normalizeTurkishMoleText(secretWord);
  if (normSecret.length < 2) return false;
  return normClue.includes(normSecret);
}

/** Başka bir oyuncunun daha önce aynı ipucunu verip vermediğini uyarmak için kontrol */
export function isDuplicateClue(clue: string, existingClues: MoleClueEntry[]): boolean {
  const norm = normalizeTurkishMoleText(clue);
  if (!norm) return false;
  return existingClues.some((entry) => normalizeTurkishMoleText(entry.text) === norm);
}

/** Köstebeğin son tahmininin gizli kelimeyle eşleşip eşleşmediğini kontrol eder */
export function evaluateMoleFinalGuess(guess: string, secretWord: string): boolean {
  const g = normalizeTurkishMoleText(guess);
  const s = normalizeTurkishMoleText(secretWord);
  if (!g || !s) return false;
  if (g === s) return true;
  if (s.length >= 5 && levenshteinDistance(g, s) <= 1) return true;
  return false;
}

/** İstemci tarafı yedek kelime seçici (11.834 kelimelik yerel havuzdan tekrar etmeyen seçim) */
export async function pickWordFromLocalBank(
  categoryIds: string[],
  usedWordIds: string[] = []
): Promise<MoleWordEntry> {
  const validIds = categoryIds.length > 0 ? categoryIds : ['genel', 'hayvanlar', 'yemekler'];
  const pool = await loadMoleWordsForCategories(validIds);
  const used = new Set(usedWordIds);
  const fresh = pool.filter((w) => !used.has(w.id));
  const candidates = fresh.length > 0 ? fresh : pool;
  if (candidates.length === 0) {
    return {
      id: 'fallback_hamburger',
      word: 'Hamburger',
      categoryId: 'yemekler',
      difficulty: 'easy',
      group: 'fast_food',
      closeWord: 'Pizza',
    };
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function getCategoryMeta(categoryId: string | null | undefined) {
  if (!categoryId) return MOLE_CATEGORIES[0];
  return MOLE_CATEGORIES.find((c) => c.id === categoryId) || MOLE_CATEGORIES[0];
}

// ============================================================================
// TAM OYNANABİLİR PRATİK / BOT MAÇ MOTORU (3–10 Oyuncu, 1–2 Köstebek, 2 Mod)
// ============================================================================

const BOT_PROFILES = [
  { id: 'bot-efe', username: 'efe_reka', display_name: 'Efe', avatar_url: null },
  { id: 'bot-nil', username: 'nil_reka', display_name: 'Nil', avatar_url: null },
  { id: 'bot-arda', username: 'arda_reka', display_name: 'Arda', avatar_url: null },
  { id: 'bot-zeynep', username: 'zeynep_reka', display_name: 'Zeynep', avatar_url: null },
  { id: 'bot-mert', username: 'mert_reka', display_name: 'Mert', avatar_url: null },
  { id: 'bot-selin', username: 'selin_reka', display_name: 'Selin', avatar_url: null },
  { id: 'bot-kerem', username: 'kerem_reka', display_name: 'Kerem', avatar_url: null },
  { id: 'bot-defne', username: 'defne_reka', display_name: 'Defne', avatar_url: null },
  { id: 'bot-can', username: 'can_reka', display_name: 'Can', avatar_url: null },
];

const CIVILIAN_CLUE_TEMPLATES: Record<string, string[]> = {
  hayvanlar: ['Doğada yaşayan bir canlı.', 'Belgesellerde sıkça görülür.', 'Kendine özgü hareketleri var.', 'Çoğu insan hemen tanır.'],
  evcil_hayvanlar: ['Evde beslenebilen sevimli bir dost.', 'İlgi ve bakım ister.', 'Sahiplerine çok alışır.', 'Çocuklar bayılır.'],
  vahsi_hayvanlar: ['Doğada özgürce yaşar.', 'Vahşi yaşamın güçlü bir parçası.', 'Hayvanat bahçelerinde de görülebilir.', 'Oldukça dikkat çekici bir tür.'],
  deniz_canlilari: ['Suyun içinde yaşar.', 'Deniz veya okyanusla ilgilidir.', 'Yüzerek hareket eder.', 'Dalış yapanlar görebilir.'],
  kuslar: ['Kanatları olan bir canlı.', 'Gökyüzü veya ağaçlarla bağlantılı.', 'Tüyleriyle kolayca ayırt edilir.', 'Ötüşü veya görünümü bilinir.'],
  bocekler: ['Oldukça küçük bir canlıdır.', 'Bahçede veya doğada karşılaşılır.', 'Yaz aylarında daha sık görülür.', 'Detaylı bakınca çok ilginçtir.'],
  meyveler: ['Vitaminli ve doğaldır.', 'Manavda veya pazarda bulunur.', 'Tatlı ya da ferahlatıcıdır.', 'Mevsiminde çok lezzetli olur.'],
  sebzeler: ['Yemeklerde sık kullanılır.', 'Pazardan taze alınır.', 'Sağlıklı beslenmenin parçası.', 'Mutfakta çok işe yarar.'],
  yemekler: ['Genellikle acıkınca tercih edilir.', 'Sıcak servis edildiğinde harika olur.', 'Restoranlarda sık sipariş edilir.', 'Kokusu bile iştah açar.'],
  tatlilar: ['Yemekten sonra keyifle yenir.', 'Şekerli ve çok sevilen bir lezzet.', 'Özel günlerde ikram edilir.', 'Çay veya kahvenin yanına yakışır.'],
  icecekler: ['Susayınca veya keyif için içilir.', 'Kafelerde menüde bulunur.', 'Bardakta ya da fincanda servis edilir.', 'Sıcak veya soğuk çeşitleri vardır.'],
  meslekler: ['İnsanlara önemli bir hizmet sunar.', 'Eğitim ve deneyim gerektirir.', 'Günlük hayatta mutlaka ihtiyaç duyulur.', 'Kendine özgü ekipmanları olabilir.'],
  teknoloji: ['Dijital dünyanın önemli bir parçası.', 'Günlük hayatta işleri hızlandırır.', 'İnternet veya elektrikle bağlantılıdır.', 'Modern yaşamda sık kullanılır.'],
  minecraft: ['Bloklu dünyada herkesin bildiği bir şey.', 'Hayatta kalma modunda çok önemlidir.', 'Oyuncular sık sık karşılaşır.', 'Üretim veya macera ile ilgilidir.'],
  pokemon: ['Eğitmenlerin yakalamak istediği dünyadan.', 'Özel yeteneklere ve tipe sahiptir.', 'Çizgi diziden ve oyunlardan çok tanıdık.', 'Savaşlarda stratejik rol oynar.'],
  league_of_legends: ['Sihirdar Vadisi ile bağlantılı.', 'Takım savaşlarında önemli bir yere sahip.', 'Oyuncular sık sık seçer veya kullanır.', 'Strateji ve refleksle ilişkilidir.'],
  marvel_dc: ['Çizgi roman ve sinema evreninden çok ünlü.', 'Süper güçler veya kahramanlıkla ilgili.', 'Hayranları anında tanır.', 'Büyük maceralarda karşımıza çıkar.'],
  default: [
    'Günlük hayatta sıkça duyduğumuz bir şey.',
    'Bu kategoriye tam olarak uyuyor.',
    'Çoğu kişinin hemen aklına gelebilir.',
    'Görünümü veya kullanımı oldukça tanıdık.',
    'Arkadaş ortamında konusu sık geçer.',
    'İyi düşününce hemen ayırt edilebilir.',
  ],
};

const MOLE_VAGUE_CLUES = [
  'Ben de bunu çok seviyorum aslında.',
  'Herkesin hayatında en az bir kez gördüğü bir şey.',
  'Çok bilindik ama tarif etmesi zor.',
  'İlk duyunca hemen akla geliyor.',
  'Bazen çok işe yarıyor, bazen sadece keyif veriyor.',
  'Diğerlerinin dediğine ben de katılıyorum.',
  'Oldukça popüler bir seçim olmuş.',
  'Özellikle belli zamanlarda daha çok karşımıza çıkar.',
];

const DISCUSSION_BOT_LINES = [
  'Hmm, az önceki ipucu bana biraz fazla genel geldi!',
  'Bence aramızdaki köstebek kelimeyi tam bilmiyor gibi konuşuyor.',
  'Verilen ipuçlarını tekrar okuyalım, biri kesin sırıtıyor.',
  'Ben kendi kelimemden eminim ama biri fena blöf yapıyor!',
  'Dikkatli oy verelim, yanlış kişiyi elersek köstebek kazanabilir.',
];

export interface PracticeMoleMatch {
  room: MoleRoomRecord;
  players: MoleRoomPlayerRecord[];
  roles: Record<string, MoleMyRoleRecord>;
  secretWord: string;
  closeWord: string;
  moleIds: string[];
  votes: Record<string, string>; // current stage voterId -> targetId
  messages: MoleChatMessage[];
  humanId: string;
  humanName: string;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function createPracticeMoleMatch(
  human: { id: string; username: string; display_name: string; avatar_url: string | null },
  settings: MoleRoomSettings,
  usedWordIds: string[] = []
): Promise<PracticeMoleMatch> {
  const totalPlayers = Math.max(3, Math.min(10, settings.maxPlayers));
  const bots = BOT_PROFILES.slice(0, totalPlayers - 1);
  const nowIso = new Date().toISOString();
  const roomId = `practice-mole-${Date.now()}`;

  const wordEntry = await pickWordFromLocalBank(settings.categoryIds, usedWordIds);
  const allUsers = [human, ...bots];
  const actualMoleCount = settings.moleCount === 2 && totalPlayers >= 5 ? 2 : 1;
  const shuffledIds = shuffleArray(allUsers.map((u) => u.id));
  const moleIds = shuffledIds.slice(0, actualMoleCount);

  const players: MoleRoomPlayerRecord[] = allUsers.map((u, idx) => ({
    room_id: roomId,
    user_id: u.id,
    seat_index: idx,
    status: 'joined',
    is_ready: true,
    is_alive: true,
    has_voted: false,
    score: 0,
    last_delta: 0,
    eliminated_round: null,
    last_seen_at: nowIso,
    joined_at: nowIso,
    profile: u,
  }));

  const roles: Record<string, MoleMyRoleRecord> = {};
  for (const u of allUsers) {
    const isMole = moleIds.includes(u.id);
    const shownWord = isMole
      ? settings.gameMode === 'close_word'
        ? wordEntry.closeWord
        : null
      : wordEntry.word;

    roles[u.id] = {
      room_id: roomId,
      user_id: u.id,
      is_mole: isMole,
      shown_word: shownWord,
      category_id: wordEntry.categoryId,
      word_id: wordEntry.id,
      updated_at: nowIso,
    };
  }

  const room: MoleRoomRecord = {
    id: roomId,
    room_code: 'PRATIK',
    host_id: human.id,
    status: 'playing',
    phase: 'role_reveal',
    game_mode: settings.gameMode,
    max_players: totalPlayers,
    mole_count: actualMoleCount as 1 | 2,
    visibility: 'private',
    category_ids: settings.categoryIds,
    clue_seconds: settings.clueSeconds,
    discussion_seconds: settings.discussionSeconds,
    voting_seconds: settings.votingSeconds,
    max_rounds: settings.maxRounds,
    current_round: 1,
    active_category_id: wordEntry.categoryId,
    speaker_order: [],
    speaker_index: 0,
    current_speaker_id: null,
    clues_json: [],
    runoff_candidate_ids: [],
    vote_history_json: [],
    caught_mole_id: null,
    caught_mole_guess: null,
    caught_mole_guess_correct: null,
    last_eliminated_id: null,
    last_eliminated_was_mole: null,
    phase_started_at: nowIso,
    phase_ends_at: new Date(Date.now() + 7000).toISOString(),
    winner_team: null,
    win_reason: null,
    revealed_secret_word: null,
    revealed_close_word: null,
    revealed_mole_ids: [],
    used_word_ids: [...usedWordIds, wordEntry.id],
    created_at: nowIso,
    updated_at: nowIso,
    finished_at: null,
  };

  const messages: MoleChatMessage[] = [
    {
      id: `sys-${Date.now()}`,
      room_id: roomId,
      sender_id: null,
      sender_name: 'Sistem',
      body: `🎭 Pratik maçı başladı! ${totalPlayers} oyuncu, ${actualMoleCount} Köstebek. Mod: ${
        settings.gameMode === 'classic' ? 'Klasik Köstebek' : 'Yakın Kelimeli'
      }.`,
      kind: 'system',
      created_at: nowIso,
    },
  ];

  return {
    room,
    players,
    roles,
    secretWord: wordEntry.word,
    closeWord: wordEntry.closeWord,
    moleIds,
    votes: {},
    messages,
    humanId: human.id,
    humanName: human.display_name || human.username,
  };
}

export function beginPracticeClueRound(match: PracticeMoleMatch, roundNumber: number): PracticeMoleMatch {
  const aliveIds = shuffleArray(match.players.filter((p) => p.is_alive).map((p) => p.user_id));
  const nowIso = new Date().toISOString();
  return {
    ...match,
    votes: {},
    players: match.players.map((p) => ({ ...p, has_voted: false })),
    room: {
      ...match.room,
      current_round: roundNumber,
      phase: 'clue',
      speaker_order: aliveIds,
      speaker_index: 0,
      current_speaker_id: aliveIds[0] || null,
      runoff_candidate_ids: [],
      caught_mole_id: null,
      phase_started_at: nowIso,
      phase_ends_at: new Date(Date.now() + match.room.clue_seconds * 1000).toISOString(),
      updated_at: nowIso,
    },
    messages: [
      ...match.messages,
      {
        id: `sys-r${roundNumber}-${Date.now()}`,
        room_id: match.room.id,
        sender_id: null,
        sender_name: 'Sistem',
        body: `🗣️ ${roundNumber}. Tur başladı! Her oyuncu sırayla ipucu verecek.`,
        kind: 'system',
        created_at: nowIso,
      },
    ],
  };
}

export function generateBotClue(match: PracticeMoleMatch, botId: string): string {
  const role = match.roles[botId];
  const used = new Set(match.room.clues_json.map((c) => normalizeTurkishMoleText(c.text)));
  const catId = match.room.active_category_id || 'default';

  if (role?.is_mole && match.room.game_mode === 'classic') {
    const fresh = MOLE_VAGUE_CLUES.filter((c) => !used.has(normalizeTurkishMoleText(c)));
    const pool = fresh.length > 0 ? fresh : MOLE_VAGUE_CLUES;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // Yakın kelimeli modda köstebek kendi yakın kelimesine uygun biraz farklı ipucu verir
  if (role?.is_mole && match.room.game_mode === 'close_word') {
    const closeHints = [
      'Bence biraz daha farklı bir versiyonu gibi düşünülüyor.',
      'Benzerleriyle sık karıştırılabiliyor ama tadı/havası ayrı.',
      'Genellikle ilk akla gelen alternatiflerden biridir.',
      'Kendi türü içinde çok meşhur ve sık tercih edilir.',
    ];
    const fresh = closeHints.filter((c) => !used.has(normalizeTurkishMoleText(c)));
    const pool = fresh.length > 0 ? fresh : closeHints;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const catPool = CIVILIAN_CLUE_TEMPLATES[catId] || CIVILIAN_CLUE_TEMPLATES.default;
  const combined = [...catPool, ...CIVILIAN_CLUE_TEMPLATES.default];
  const fresh = combined.filter((c) => !used.has(normalizeTurkishMoleText(c)));
  const pool = fresh.length > 0 ? fresh : combined;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function submitPracticeClue(match: PracticeMoleMatch, userId: string, clueText: string): PracticeMoleMatch {
  const player = match.players.find((p) => p.user_id === userId);
  const name = player?.profile?.display_name || player?.profile?.username || 'Oyuncu';
  const nowIso = new Date().toISOString();

  const newEntry: MoleClueEntry = {
    round: match.room.current_round,
    userId,
    name,
    avatarUrl: player?.profile?.avatar_url || null,
    text: clueText.trim(),
    createdAt: nowIso,
  };

  const nextClues = [...match.room.clues_json, newEntry];
  const nextMessages: MoleChatMessage[] = [
    ...match.messages,
    {
      id: `clue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      room_id: match.room.id,
      sender_id: userId,
      sender_name: name,
      body: clueText.trim(),
      kind: 'clue',
      created_at: nowIso,
    },
  ];

  const nextIndex = match.room.speaker_index + 1;
  if (nextIndex < match.room.speaker_order.length) {
    return {
      ...match,
      messages: nextMessages,
      room: {
        ...match.room,
        clues_json: nextClues,
        speaker_index: nextIndex,
        current_speaker_id: match.room.speaker_order[nextIndex],
        phase_started_at: nowIso,
        phase_ends_at: new Date(Date.now() + match.room.clue_seconds * 1000).toISOString(),
        updated_at: nowIso,
      },
    };
  }

  // Tartışmaya geç ve 1-2 bot yorumu ekle
  const aliveBots = match.players.filter((p) => p.is_alive && p.user_id !== match.humanId);
  const sampleBot = aliveBots[Math.floor(Math.random() * aliveBots.length)];
  const botComment: MoleChatMessage[] = sampleBot
    ? [
        {
          id: `disc-bot-${Date.now()}`,
          room_id: match.room.id,
          sender_id: sampleBot.user_id,
          sender_name: sampleBot.profile?.display_name || 'Oyuncu',
          body: DISCUSSION_BOT_LINES[Math.floor(Math.random() * DISCUSSION_BOT_LINES.length)],
          kind: 'chat',
          created_at: nowIso,
        },
      ]
    : [];

  return {
    ...match,
    messages: [
      ...nextMessages,
      {
        id: `sys-disc-${Date.now()}`,
        room_id: match.room.id,
        sender_id: null,
        sender_name: 'Sistem',
        body: '💬 Tüm ipuçları tamamlandı! Tartışma başladı — şüphelendiğiniz kişiyi konuşun.',
        kind: 'system',
        created_at: nowIso,
      },
      ...botComment,
    ],
    room: {
      ...match.room,
      clues_json: nextClues,
      phase: 'discussion',
      current_speaker_id: null,
      phase_started_at: nowIso,
      phase_ends_at: new Date(Date.now() + match.room.discussion_seconds * 1000).toISOString(),
      updated_at: nowIso,
    },
  };
}

export function startPracticeVoting(match: PracticeMoleMatch): PracticeMoleMatch {
  const nowIso = new Date().toISOString();
  return {
    ...match,
    votes: {},
    players: match.players.map((p) => ({ ...p, has_voted: false })),
    room: {
      ...match.room,
      phase: 'voting',
      runoff_candidate_ids: [],
      phase_started_at: nowIso,
      phase_ends_at: new Date(Date.now() + match.room.voting_seconds * 1000).toISOString(),
      updated_at: nowIso,
    },
    messages: [
      ...match.messages,
      {
        id: `sys-vote-${Date.now()}`,
        room_id: match.room.id,
        sender_id: null,
        sender_name: 'Sistem',
        body: '🗳️ Oylama başladı! Herkes gizli olarak şüphelendiği oyuncuyu seçiyor.',
        kind: 'system',
        created_at: nowIso,
      },
    ],
  };
}

export function finishPracticeMatch(
  match: PracticeMoleMatch,
  winnerTeam: MoleWinningTeam,
  winReason: string,
  finalGuessWinnerId?: string
): PracticeMoleMatch {
  const nowIso = new Date().toISOString();
  const updatedPlayers = match.players.map((p) => {
    const isMole = match.moleIds.includes(p.user_id);
    let delta = 0;
    if (winnerTeam === 'civilians' && !isMole) {
      delta = p.is_alive ? 100 : 65;
    } else if (winnerTeam === 'mole' && isMole) {
      delta = finalGuessWinnerId === p.user_id ? 150 : 120;
    }
    return {
      ...p,
      score: p.score + delta,
      last_delta: delta,
    };
  });

  return {
    ...match,
    players: updatedPlayers,
    room: {
      ...match.room,
      status: 'finished',
      phase: 'finished',
      winner_team: winnerTeam,
      win_reason: winReason,
      revealed_secret_word: match.secretWord,
      revealed_close_word: match.room.game_mode === 'close_word' ? match.closeWord : null,
      revealed_mole_ids: match.moleIds,
      current_speaker_id: null,
      phase_ends_at: null,
      finished_at: nowIso,
      updated_at: nowIso,
    },
    messages: [
      ...match.messages,
      {
        id: `sys-end-${Date.now()}`,
        room_id: match.room.id,
        sender_id: null,
        sender_name: 'Sistem',
        body:
          winnerTeam === 'civilians'
            ? `🎉 Normal oyuncular kazandı! Gizli kelime: ${match.secretWord}`
            : `🕵️ Köstebek kazandı! Gizli kelime: ${match.secretWord}`,
        kind: 'system',
        created_at: nowIso,
      },
    ],
  };
}

export function castPracticeVoteAndFinalize(match: PracticeMoleMatch, humanTargetId: string | null): PracticeMoleMatch {
  const nowIso = new Date().toISOString();
  const stage: 1 | 2 = match.room.phase === 'runoff_voting' ? 2 : 1;
  const alivePlayers = match.players.filter((p) => p.is_alive);
  const validTargets =
    stage === 2
      ? alivePlayers.filter((p) => match.room.runoff_candidate_ids.includes(p.user_id))
      : alivePlayers;

  const votes: Record<string, string> = { ...match.votes };

  if (humanTargetId && alivePlayers.some((p) => p.user_id === match.humanId)) {
    votes[match.humanId] = humanTargetId;
  }

  // Botlar mantıklı oy kullanır (normal botlar %60 köstebeğe yönelir, köstebek bot normal oyuncuya oy verir)
  for (const bot of alivePlayers) {
    if (bot.user_id === match.humanId || votes[bot.user_id]) continue;
    const options = validTargets.filter((t) => t.user_id !== bot.user_id);
    if (options.length === 0) continue;

    const botIsMole = match.moleIds.includes(bot.user_id);
    if (botIsMole) {
      const civs = options.filter((o) => !match.moleIds.includes(o.user_id));
      const pool = civs.length > 0 ? civs : options;
      votes[bot.user_id] = pool[Math.floor(Math.random() * pool.length)].user_id;
    } else {
      const molesInOptions = options.filter((o) => match.moleIds.includes(o.user_id));
      if (molesInOptions.length > 0 && Math.random() < 0.55) {
        votes[bot.user_id] = molesInOptions[Math.floor(Math.random() * molesInOptions.length)].user_id;
      } else {
        votes[bot.user_id] = options[Math.floor(Math.random() * options.length)].user_id;
      }
    }
  }

  // Oyları say
  const tallyMap = new Map<string, string[]>();
  for (const [voterId, targetId] of Object.entries(votes)) {
    const arr = tallyMap.get(targetId) || [];
    arr.push(voterId);
    tallyMap.set(targetId, arr);
  }

  const tally: MoleVoteTallyItem[] = Array.from(tallyMap.entries())
    .map(([targetId, voters]) => ({ targetId, count: voters.length, voters }))
    .sort((a, b) => b.count - a.count);

  const maxVotes = tally[0]?.count || 0;
  const topTargets = tally.filter((t) => t.count === maxVotes && maxVotes > 0).map((t) => t.targetId);

  // Eşitlik + 2. tur -> kimse elenmez
  if (maxVotes === 0 || (topTargets.length > 1 && stage === 2)) {
    const entry: MoleVoteHistoryEntry = {
      round: match.room.current_round,
      stage,
      outcome: 'tie_no_elimination',
      tally,
    };
    const updated: PracticeMoleMatch = {
      ...match,
      votes: {},
      room: {
        ...match.room,
        vote_history_json: [...match.room.vote_history_json, entry],
        runoff_candidate_ids: [],
        last_eliminated_id: null,
        last_eliminated_was_mole: null,
      },
      messages: [
        ...match.messages,
        {
          id: `sys-tie2-${Date.now()}`,
          room_id: match.room.id,
          sender_id: null,
          sender_name: 'Sistem',
          body: '⚖️ İkinci oylamada da eşitlik çıktı! Kimse elenmedi.',
          kind: 'system',
          created_at: nowIso,
        },
      ],
    };

    if (match.room.current_round >= match.room.max_rounds) {
      return finishPracticeMatch(updated, 'mole', 'Tüm turlar sona erdi ve köstebek yakalanamadı!');
    }
    return beginPracticeClueRound(updated, match.room.current_round + 1);
  }

  // İlk oylamada eşitlik -> 2. oylama (runoff)
  if (topTargets.length > 1 && stage === 1) {
    const entry: MoleVoteHistoryEntry = {
      round: match.room.current_round,
      stage: 1,
      outcome: 'runoff_triggered',
      tiedIds: topTargets,
      tally,
    };
    return {
      ...match,
      votes: {},
      players: match.players.map((p) => ({ ...p, has_voted: false })),
      room: {
        ...match.room,
        phase: 'runoff_voting',
        runoff_candidate_ids: topTargets,
        vote_history_json: [...match.room.vote_history_json, entry],
        phase_started_at: nowIso,
        phase_ends_at: new Date(Date.now() + Math.max(20, match.room.voting_seconds - 10) * 1000).toISOString(),
        updated_at: nowIso,
      },
      messages: [
        ...match.messages,
        {
          id: `sys-runoff-${Date.now()}`,
          room_id: match.room.id,
          sender_id: null,
          sender_name: 'Sistem',
          body: '⚖️ Oylamada eşitlik çıktı! Sadece eşit oy alan oyuncular arasında ikinci oylama başlıyor.',
          kind: 'system',
          created_at: nowIso,
        },
      ],
    };
  }

  // Tek kişi en fazla oyu aldı -> Elenir!
  const eliminatedId = topTargets[0];
  const wasMole = match.moleIds.includes(eliminatedId);
  const updatedPlayers = match.players.map((p) =>
    p.user_id === eliminatedId ? { ...p, is_alive: false, eliminated_round: match.room.current_round } : p
  );

  const entry: MoleVoteHistoryEntry = {
    round: match.room.current_round,
    stage,
    outcome: wasMole ? 'mole_caught' : 'civilian_eliminated',
    eliminatedId,
    wasMole,
    tally,
  };

  const baseUpdated: PracticeMoleMatch = {
    ...match,
    votes: {},
    players: updatedPlayers,
    room: {
      ...match.room,
      vote_history_json: [...match.room.vote_history_json, entry],
      last_eliminated_id: eliminatedId,
      last_eliminated_was_mole: wasMole,
      runoff_candidate_ids: [],
    },
  };

  if (wasMole) {
    return {
      ...baseUpdated,
      room: {
        ...baseUpdated.room,
        phase: 'mole_final_guess',
        caught_mole_id: eliminatedId,
        caught_mole_guess: null,
        caught_mole_guess_correct: null,
        phase_started_at: nowIso,
        phase_ends_at: new Date(Date.now() + 25000).toISOString(),
        updated_at: nowIso,
      },
      messages: [
        ...baseUpdated.messages,
        {
          id: `sys-caught-${Date.now()}`,
          room_id: match.room.id,
          sender_id: null,
          sender_name: 'Sistem',
          body: '🚨 KÖSTEBEK YAKALANDI! Son bir gizli kelime tahmin hakkı kullanılacak...',
          kind: 'system',
          created_at: nowIso,
        },
      ],
    };
  }

  const aliveMoles = updatedPlayers.filter((p) => p.is_alive && match.moleIds.includes(p.user_id)).length;
  const aliveCivs = updatedPlayers.filter((p) => p.is_alive && !match.moleIds.includes(p.user_id)).length;

  if (aliveMoles >= aliveCivs) {
    return finishPracticeMatch(baseUpdated, 'mole', 'Normal oyuncu elendi ve köstebekler sayıca eşitliğe ulaştı!');
  }

  if (match.room.current_round >= match.room.max_rounds) {
    return finishPracticeMatch(baseUpdated, 'mole', 'Tüm turlar sona erdi ve köstebek gizlenmeyi başardı!');
  }

  return beginPracticeClueRound(
    {
      ...baseUpdated,
      messages: [
        ...baseUpdated.messages,
        {
          id: `sys-wrong-${Date.now()}`,
          room_id: match.room.id,
          sender_id: null,
          sender_name: 'Sistem',
          body: '😬 Elenen oyuncu normal oyuncuydu! Köstebek hâlâ aramızda, yeni tur başlıyor...',
          kind: 'system',
          created_at: nowIso,
        },
      ],
    },
    match.room.current_round + 1
  );
}

export function resolvePracticeFinalGuess(match: PracticeMoleMatch, guess: string): PracticeMoleMatch {
  const correct = evaluateMoleFinalGuess(guess, match.secretWord);
  const caughtId = match.room.caught_mole_id || '';
  const updated: PracticeMoleMatch = {
    ...match,
    room: {
      ...match.room,
      caught_mole_guess: guess.trim(),
      caught_mole_guess_correct: correct,
    },
  };

  if (correct) {
    return finishPracticeMatch(updated, 'mole', 'Köstebek son tahmin hakkıyla gizli kelimeyi doğru bildi!', caughtId);
  }

  const remainingAliveMoles = match.players.filter(
    (p) => p.is_alive && match.moleIds.includes(p.user_id)
  ).length;

  if (remainingAliveMoles === 0) {
    return finishPracticeMatch(updated, 'civilians', 'Köstebek yakalandı ve son tahminini yanlış yaptı!');
  }

  return beginPracticeClueRound(updated, match.room.current_round + 1);
}
