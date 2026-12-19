export type WhoAmIAgeGroup = 'child' | 'teen' | 'adult' | 'elder';
export type WhoAmIFaceShape = 'round' | 'oval' | 'angular';
export type WhoAmIHairLength = 'bald' | 'short' | 'medium' | 'long';
export type WhoAmIHairStyle = 'straight' | 'curly' | 'wavy' | 'spiky' | 'ponytail' | 'bun';
export type WhoAmIHairColor =
  | 'black'
  | 'brown'
  | 'blonde'
  | 'red'
  | 'white'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'green';

export type WhoAmIEyeColor = 'brown' | 'blue' | 'green' | 'amber';
export type WhoAmIEyewear = 'none' | 'glasses' | 'sunglasses';
export type WhoAmIHeadwear =
  | 'none'
  | 'hat'
  | 'beanie'
  | 'cap'
  | 'crown'
  | 'hood'
  | 'headband';

export type WhoAmIOutfitColor =
  | 'red'
  | 'blue'
  | 'green'
  | 'yellow'
  | 'purple'
  | 'navy'
  | 'white'
  | 'black'
  | 'brown'
  | 'orange';

export type WhoAmIOutfitType =
  | 'casual'
  | 'hoodie'
  | 'jacket'
  | 'uniform'
  | 'formal'
  | 'sport'
  | 'medical'
  | 'student'
  | 'fantasy'
  | 'winter'
  | 'summer';

export type WhoAmIExpression = 'smile' | 'serious' | 'wink' | 'surprised';

export type WhoAmIQuestionCategory =
  | 'age_general'
  | 'hair'
  | 'face'
  | 'accessories'
  | 'outfit'
  | 'other';

export type WhoAmIPhase =
  | 'waiting'
  | 'select_character'
  | 'countdown'
  | 'playing'
  | 'finished'
  | 'cancelled';

export type WhoAmITurnStage = 'ask' | 'answer';

export type WhoAmIWinReason =
  | 'correct_guess'
  | 'opponent_out_of_guesses'
  | 'forfeit'
  | 'timeout';

export const WHOAMI_TOTAL_BOARDS = 30;
export const WHOAMI_CHARACTERS_PER_BOARD = 60;
export const WHOAMI_QUESTIONS_PER_BOARD = 60;
export const WHOAMI_MAX_GUESSES = 2;
export const WHOAMI_QUESTION_SECONDS = 30;
export const WHOAMI_ANSWER_SECONDS = 15;

export interface WhoAmICharacterTraits {
  ageGroup: WhoAmIAgeGroup;
  faceShape: WhoAmIFaceShape;
  skinTone: string;
  hairLength: WhoAmIHairLength;
  hairStyle: WhoAmIHairStyle;
  hairColor: WhoAmIHairColor;
  hasHairHighlight: boolean;
  hasBeard: boolean;
  hasMustache: boolean;
  hasFrecklesOrMark: boolean;
  hasMakeup: boolean;
  hasRosyCheeks: boolean;
  eyeColor: WhoAmIEyeColor;
  eyewear: WhoAmIEyewear;
  headwear: WhoAmIHeadwear;
  hasHeadphones: boolean;
  hasEarrings: boolean;
  hasNeckAccessory: boolean;
  hasHairAccessory: boolean;
  outfitColor: WhoAmIOutfitColor;
  outfitTone: 'dark' | 'light';
  outfitType: WhoAmIOutfitType;
  hasFaceCover: boolean;
  expression: WhoAmIExpression;
  isFantasyLike: boolean;
}

export interface WhoAmICharacter {
  id: number; // 1..60 (tahta içi sabit slot)
  boardId: number; // 1..30
  name: string; // Örn. "Karakter 17" veya benzersiz isim
  labelCode: string; // Örn. "B12-17"
  bgColor: string;
  traits: WhoAmICharacterTraits;
}

export interface WhoAmIBoardTheme {
  id: number; // 1..30
  title: string;
  subtitle: string;
  accentHex: string;
  cardBgPalette: [string, string, string, string];
  roleFlavor:
    | 'city'
    | 'fantasy'
    | 'student'
    | 'sport'
    | 'profession'
    | 'future'
    | 'medieval'
    | 'vacation'
    | 'winter'
    | 'colorful';
}

export interface WhoAmIBoard {
  theme: WhoAmIBoardTheme;
  characters: WhoAmICharacter[]; // Her zaman tam 60 karakter
}

export interface WhoAmIQuestion {
  id: string; // Örn. "q_glasses"
  index: number; // 1..60
  category: WhoAmIQuestionCategory;
  text: string;
  matches: (ch: WhoAmICharacter) => boolean;
}

export interface WhoAmIQuestionRecord {
  id: string;
  turnNumber: number;
  askerId: string;
  questionId: string;
  questionText: string;
  answer: 'yes' | 'no' | null;
  createdAtMs: number;
  answeredAtMs: number | null;
}

export interface WhoAmIPlayerProfile {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isBot: boolean;
}

export interface WhoAmIMatchState {
  matchId: string;
  roomCode: string;
  boardId: number; // 1..30 (Sunucu tarafından rastgele seçilir ve maç boyunca kilitlidir!)
  phase: WhoAmIPhase;
  turnStage: WhoAmITurnStage;
  turnNumber: number;
  player1: WhoAmIPlayerProfile;
  player2: WhoAmIPlayerProfile;
  currentTurnUserId: string;
  p1Selected: boolean;
  p2Selected: boolean;
  p1GuessesLeft: number; // 2..0
  p2GuessesLeft: number; // 2..0
  pendingQuestion: {
    questionId: string;
    questionText: string;
    askerId: string;
    askedAtMs: number;
  } | null;
  turnDeadlineMs: number;
  countdownEndsAtMs: number;
  startedAtMs: number;
  finishedAtMs: number | null;
  winnerId: string | null;
  winReason: WhoAmIWinReason | null;
  // Gizli karakterler — ONLINE modda yalnızca kendi karakterin ve maç sonunda her ikisi doldurulur!
  mySecretCharacterId: number | null;
  revealedP1CharacterId: number | null;
  revealedP2CharacterId: number | null;
  history: WhoAmIQuestionRecord[];
  lastGuessNotice: {
    guesserId: string;
    characterId: number;
    correct: boolean;
    remainingGuesses: number;
    atMs: number;
  } | null;
}

export interface WhoAmILifetimeStats {
  user_id: string;
  wins: number;
  losses: number;
  total_matches: number;
  correct_guesses: number;
  questions_asked: number;
  win_streak: number;
  best_streak: number;
  updated_at: string;
}

export interface WhoAmIMatchHistoryItem {
  id: string;
  match_id: string;
  board_id: number;
  player1_id: string;
  player2_id: string;
  winner_id: string | null;
  win_reason: WhoAmIWinReason | null;
  questions_count: number;
  duration_seconds: number;
  played_at: string;
  opponent?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  };
}
