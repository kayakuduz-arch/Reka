import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const WORDBANK_DIR = path.join(ROOT, 'src', 'games', 'emojiguess', 'wordbank');
const MIGRATION_076 = path.join(ROOT, 'supabase', 'migrations', '076_reka_emojiguess_game.sql');
const MIGRATION_077 = path.join(ROOT, 'supabase', 'migrations', '077_reka_emojiguess_words_seed.sql');

// 1. 50 KATEGORİ & 10.000+ GLOBAL TEKRARSIZ KELİME DOĞRULAMASI
const files = fs.readdirSync(WORDBANK_DIR).filter((f) => f.endsWith('.json'));
assert.equal(files.length, 50, 'Tam 50 kategori JSON dosyası olmalı');

const globalSeen = new Set();
let total = 0;
let easy = 0;
let medium = 0;
let hard = 0;
let minCat = Infinity;
let maxCat = 0;

for (const file of files) {
  const arr = JSON.parse(fs.readFileSync(path.join(WORDBANK_DIR, file), 'utf8'));
  assert.ok(arr.length >= 200, `${file} 200 kelimenin altında: ${arr.length}`);
  minCat = Math.min(minCat, arr.length);
  maxCat = Math.max(maxCat, arr.length);

  for (const item of arr) {
    assert.ok(item.id && item.word && item.categoryId && item.difficulty, `Eksik alan: ${JSON.stringify(item)}`);
    const key = item.word.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();
    assert.ok(!globalSeen.has(key), `Kategoriler arası tekrar bulundu: ${item.word} (${file})`);
    globalSeen.add(key);
    total++;
    if (item.difficulty === 'easy') easy++;
    else if (item.difficulty === 'medium') medium++;
    else if (item.difficulty === 'hard') hard++;
  }
}

assert.ok(total >= 10000, `Toplam kelime 10.000 üstünde olmalı: ${total}`);

// Zorluk oranları (%50 kolay, %35 orta, %15 zor toleranslı kontrol)
const easyPct = (easy / total) * 100;
const medPct = (medium / total) * 100;
const hardPct = (hard / total) * 100;
assert.ok(Math.abs(easyPct - 50) <= 2, `Kolay oranı ~%50 olmalı: ${easyPct.toFixed(1)}%`);
assert.ok(Math.abs(medPct - 35) <= 2, `Orta oranı ~%35 olmalı: ${medPct.toFixed(1)}%`);
assert.ok(Math.abs(hardPct - 15) <= 2, `Zor oranı ~%15 olmalı: ${hardPct.toFixed(1)}%`);

// SQL Seed satır sayısı doğrulaması
const sql077 = fs.readFileSync(MIGRATION_077, 'utf8');
const sqlRows = sql077.match(/^\('/gm) || [];
assert.equal(sqlRows.length, total, `SQL seed (${sqlRows.length}) JSON toplamıyla (${total}) birebir eşleşmeli`);

// 2. SUNUCU GÜVENLİĞİ & GERÇEK OYUNCU KURALLARI DOĞRULAMASI
const sql076 = fs.readFileSync(MIGRATION_076, 'utf8');
assert.ok(sql076.includes('using (narrator_id = auth.uid())'), 'Gizli kelime RLS sadece narrator_id = auth.uid() olmalı!');
assert.ok(sql076.includes('revoke all on public.emojiguess_room_secrets from anon, authenticated'), 'Sunucu sırrı kapalı olmalı!');
assert.ok(sql076.includes('if v_uid = v_room.current_narrator_id then'), 'Anlatıcının kendi sorusuna cevap vermesi engellenmeli!');
assert.ok(sql076.includes('when v_rank = 1 then 100'), '1. doğru cevap 100 puan olmalı!');
assert.ok(sql076.includes('when v_rank = 2 then 80'), '2. doğru cevap 80 puan olmalı!');
assert.ok(sql076.includes('when v_rank = 3 then 60'), '3. doğru cevap 60 puan olmalı!');
assert.ok(sql076.includes('else 40'), 'Diğer doğru cevaplar 40 puan olmalı!');

// 3. SÜRÜM ADI KORUMASI (0.1.5 Lite!)
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'android', 'app', 'build.gradle'), 'utf8');
assert.equal(pkg.version, '0.1.5-lite', 'package.json sürümü 0.1.5-lite kalmalı!');
assert.ok(gradle.includes('versionName "0.1.5 Lite"'), 'build.gradle versionName 0.1.5 Lite kalmalı!');

console.log(
  JSON.stringify(
    {
      verification: 'ALL_PASSED',
      categories: files.length,
      totalUniqueWords: total,
      minCategoryWords: minCat,
      maxCategoryWords: maxCat,
      sqlSeedRowsVerified: sqlRows.length,
      difficultyRatio: {
        easyPct: Number(easyPct.toFixed(1)),
        mediumPct: Number(medPct.toFixed(1)),
        hardPct: Number(hardPct.toFixed(1)),
      },
      serverSecurityVerified: true,
      versionPreserved: '0.1.5 Lite',
    },
    null,
    2
  )
);
