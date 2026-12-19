import assert from 'node:assert/strict';
import {
  advanceFromEliminationToNextNight,
  canUserSeeChatChannel,
  createBotPracticeLobby,
  enterDiscussionPhase,
  enterNightPhase,
  enterVotingPhase,
  evaluateVampireWinCondition,
  resolveNightToDawn,
  resolveVampireTarget,
  resolveVotingToElimination,
  startVampireMatch,
  submitDayVote,
  submitNightAction,
} from '../src/games/vampire/vampireEngine';
import {
  computeAutoRoleDistribution,
  resolveRoleDistribution,
} from '../src/games/vampire/vampireRoles';
import { DEFAULT_VAMPIRE_SETTINGS, type VampirePlayerEntity } from '../src/games/vampire/types';

function makeLobby(count: number) {
  return createBotPracticeLobby({
    myId: 'p0',
    myUsername: 'host',
    myDisplayName: 'Host',
    myAvatarUrl: null,
    playerCount: count,
  });
}

// 1. Otomatik rol dağılımı (7..20)
for (let n = 7; n <= 20; n += 1) {
  const d = computeAutoRoleDistribution(n);
  assert.equal(d.vampires + d.doctors + d.detectives + d.villagers, n, `Toplam ${n} olmalı`);
  if (n <= 9) {
    assert.equal(d.vampires, 2);
    assert.equal(d.doctors, 1);
    assert.equal(d.detectives, 1);
  } else if (n <= 14) {
    assert.equal(d.vampires, 3);
    assert.equal(d.doctors, 1);
    assert.equal(d.detectives, 1);
  } else {
    assert.equal(d.vampires, 4);
    assert.ok(d.doctors === 1 || d.doctors === 2);
    assert.ok(d.detectives === 1 || d.detectives === 2);
  }
}

// Özel rol dağılımı kontrolü
const customDist = resolveRoleDistribution(12, {
  ...DEFAULT_VAMPIRE_SETTINGS,
  roleMode: 'custom',
  customRoles: { vampires: 2, doctors: 2, detectives: 2 },
});
assert.deepEqual(customDist, { vampires: 2, doctors: 2, detectives: 2, villagers: 6 });

// 2. Minimum 7 oyuncu zorunluluğu
const tooSmall = makeLobby(7);
tooSmall.players = tooSmall.players.slice(0, 6);
assert.throws(() => startVampireMatch(tooSmall), /NEED_PLAYERS/);

// 3. Vampir saldırı kuralları (Oy Fazlalığı, Eşitlikte Kimse Ölmez, Ortak Karar, Vampir Vampiri Seçemez)
let s = startVampireMatch(makeLobby(10), null, 1000);
s = enterNightPhase(s, 8000);
const vamps = s.players.filter((p) => p.role === 'vampire');
const nonVamps = s.players.filter((p) => p.role !== 'vampire');
assert.equal(vamps.length, 3);
assert.ok(nonVamps.length >= 7);

// Vampir başka vampiri hedefleyemez
const badTarget = submitNightAction(s, vamps[0].id, vamps[1].id);
assert.equal(badTarget.accepted, false);

// Oy Fazlalığı: 2 vampir A'ya, 1 vampir B'ye -> A ölür
let sMaj = submitNightAction(s, vamps[0].id, nonVamps[0].id).nextState;
sMaj = submitNightAction(sMaj, vamps[1].id, nonVamps[0].id).nextState;
sMaj = submitNightAction(sMaj, vamps[2].id, nonVamps[1].id).nextState;
assert.deepEqual(resolveVampireTarget(sMaj), { targetId: nonVamps[0].id, noConsensus: false });

// Eşitlik: 1 vampir A'ya, 1 vampir B'ye (3. oy vermedi) -> EŞİTLİK = KİMSE ÖLMEZ!
let sTie = submitNightAction(s, vamps[0].id, nonVamps[0].id).nextState;
sTie = submitNightAction(sTie, vamps[1].id, nonVamps[1].id).nextState;
assert.deepEqual(resolveVampireTarget(sTie), { targetId: null, noConsensus: true });

// Ortak Karar (consensus): 2'ye 1 bölünürse KİMSE ÖLMEZ, 3/3 aynı kişi olursa ÖLÜR!
const sConsSplit = {
  ...sMaj,
  settings: { ...sMaj.settings, vampireKillRule: 'consensus' as const },
};
assert.deepEqual(resolveVampireTarget(sConsSplit), { targetId: null, noConsensus: true });
let sConsAll = {
  ...s,
  settings: { ...s.settings, vampireKillRule: 'consensus' as const },
};
for (const v of vamps) {
  sConsAll = submitNightAction(sConsAll, v.id, nonVamps[2].id).nextState;
}
assert.deepEqual(resolveVampireTarget(sConsAll), { targetId: nonVamps[2].id, noConsensus: false });

// 4. Doktor koruması kurtarır + ardışık kendini koruma engeli + Dedektif "Şüpheli"/"Temiz"
const doc = s.players.find((p) => p.role === 'doctor')!;
const det = s.players.find((p) => p.role === 'detective')!;
const victimCandidate = nonVamps.find((p) => p.id !== doc.id && p.id !== det.id)!;

let sSave = s;
for (const v of vamps) sSave = submitNightAction(sSave, v.id, victimCandidate.id).nextState;
sSave = submitNightAction(sSave, doc.id, victimCandidate.id).nextState;
sSave = submitNightAction(sSave, det.id, vamps[0].id).nextState;

const dawnSaved = resolveNightToDawn(sSave, 40_000);
assert.equal(dawnSaved.lastDawn?.savedByDoctor, true);
assert.equal(dawnSaved.lastDawn?.victimId, null);
assert.equal(dawnSaved.players.find((p) => p.id === victimCandidate.id)?.alive, true);
assert.equal(dawnSaved.players.find((p) => p.id === doc.id)?.stats.successfulSaves, 1);
assert.equal(dawnSaved.detectiveReportsByUser[det.id]?.[0]?.verdict, 'suspicious');
assert.equal(dawnSaved.players.find((p) => p.id === det.id)?.stats.successfulInvestigations, 1);

// Doktor kendini 1. gece korur, 2. gece kendini koruyamaz!
let sSelf = submitNightAction(s, doc.id, doc.id).nextState;
sSelf = resolveNightToDawn(sSelf, 40_000);
sSelf = enterDiscussionPhase(sSelf, 46_000);
sSelf = enterVotingPhase(sSelf, [], 136_000);
sSelf = resolveVotingToElimination(sSelf, 166_000);
sSelf = advanceFromEliminationToNextNight(sSelf, 173_000);
const secondSelfTry = submitNightAction(sSelf, doc.id, doc.id);
assert.equal(secondSelfTry.accepted, false, 'Doktor üst üste 2 gece kendini koruyamamalı');

// Dedektif masum birini araştırırsa "clean" döner
let sClean = submitNightAction(s, det.id, doc.id).nextState;
sClean = resolveNightToDawn(sClean, 40_000);
assert.equal(sClean.detectiveReportsByUser[det.id]?.[0]?.verdict, 'clean');

// 5. Gece ölümü -> Hayalet modu + sohbet kanalı izolasyonu
let sKill = s;
for (const v of vamps) sKill = submitNightAction(sKill, v.id, victimCandidate.id).nextState;
const dawnKilled = resolveNightToDawn(sKill, 40_000);
const deadPlayer = dawnKilled.players.find((p) => p.id === victimCandidate.id)!;
const livingVillager = dawnKilled.players.find((p) => p.alive && p.role === 'villager')!;
const livingVampire = dawnKilled.players.find((p) => p.alive && p.role === 'vampire')!;

assert.equal(deadPlayer.alive, false);
assert.equal(deadPlayer.isGhost, true);
assert.equal(canUserSeeChatChannel(livingVillager, 'ghost'), false);
assert.equal(canUserSeeChatChannel(livingVillager, 'vampire'), false);
assert.equal(canUserSeeChatChannel(livingVampire, 'vampire'), true);
assert.equal(canUserSeeChatChannel(livingVampire, 'ghost'), false);
assert.equal(canUserSeeChatChannel(deadPlayer, 'ghost'), true);

// Hayalet gündüz oy kullanamaz!
const disc = enterDiscussionPhase(dawnKilled, 46_000);
const votePhase = enterVotingPhase(disc, [], 136_000);
assert.equal(submitDayVote(votePhase, deadPlayer.id, livingVampire.id).accepted, false);

// 6. Gündüz Oylaması: Çoğunluk eler, Oylamayı Geç atlar, Eşitlik + 2. Tur (runoff) çalışır
let vTieState = {
  ...votePhase,
  settings: { ...votePhase.settings, tieRule: 'runoff' as const },
};
const livingVoters = vTieState.players.filter((p) => p.alive);
vTieState = submitDayVote(vTieState, livingVoters[0].id, livingVoters[1].id).nextState;
vTieState = submitDayVote(vTieState, livingVoters[1].id, livingVoters[0].id).nextState;
const afterTieRunoff = resolveVotingToElimination(vTieState, 170_000);
assert.equal(afterTieRunoff.phase, 'voting');
assert.equal(afterTieRunoff.runoffCandidates.length, 2);
assert.equal(afterTieRunoff.lastElimination?.enteredRunoff, true);

// 2. turda yalnızca adaylara oy verilebilir
assert.equal(submitDayVote(afterTieRunoff, livingVoters[2].id, livingVoters[3].id).accepted, false);
const v2 = submitDayVote(afterTieRunoff, livingVoters[2].id, livingVoters[0].id).nextState;
const afterElim = resolveVotingToElimination(v2, 195_000);
assert.equal(afterElim.lastElimination?.eliminatedId, livingVoters[0].id);
assert.equal(afterElim.players.find((p) => p.id === livingVoters[0].id)?.isGhost, true);

// Oylamayı Geç
let vSkip = votePhase;
for (const p of livingVoters) vSkip = submitDayVote(vSkip, p.id, 'skip').nextState;
const afterSkip = resolveVotingToElimination(vSkip, 170_000);
assert.equal(afterSkip.lastElimination?.wasSkipped, true);
assert.equal(afterSkip.lastElimination?.eliminatedId, null);

// 7. AFK takibi: 2 tur üst üste oy vermeyen insan oyuncu AFK işaretlenir
const humanId = 'p0';
let afkState = enterVotingPhase(startVampireMatch(makeLobby(7), null, 1000), [], 2000);
afkState = resolveVotingToElimination(afkState, 35_000); // 1. kaçırılan tur
assert.equal(afkState.players.find((p) => p.id === humanId)?.isAfk, false);
afkState = enterVotingPhase(afkState, [], 45_000);
afkState = resolveVotingToElimination(afkState, 75_000); // 2. kaçırılan tur
assert.equal(afkState.players.find((p) => p.id === humanId)?.isAfk, true);

// 8. Kazanma Koşulları
const mockBase = makeLobby(7).players;
const allVampsDead: VampirePlayerEntity[] = mockBase.map((p, idx) => ({
  ...p,
  role: idx < 2 ? 'vampire' : 'villager',
  alive: idx >= 2,
  isGhost: idx < 2,
}));
assert.equal(evaluateVampireWinCondition(allVampsDead)?.winner, 'villagers');

const vampsEqualVillagers: VampirePlayerEntity[] = mockBase.map((p, idx) => ({
  ...p,
  role: idx < 2 ? 'vampire' : 'villager',
  alive: idx < 4, // 2 vampir, 2 köylü -> vampirler kazanır!
  isGhost: idx >= 4,
}));
assert.equal(evaluateVampireWinCondition(vampsEqualVillagers)?.winner, 'vampires');

const stillPlaying: VampirePlayerEntity[] = mockBase.map((p, idx) => ({
  ...p,
  role: idx < 2 ? 'vampire' : 'villager',
  alive: idx < 5, // 2 vampir, 3 köylü -> devam!
  isGhost: idx >= 5,
}));
assert.equal(evaluateVampireWinCondition(stillPlaying), null);

console.log('✅ Vampir Köylü 3D test suite passed (all 8 rule groups verified)!');
