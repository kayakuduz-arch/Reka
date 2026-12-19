/**
 * Reka Adam Asmaca 3D — Kapsamlı Kural, Bağımsız Yarış ve 60.000 Kelime Havuzu Doğrulama Testleri
 */
import assert from 'node:assert/strict';
import {
  applyIndependentHint,
  applyIndependentLetterGuess,
  buildMaskedChars,
  computeHangmanRoundPoints,
  createHangmanRoundState,
  normalizeTurkishLetter,
  pickBotHangmanLetter,
  TURKISH_ALPHABET_SET,
  TURKISH_KEYBOARD_ROWS,
} from '../src/games/hangman/hangmanEngine';
import {
  HANGMAN_TOPICS,
  loadTopicWords,
  pickRandomWordForTopic,
  WORDS_PER_TOPIC,
} from '../src/games/hangman/topics';
import { HANGMAN_MAX_HEARTS, HANGMAN_MAX_HINTS_PER_ROUND } from '../src/games/hangman/types';

const VALID_TR_RE = /^[ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ]+(?: [ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ]+)*$/;

async function runTests() {
  const results: string[] = [];

  // TEST 1: 20 Konu × 3.000 = 60.000 Benzersiz Türkçe Kelime Doğrulaması
  {
    assert.equal(HANGMAN_TOPICS.length, 20, 'Tam olarak 20 konu olmalı');
    assert.equal(WORDS_PER_TOPIC, 3000, 'Her konuda 3.000 kelime tanımlı olmalı');
    assert.equal(TURKISH_ALPHABET_SET.size, 29, 'Türk alfabesi 29 harfli olmalı');
    assert.equal(TURKISH_KEYBOARD_ROWS.flat().length, 29);

    const globalWords = new Set<string>();
    for (const topic of HANGMAN_TOPICS) {
      const words = await loadTopicWords(topic.id);
      assert.equal(
        words.length,
        3000,
        `${topic.id} konusunda tam 3.000 kelime olmalı, bulunan: ${words.length}`
      );
      const localSet = new Set<string>();
      for (const w of words) {
        assert.ok(VALID_TR_RE.test(w), `Geçersiz Türkçe karakter veya biçim (${topic.id}): "${w}"`);
        assert.ok(w.length >= 3 && w.length <= 22, `Uygunsuz kelime uzunluğu (${topic.id}): "${w}"`);
        assert.equal(localSet.has(w), false, `Konu içi yinelenen kelime (${topic.id}): "${w}"`);
        assert.equal(globalWords.has(w), false, `Konular arası yinelenen kelime (${topic.id}): "${w}"`);
        localSet.add(w);
        globalWords.add(w);
      }
    }
    assert.equal(globalWords.size, 60000, 'Toplam 60.000 benzersiz Türkçe kelime olmalı');
    results.push('1. 20 konu × 3.000 = 60.000 benzersiz Türkçe kelime ve alfabe doğrulaması: BAŞARILI');
  }

  // TEST 2: Rastgele kelime seçimi & tekrar engeli
  {
    const seen = new Set<string>();
    for (let i = 0; i < 40; i += 1) {
      const picked = await pickRandomWordForTopic('hayvanlar', seen);
      assert.equal(seen.has(picked.word), false);
      seen.add(picked.word);
    }
    assert.equal(seen.size, 40);
    results.push('2. Rastgele kelime seçimi ve tekrar engelleme: BAŞARILI');
  }

  // TEST 3: Bağımsız harf açılımı (Oyuncu 1 'A' deyince YALNIZCA Oyuncu 1'de açılır!)
  {
    let state = createHangmanRoundState({
      roundNumber: 1,
      topicId: 'hayvanlar',
      secretWord: 'ANKA KUŞU',
      playerIds: ['p1', 'p2', 'p3'],
    });

    const r1 = applyIndependentLetterGuess(state, 'p1', 'a');
    assert.equal(r1.accepted, true);
    assert.equal(r1.isHit, true);
    assert.equal(r1.occurrences, 2);
    state = r1.nextState;

    // P1'de A açıldı
    assert.deepEqual(state.boards.p1.correctLetters, ['A']);
    assert.equal(state.boards.p1.revealedCount, 2);
    assert.deepEqual(buildMaskedChars(state.secretWord, state.boards.p1.correctLetters), [
      'A',
      '_',
      '_',
      'A',
      ' ',
      '_',
      '_',
      '_',
      '_',
    ]);

    // P2 ve P3'te HİÇBİR harf açılmamış olmalı!
    assert.deepEqual(state.boards.p2.correctLetters, []);
    assert.deepEqual(state.boards.p2.guessedLetters, []);
    assert.equal(state.boards.p2.revealedCount, 0);
    assert.deepEqual(state.boards.p3.correctLetters, []);
    assert.equal(state.boards.p3.revealedCount, 0);

    // Aynı harf tekrar denenemez
    const dup = applyIndependentLetterGuess(state, 'p1', 'A');
    assert.equal(dup.accepted, false);

    results.push('3. Bağımsız tahta kuralı (A harfi yalnızca söyleyen oyuncuda açılır): BAŞARILI');
  }

  // TEST 4: Her oyuncunun 5 kalp hakkı & 5 hatada yalnızca o oyuncunun elenmesi
  {
    let state = createHangmanRoundState({
      roundNumber: 1,
      topicId: 'hayvanlar',
      secretWord: 'ASLAN',
      playerIds: ['p1', 'p2'],
    });

    assert.equal(state.boards.p1.heartsLeft, HANGMAN_MAX_HEARTS);
    assert.equal(state.boards.p2.heartsLeft, HANGMAN_MAX_HEARTS);

    const wrongLetters = ['B', 'C', 'Ç', 'D', 'E'];
    wrongLetters.forEach((wl, idx) => {
      const res = applyIndependentLetterGuess(state, 'p1', wl);
      assert.equal(res.accepted, true);
      assert.equal(res.isHit, false);
      assert.equal(res.actorBoard.mistakes, idx + 1);
      assert.equal(res.actorBoard.heartsLeft, 5 - (idx + 1));
      state = res.nextState;
    });

    // P1 elendi (0 kalp), ama P2 hâlâ 5 kalple aktif ve tur devam ediyor!
    assert.equal(state.boards.p1.eliminated, true);
    assert.equal(state.boards.p2.heartsLeft, 5);
    assert.equal(state.boards.p2.eliminated, false);
    assert.equal(state.status, 'active');

    // Elenen P1 artık tahmin yapamaz
    const afterElim = applyIndependentLetterGuess(state, 'p1', 'A');
    assert.equal(afterElim.accepted, false);

    results.push('4. 5 kalp hakkı ve 5 hatada bağımsız elenme kuralı: BAŞARILI');
  }

  // TEST 5: İlk bitiren kazanır + sonraki tahminler kilitlenir
  {
    let state = createHangmanRoundState({
      roundNumber: 1,
      topicId: 'ulkeler_sehirler',
      secretWord: 'İZMİR',
      playerIds: ['p1', 'p2', 'p3'],
    });

    // Türkçe İ / I normalizasyon testi
    assert.equal(normalizeTurkishLetter('i'), 'İ');
    assert.equal(normalizeTurkishLetter('ı'), 'I');

    // P1 sadece İ açar
    state = applyIndependentLetterGuess(state, 'p1', 'i').nextState;
    assert.equal(state.boards.p1.revealedCount, 2);

    // P2 tüm harfleri sırayla ilk bitiren olur
    for (const ch of ['İ', 'Z', 'M', 'R']) {
      const res = applyIndependentLetterGuess(state, 'p2', ch);
      state = res.nextState;
    }

    assert.equal(state.status, 'won');
    assert.equal(state.winnerId, 'p2');
    assert.equal(state.boards.p2.solved, true);
    assert.equal(state.boards.p1.solved, false);

    // Tur bittiği için P1'in sonraki tahmini reddedilmeli
    const lateGuess = applyIndependentLetterGuess(state, 'p1', 'Z');
    assert.equal(lateGuess.accepted, false);

    const winPts = computeHangmanRoundPoints(state.boards.p2, true, 12);
    const otherPts = computeHangmanRoundPoints(state.boards.p1, false, 12);
    assert.ok(winPts >= 200, `Kazanan puanı yeterli olmalı: ${winPts}`);
    assert.equal(otherPts, 10);

    results.push('5. İlk bitiren kazanır, Türkçe İ/I normalizasyonu ve puanlama: BAŞARILI');
  }

  // TEST 6: Bağımsız İpucu (max 2) + Bot zekası + Herkes elenirse tur bitişi
  {
    let state = createHangmanRoundState({
      roundNumber: 2,
      topicId: 'uzay_astronomi',
      secretWord: 'MARS',
      playerIds: ['p1', 'bot1'],
    });

    const h1 = applyIndependentHint(state, 'p1');
    assert.equal(h1.accepted, true);
    assert.equal(h1.actorBoard.hintsUsed, 1);
    assert.equal(h1.nextState.boards.bot1.revealedCount, 0, 'İpucu yalnızca isteyen oyuncuda açılmalı');
    state = h1.nextState;

    const h2 = applyIndependentHint(state, 'p1');
    assert.equal(h2.accepted, true);
    assert.equal(h2.actorBoard.hintsUsed, HANGMAN_MAX_HINTS_PER_ROUND);
    state = h2.nextState;

    // 3. ipucu engellenmeli
    const h3 = applyIndependentHint(state, 'p1');
    assert.equal(h3.accepted, false);

    // Bot geçerli bir harf seçmeli
    const botPick = pickBotHangmanLetter(state, 'bot1', 'usta');
    assert.ok(botPick && TURKISH_ALPHABET_SET.has(botPick));

    // Herkes elenme testi
    let elimState = createHangmanRoundState({
      roundNumber: 3,
      topicId: 'hayvanlar',
      secretWord: 'FİL',
      playerIds: ['a', 'b'],
    });
    for (const ch of ['A', 'B', 'C', 'D', 'E']) {
      elimState = applyIndependentLetterGuess(elimState, 'a', ch).nextState;
      elimState = applyIndependentLetterGuess(elimState, 'b', ch).nextState;
    }
    assert.equal(elimState.status, 'all_eliminated');
    assert.equal(elimState.winnerId, null);

    results.push('6. Bağımsız ipucu sınırı, bot tahmini ve toplu elenme durumu: BAŞARILI');
  }

  console.log('\n=== REKA ADAM ASMACA 3D OTOMATİK TEST SONUÇLARI ===');
  for (const line of results) {
    console.log('✓', line);
  }
  console.log(`\nToplam ${results.length}/6 senaryo (60.000 kelime dahil) hatasız geçti! ✅\n`);
}

runTests().catch((err) => {
  console.error('TEST HATASI:', err);
  process.exit(1);
});
