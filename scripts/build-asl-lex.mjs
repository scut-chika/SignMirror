import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '../src/data/asl-lex.json');
const SOURCE_URL =
  'https://raw.githubusercontent.com/asl-lex/asl-lex/master/visualization/data/density_subdf_ind_w_entryID.csv';

function parseCsvLine(line) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur);
  return result;
}

function round1(num) {
  const n = Number(num);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10) / 10;
}

function upsertEntry(entries, key, stats) {
  const clean = key.trim().toLowerCase();
  if (!clean || clean.length < 2 || !/^[a-z][a-z0-9'-]*$/.test(clean)) return;
  const existing = entries[clean];
  if (!existing || stats.f > existing.f) {
    entries[clean] = stats;
  }
}

async function run() {
  const res = await fetch(SOURCE_URL, { headers: { 'User-Agent': 'signmirror-build' } });
  if (!res.ok) {
    throw new Error(`Failed to fetch ASL-LEX CSV: HTTP ${res.status}`);
  }
  const csv = await res.text();
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = parseCsvLine(lines[0]);

  const idxEntry = header.findIndex((h) => h.trim() === 'EntryID');
  const idxFreq = header.findIndex((h) => h.trim().startsWith('SignFrequency'));
  const idxIcon = header.findIndex((h) => h.trim().startsWith('Iconicity'));
  const idxNd = header.findIndex((h) => h.trim().startsWith('Neighborhood Density'));

  if (idxEntry === -1 || idxFreq === -1 || idxIcon === -1 || idxNd === -1) {
    throw new Error(`Unexpected CSV header: ${header.join(', ')}`);
  }

  const entries = {};
  let rawRows = 0;
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rawId = (cols[idxEntry] ?? '').trim();
    if (!rawId || rawId.startsWith('&=')) continue;
    rawRows++;

    const stats = {
      f: round1(cols[idxFreq]),
      i: round1(cols[idxIcon]),
      nd: Math.max(0, Math.round(Number(cols[idxNd]) || 0)),
    };

    // Strip trailing variant suffixes like _1, _2, _v2
    const stripped = rawId.replace(/_\d+$/, '').toLowerCase();
    upsertEntry(entries, stripped, stats);

    // Also index hyphen/underscore components for compound entries like "peanut_butter" or "buy_1"
    const normalizedPhrase = stripped.replace(/_/g, ' ');
    const parts = normalizedPhrase.split(/[\s/-]+/).filter(Boolean);
    if (parts.length === 1) {
      upsertEntry(entries, parts[0], stats);
    } else if (parts.length <= 2) {
      // Only add unambiguous head words when they are meaningful words (>=3 chars)
      // Do NOT accidentally index "peanut" from unrelated phrases unless standalone or compound head.
      for (const part of parts) {
        if (part.length >= 4 && !/^\d+$/.test(part)) {
          // Keep existing standalone scores higher priority by reducing slightly if newly inferred
          if (!entries[part]) {
            entries[part] = { f: round1(stats.f * 0.9), i: stats.i, nd: stats.nd };
          }
        }
      }
    }
  }

  const count = Object.keys(entries).length;
  const payload = {
    attribution:
      'ASL-LEX 2.0 (Caselli, Sehyr, Cohen-Goldberg, & Emmorey — SDSU & Tufts University)',
    license: 'CC BY 4.0',
    sourceUrl: 'https://asl-lex.org/',
    rawRows,
    count,
    entries,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload), 'utf8');
  const bytes = fs.statSync(OUT_PATH).size;

  console.log(`Built ${OUT_PATH}`);
  console.log(`  rawRows=${rawRows}, uniqueEntries=${count}, bytes=${bytes}`);
  for (const probe of ['medicine', 'doctor', 'pharmacy', 'peanut', 'peanuts', 'nut', 'gate', 'flight', 'water', 'boston', 'screen', 'room']) {
    console.log(`  probe "${probe}":`, entries[probe] ?? 'MISSING');
  }
  if (!entries.medicine || !entries.doctor || entries.pharmacy) {
    throw new Error('Sanity check failed for medicine/doctor/pharmacy presence.');
  }
}

run().catch((err) => {
  console.error('FATAL:', err.message);
  process.exitCode = 1;
});
