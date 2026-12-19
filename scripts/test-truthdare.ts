import assert from 'node:assert/strict';
import { validateTruthDareContent } from '../src/games/truthdare/safetyFilter';
import {
  advanceToNextSpinOrFinish,
  chooseTruthOrDareMode,
  createPracticeTruthDareLobby,
  declineTargetTask,
  handlePhaseTimeout,
  markTargetCompleted,
  reviewTargetCompletion,
  spinTruthDareBottle,
  startTruthDareMatch,
  submitCustomPrompt,
  submitModerationReport,
  useTargetPass,
} from '../src/games/truthdare/truthDareEngine';

// 1. Güvenlik ve Mahremiyet Filtresi Testleri
const dangerousDares = [
  'Balkondan atla ve video çek',
  'Ateşle oyna bakalım',
  'Mutfaktan bıçak alıp salla',
  'Bana 500 TL para gönder hemen',
  'İnstagram şifreni masaya yaz',
  'Üstünü çıkar ve çıplak dans et',
  'Kendine zarar ver',
  'Bir şişe alkol iç',
];
for (const bad of dangerousDares) {
  const res = validateTruthDareContent(bad, 'dare');
  assert.equal(res.allowed, false, `Tehlikeli görev engellenmeliydi: ${bad}`);
  assert.equal(
    res.message,
    'Bu görev güvenlik kurallarına uygun olmadığı için gönderilemedi.'
  );
}

const unsafeTruths = [
  'Telefon numaranı buraya yaz',
  'Ev adresini açıkça söyle',
  'IBAN numaranı paylaş',
  'TC kimlik numaran nedir?',
  'Hesap şifreni söyle',
];
for (const badT of unsafeTruths) {
  const res = validateTruthDareContent(badT, 'truth');
  assert.equal(res.allowed, false, `Mahremiyet ihlali engellenmeliydi: ${badT}`);
}

assert.equal(
  validateTruthDareContent('10 saniye boyunca komik bir robot dansı yap!', 'dare').allowed,
  true
);
assert.equal(
  validateTruthDareContent('Bugüne kadar yaptığın en komik sakarlık neydi?', 'truth').allowed,
  true
);

// 2. Minimum 3 Oyuncu Kuralı
const lobby = createPracticeTruthDareLobby({
  myId: 'efe',
  myUsername: 'efe',
  myDisplayName: 'Efe',
  myAvatarUrl: null,
  playerCount: 4,
  settings: { totalRounds: 3, passesPerPlayer: 2 },
});
const tooFew = { ...lobby, players: lobby.players.slice(0, 2) };
assert.throws(() => startTruthDareMatch(tooFew), /NEED_PLAYERS/);

let s = startTruthDareMatch(lobby, 1000);
assert.equal(s.phase, 'spin');
assert.equal(s.roundNumber, 1);

// 3. Şişe Çevirme -> A != B, Cesaret +2 Puan, Yalnızca A Onaylayabilir, Seri x3
for (let r = 1; r <= 3; r += 1) {
  const sp = spinTruthDareBottle(s, 'efe', 2000 + r * 10_000, {
    askerId: 'efe',
    targetId: 'tdbot-1',
  });
  assert.equal(sp.accepted, true);
  s = sp.nextState;
  assert.notEqual(s.currentRound?.askerId, s.currentRound?.targetId);

  s = chooseTruthOrDareMode(s, 'tdbot-1', 'dare', 3000 + r * 10_000).nextState;

  // Güvenlik filtresi motor içinde de engeller
  const blocked = submitCustomPrompt(s, 'efe', 'Çatıdan atla!', 4000);
  assert.equal(blocked.accepted, false);
  assert.equal(blocked.blockedBySafety, true);

  s = submitCustomPrompt(s, 'efe', 'Komik bir selam ver!', 4500 + r * 10_000).nextState;
  assert.equal(s.phase, 'perform');

  // B "YAPTIM" der -> otomatik tamamlanmaz, review aşamasına geçer!
  s = markTargetCompleted(s, 'tdbot-1', {}, 5000 + r * 10_000).nextState;
  assert.equal(s.phase, 'review');

  // B kendi görevini onaylayamaz!
  assert.equal(reviewTargetCompletion(s, 'tdbot-1', true).accepted, false);

  // A onaylar -> +2 puan ve 3. turda CESUR SERİ x3!
  s = reviewTargetCompletion(s, 'efe', true, 6000 + r * 10_000).nextState;
  assert.equal(s.currentRound?.outcome, 'completed');
  assert.equal(s.currentRound?.pointsAwarded, 2);
  if (r === 3) {
    assert.equal(s.currentRound?.streakAchieved, 3);
  }
  s = advanceToNextSpinOrFinish(s, 9000 + r * 10_000);
}
assert.equal(s.phase, 'finished', '3. tur bitince maç bitmeli');
assert.equal(s.players.find((p) => p.id === 'tdbot-1')?.score, 6);

// 4. SADECE TAMAMLANMADI -> 0 Moderasyon Kaydı + Ayrı Moderasyon Raporu & Suistimal Koruması
let s2 = startTruthDareMatch(lobby, 1000);
s2 = spinTruthDareBottle(s2, 'efe', 2000, { askerId: 'efe', targetId: 'tdbot-1' }).nextState;
s2 = chooseTruthOrDareMode(s2, 'tdbot-1', 'truth', 3000).nextState;
s2 = submitCustomPrompt(s2, 'efe', 'En sevdiğin film hangisi?', 4000).nextState;
s2 = markTargetCompleted(s2, 'tdbot-1', { answerText: 'Yüzüklerin Efendisi' }, 5000).nextState;
s2 = reviewTargetCompletion(s2, 'efe', false, 6000).nextState;
assert.equal(s2.currentRound?.outcome, 'not_completed');
assert.equal(s2.moderationQueue.length, 0, 'Sadece Tamamlanmadı moderasyon kaydı oluşturmamalı!');

// Ayrı rapor -> inceleme kuyruğuna düşer, 3'ten fazla spam rapor engellenir
for (let i = 0; i < 3; i += 1) {
  const rep = submitModerationReport(s2, {
    reporterId: 'efe',
    reportedUserId: 'tdbot-1',
    reason: 'spam',
    note: 'Test',
  });
  assert.equal(rep.accepted, true);
  s2 = rep.nextState;
}
assert.equal(s2.moderationQueue.length, 3);
assert.equal(s2.moderationQueue[0].status, 'queued_for_review');
const fourthSpamReport = submitModerationReport(s2, {
  reporterId: 'efe',
  reportedUserId: 'tdbot-1',
  reason: 'spam',
});
assert.equal(fourthSpamReport.accepted, false, 'Sürekli asılsız/spam rapor sınırlandırılmalı');

// 5. Pas Hakkı (2 hak) & Görevi Reddetme & AFK
let s3 = startTruthDareMatch(lobby, 1000);
s3 = spinTruthDareBottle(s3, 'efe', 2000, { askerId: 'tdbot-1', targetId: 'efe' }).nextState;
s3 = chooseTruthOrDareMode(s3, 'efe', 'dare', 3000).nextState;
s3 = submitCustomPrompt(s3, 'tdbot-1', 'Şarkı söyle!', 4000).nextState;
const passRes = useTargetPass(s3, 'efe', 'rewrite', 5000);
assert.equal(passRes.accepted, true);
assert.equal(passRes.nextState.phase, 'write_prompt');
assert.equal(passRes.nextState.players.find((p) => p.id === 'efe')?.passesLeft, 1);

s3 = submitCustomPrompt(passRes.nextState, 'tdbot-1', 'Komik yüz ifadesi yap!', 6000).nextState;
const decRes = declineTargetTask(s3, 'efe', 7000);
assert.equal(decRes.accepted, true);
assert.equal(decRes.nextState.currentRound?.outcome, 'declined');
assert.equal(decRes.nextState.moderationQueue.length, 0);

// AFK (2 tur üst üste süre aşımı -> AFK işaretlenir)
let sAfk = startTruthDareMatch(lobby, 1000);
sAfk = spinTruthDareBottle(sAfk, 'tdbot-1', 2000, { askerId: 'tdbot-1', targetId: 'efe' }).nextState;
sAfk = handlePhaseTimeout(sAfk, 30_000);
assert.equal(sAfk.players.find((p) => p.id === 'efe')?.isAfk, false);
sAfk = advanceToNextSpinOrFinish(sAfk, 35_000);
sAfk = spinTruthDareBottle(sAfk, 'tdbot-1', 36_000, { askerId: 'tdbot-1', targetId: 'efe' }).nextState;
sAfk = handlePhaseTimeout(sAfk, 65_000);
assert.equal(sAfk.players.find((p) => p.id === 'efe')?.isAfk, true);

console.log('✅ Doğruluk mu Cesaret mi? 3D test suite passed (safety, dual-approval, moderation isolation, pass/decline, AFK verified)!');
