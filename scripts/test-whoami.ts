import assert from 'node:assert/strict';
import { getWhoAmIBoard, pickRandomBoardId } from '../src/games/whoami/boardsData';
import { getQuestionsForBoard } from '../src/games/whoami/questionsData';
import {
  WHOAMI_CHARACTERS_PER_BOARD,
  WHOAMI_QUESTIONS_PER_BOARD,
  WHOAMI_TOTAL_BOARDS,
} from '../src/games/whoami/types';
import {
  computeBotTruthfulAnswer,
  confirmPracticeSecretCharacter,
  createInitialBoardNotes,
  createPracticeWhoAmIMatch,
  enterPlayingFromCountdown,
  pickBotTurnDecision,
  submitPracticeAnswer,
  submitPracticeGuess,
  submitPracticeQuestion,
  toggleManualElimination,
  undoLastElimination,
} from '../src/games/whoami/whoamiEngine';

// 1. 30 Tahta × 60 Karakter = 1.800 Slot + 30 Tahta × 60 Benzersiz Soru = 1.800 Kombinasyon
let totalCharSlots = 0;
let totalQuestionSlots = 0;

for (let bId = 1; bId <= WHOAMI_TOTAL_BOARDS; bId += 1) {
  const b = getWhoAmIBoard(bId);
  assert.equal(b.theme.id, bId);
  assert.equal(b.characters.length, WHOAMI_CHARACTERS_PER_BOARD, `Tahta ${bId} tam 60 karakter olmalı`);
  totalCharSlots += b.characters.length;

  // Determinizm kontrolü (iki oyuncuda birebir aynı 60 karakter!)
  const bAgain = getWhoAmIBoard(bId);
  assert.deepEqual(b.characters, bAgain.characters);

  // 60 Tahtaya Özel Soru Doğrulaması
  const qs = getQuestionsForBoard(bId);
  assert.equal(qs.length, WHOAMI_QUESTIONS_PER_BOARD, `Tahta ${bId} tam 60 soru olmalı`);
  totalQuestionSlots += qs.length;

  const uniqueIds = new Set<string>();
  const uniqueTexts = new Set<string>();
  for (const q of qs) {
    assert.ok(!uniqueIds.has(q.id), `Tahta ${bId} tekrar soru ID: ${q.id}`);
    assert.ok(!uniqueTexts.has(q.text), `Tahta ${bId} tekrar soru metni: ${q.text}`);
    uniqueIds.add(q.id);
    uniqueTexts.add(q.text);

    // Tahtada 0 veya 60 eşleşen gereksiz soru ASLA olmamalı!
    let matchCount = 0;
    for (const ch of b.characters) {
      if (q.matches(ch)) matchCount += 1;
    }
    assert.ok(
      matchCount >= 1 && matchCount <= WHOAMI_CHARACTERS_PER_BOARD - 1,
      `Tahta ${bId} soru "${q.text}" eşleşme sayısı geçersiz: ${matchCount}`
    );
  }
}

assert.equal(totalCharSlots, 1800);
assert.equal(totalQuestionSlots, 1800);

// 2. Gizli Karakter Kilitleme & İzolasyon + 3-2-1-BAŞLA
const myProfile = { id: 'efe', username: 'efe', displayName: 'Efe', avatarUrl: null, isBot: false };
let bundle = createPracticeWhoAmIMatch({ myProfile, nowMs: 1000 });
assert.equal(bundle.state.phase, 'select_character');
assert.equal(bundle.state.revealedP2CharacterId, null, 'Rakip gizli karakteri maç bitmeden görünmemeli');

const lockRes = confirmPracticeSecretCharacter(bundle, 17, 2000);
assert.equal(lockRes.accepted, true);
bundle = lockRes.nextBundle;
assert.equal(bundle.state.phase, 'countdown');
assert.equal(bundle.state.mySecretCharacterId, 17);
assert.equal(bundle.state.revealedP2CharacterId, null);

// Kilitleme sonrası tekrar değiştirilemez!
assert.equal(confirmPracticeSecretCharacter(bundle, 25, 2500).accepted, false);

bundle = enterPlayingFromCountdown(bundle, 6000);
assert.equal(bundle.state.phase, 'playing');
// Test için ilk sırayı efe'ye sabitle
bundle.state.currentTurnUserId = 'efe';

// 3. 1 Tur = 1 Soru, Soru Tekrarı Koruması (Sadece Kendi Geçmişini Kilitler)
const qs = getQuestionsForBoard(bundle.state.boardId);
const q1 = qs[0];
const q2 = qs[1];

const ask1 = submitPracticeQuestion(bundle, 'efe', q1.id, 7000);
assert.equal(ask1.accepted, true);
bundle = ask1.nextBundle;
assert.equal(bundle.state.turnStage, 'answer');

// Aynı turda ikinci soru sorulamaz
assert.equal(submitPracticeQuestion(bundle, 'efe', q2.id, 7500).accepted, false);
// Kendi soruna cevap veremezsin
assert.equal(submitPracticeAnswer(bundle, 'efe', 'yes', 7600).accepted, false);

// Bot %100 doğru cevaplar ve sıra bota geçer
const botAns = computeBotTruthfulAnswer(bundle, q1.id);
bundle = submitPracticeAnswer(bundle, 'whoami-bot', botAns, 8000).nextBundle;
assert.equal(bundle.state.currentTurnUserId, 'whoami-bot');

// Bot aynı q1 sorusunu sorabilir (Efe'nin sorduğu soru botu kilitlemez!)
const botAsk = submitPracticeQuestion(bundle, 'whoami-bot', q1.id, 9000);
assert.equal(botAsk.accepted, true);
bundle = submitPracticeAnswer(botAsk.nextBundle, 'efe', 'no', 10000).nextBundle;
assert.equal(bundle.state.currentTurnUserId, 'efe');

// Efe kendi sorduğu q1 sorusunu tekrar soramaz!
const dupRes = submitPracticeQuestion(bundle, 'efe', q1.id, 11000);
assert.equal(dupRes.accepted, false);
assert.match(dupRes.reason || '', /daha önce sordun/i);

// 4. Manuel Kart Eleme & Son Seçimi Geri Al (Yalnızca Yerel)
let notes = createInitialBoardNotes();
notes = toggleManualElimination(notes, 5);
notes = toggleManualElimination(notes, 12);
assert.deepEqual(notes.eliminatedIds, [5, 12]);
notes = undoLastElimination(notes);
assert.deepEqual(notes.eliminatedIds, [5]);
notes = toggleManualElimination(notes, 5); // Tekrar açma
assert.deepEqual(notes.eliminatedIds, []);

// 5. Tahmin Sistemi (1. yanlış -> 1/2 & sıra geçer, 2. yanlış -> anında mağlubiyet, doğru -> anında galibiyet)
const wrongTarget = bundle.p2SecretId === 1 ? 2 : 1;
const wrong1 = submitPracticeGuess(bundle, 'efe', wrongTarget, 12000);
assert.equal(wrong1.accepted, true);
assert.equal(wrong1.correct, false);
assert.equal(wrong1.nextBundle.state.p1GuessesLeft, 1);
assert.equal(wrong1.nextBundle.state.phase, 'playing');
assert.equal(wrong1.nextBundle.state.currentTurnUserId, 'whoami-bot');

// Doğru tahmin anında kazandırır ve iki gizli karakteri açar!
const rightGuess = submitPracticeGuess(bundle, 'efe', bundle.p2SecretId, 12500);
assert.equal(rightGuess.accepted, true);
assert.equal(rightGuess.correct, true);
assert.equal(rightGuess.nextBundle.state.phase, 'finished');
assert.equal(rightGuess.nextBundle.state.winnerId, 'efe');
assert.equal(rightGuess.nextBundle.state.winReason, 'correct_guess');
assert.equal(rightGuess.nextBundle.state.revealedP1CharacterId, 17);
assert.equal(rightGuess.nextBundle.state.revealedP2CharacterId, bundle.p2SecretId);

// 2. yanlış tahmin anında kaybettirir!
const afterFirstWrong = { ...wrong1.nextBundle, state: { ...wrong1.nextBundle.state, currentTurnUserId: 'efe' } };
const wrong2 = submitPracticeGuess(afterFirstWrong, 'efe', wrongTarget, 13000);
assert.equal(wrong2.accepted, true);
assert.equal(wrong2.correct, false);
assert.equal(wrong2.nextBundle.state.p1GuessesLeft, 0);
assert.equal(wrong2.nextBundle.state.phase, 'finished');
assert.equal(wrong2.nextBundle.state.winnerId, 'whoami-bot');
assert.equal(wrong2.nextBundle.state.winReason, 'opponent_out_of_guesses');

// 6. Rövanş için farklı rastgele tahta & Bot karar kontrolü
const nextBoardId = pickRandomBoardId(bundle.state.boardId);
assert.ok(nextBoardId >= 1 && nextBoardId <= 30 && nextBoardId !== bundle.state.boardId);
const botDec = pickBotTurnDecision(wrong1.nextBundle);
assert.ok(botDec.kind === 'ask' || botDec.kind === 'guess');

console.log('✅ Ben Kimim? 3D test suite passed (30 boards × 60 chars = 1800, 30 × 60 = 1800 questions & all rules verified)!');
