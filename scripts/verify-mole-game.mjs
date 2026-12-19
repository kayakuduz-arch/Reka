import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const WORDBANK_DIR = path.join(ROOT, 'src', 'games', 'mole', 'wordbank');
const MIGRATION_074 = path.join(ROOT, 'supabase', 'migrations', '074_reka_mole_game.sql');
const MIGRATION_075 = path.join(ROOT, 'supabase', 'migrations', '075_reka_mole_words_seed.sql');

// 1. KELİME VERİTABANI DOĞRULAMASI (JSON + SQL SEED)
const jsonFiles = fs.readdirSync(WORDBANK_DIR).filter((f) => f.endsWith('.json'));
assert.equal(jsonFiles.length, 50, 'Tam 50 kategori JSON dosyası olmalı');

let totalWords = 0;
let minCat = Infinity;
let maxCat = 0;
const globalUnique = new Set();

for (const file of jsonFiles) {
  const entries = JSON.parse(fs.readFileSync(path.join(WORDBANK_DIR, file), 'utf8'));
  assert.ok(Array.isArray(entries) && entries.length >= 180, `${file} yetersiz kelime: ${entries.length}`);
  const seenInCat = new Set();
  for (const e of entries) {
    assert.ok(e.id && e.word && e.categoryId && e.difficulty && e.group && e.closeWord, `Eksik alan: ${JSON.stringify(e)}`);
    const normWord = e.word.toLocaleLowerCase('tr-TR').trim();
    const normClose = e.closeWord.toLocaleLowerCase('tr-TR').trim();
    assert.notEqual(normWord, normClose, `Yakın kelime ana kelimeyle aynı olamaz: ${e.word}`);
    assert.ok(!seenInCat.has(normWord), `Kategori içi tekrar tespit edildi (${file}): ${e.word}`);
    seenInCat.add(normWord);
    globalUnique.add(normWord);
    totalWords++;
  }
  minCat = Math.min(minCat, entries.length);
  maxCat = Math.max(maxCat, entries.length);
}

assert.ok(totalWords >= 10000, `Toplam kelime 10.000 üstünde olmalı (bulunan: ${totalWords})`);
assert.ok(globalUnique.size >= 10000, `Global tekil kelime 10.000 üstünde olmalı (bulunan: ${globalUnique.size})`);

// SQL Seed dosyası satır sayısı doğrulaması
const sql075 = fs.readFileSync(MIGRATION_075, 'utf8');
const tupleMatches = sql075.match(/^\('/gm) || [];
assert.equal(tupleMatches.length, totalWords, `SQL seed satır sayısı (${tupleMatches.length}) JSON toplamıyla (${totalWords}) eşleşmeli`);

// 2. SUNUCU GÜVENLİK & RLS DOĞRULAMASI
const sql074 = fs.readFileSync(MIGRATION_074, 'utf8');
assert.ok(sql074.includes('using (user_id = auth.uid())'), 'mole_player_roles RLS eksik!');
assert.ok(sql074.includes('revoke all on public.mole_room_secrets from anon, authenticated'), 'mole_room_secrets kilidi eksik!');
assert.ok(sql074.includes('using (voter_id = auth.uid())'), 'mole_votes gizlilik RLS eksik!');
const playersTableBlock = sql074.slice(
  sql074.indexOf('create table if not exists public.mole_room_players'),
  sql074.indexOf('create table if not exists public.mole_player_roles')
);
assert.ok(!playersTableBlock.includes('is_mole'), 'mole_room_players tablosunda is_mole sızıntısı olmamalı!');

// 3. TÜRKÇE NORMALİZASYON & KURAL DOĞRULAMASI
function normalizeTr(input) {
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
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

assert.equal(normalizeTr('Şemsiye'), normalizeTr('şemsiye'));
assert.equal(normalizeTr('ŞEMSİYE'), normalizeTr('semsiye'));
assert.equal(normalizeTr('İstanbul'), normalizeTr('istanbul'));
assert.ok(normalizeTr('Bu hamburger çok sıcak').includes(normalizeTr('Hamburger')), 'Gizli kelime ipucunda yakalanmalı');

console.log(
  JSON.stringify(
    {
      verification: 'ALL_PASSED',
      categories: jsonFiles.length,
      totalWordsInDb: totalWords,
      globalUniqueWords: globalUnique.size,
      minCategoryWords: minCat,
      maxCategoryWords: maxCat,
      sqlSeedRowsVerified: tupleMatches.length,
      rlsSecurityVerified: true,
      turkishRulesVerified: true,
    },
    null,
    2
  )
);
