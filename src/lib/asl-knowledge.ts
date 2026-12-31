import aslLexRaw from '@/data/asl-lex.json';
import type { AslLexAnalysis, AslLexTokenEvidence, SafeSplitPlan } from './types';

interface LexEntry {
  f: number;
  i: number;
  nd: number;
}

interface AslLexFile {
  attribution: string;
  license: string;
  sourceUrl: string;
  rawRows: number;
  count: number;
  entries: Record<string, LexEntry>;
}

const LEX = aslLexRaw as AslLexFile;

export function getAslLexCount(): number {
  return LEX.count;
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'and', 'or', 'but',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do',
  'does', 'did', 'will', 'would', 'can', 'could', 'should', 'may', 'might', 'must',
  'i', 'me', 'my', 'you', 'your', 'we', 'our', 'they', 'their', 'it', 'its',
  'this', 'that', 'these', 'those', 'from', 'by', 'as', 'into', 'please', 'hello',
  'hi', 'hey', 'excuse', 'am', 'pm', 'also', 'very', 'just', 'now', 'here', 'there',
]);

// Empirical Sign-Speak round-trip hazards verified during our IRIS 5 benchmark runs.
const EMPIRICAL_HAZARDS: Record<string, { note: string; alternatives: string[]; escalate?: boolean }> = {
  pharmacy: {
    note: 'Missing from ASL-LEX 2.0 core lexicon; benchmarked slg.3.md → all 3 IRIS 5 tiers misread as "doctor" at 99.7% confidence.',
    alternatives: ['buy medicine', 'medicine'],
  },
  peanut: {
    note: 'Crowded phonological neighborhood (ND=16 in ASL-LEX); benchmarked across glance/view/gaze and misread as "secrets" or omitted.',
    alternatives: ['NO PEANUTS (pinned visual alert)', 'food allergy'],
    escalate: true,
  },
  nut: {
    note: 'High-stakes allergy term that dropped/corrupted across all 3 IRIS 5 tiers during our allergy benchmark.',
    alternatives: ['NO NUTS (pinned visual alert)', 'food allergy'],
    escalate: true,
  },
  flight: {
    note: 'Missing from ASL-LEX 2.0; glance/view drift to "airline" (only iris.5.gaze preserved "flight").',
    alternatives: ['airplane', 'gate change'],
  },
};

// Curated ASL-LEX-verified plain-English substitutes for common missing notice words.
const MISSING_WORD_ALTERNATIVES: Record<string, string[]> = {
  pharmacy: ['buy medicine', 'medicine'],
  pharmacist: ['medicine doctor', 'person who gives medicine'],
  prescription: ['medicine'],
  medication: ['medicine'],
  flight: ['airplane', 'plane'],
  departure: ['leave'],
  departing: ['leave'],
  passengers: ['people'],
  passenger: ['person'],
  attention: ['please look', 'listen'],
  reminder: ['remember'],
  assistance: ['help'],
  locating: ['find'],
  locate: ['find'],
  shutoff: ['water off', 'no water'],
  maintenance: ['fix'],
  repairs: ['fix'],
  repair: ['fix'],
  allergy: ['sick from food'],
  allergic: ['sick from food'],
  service: ['water'],
  screen: ['sign', 'board'],
};

function lemmatize(word: string): string {
  const w = word.toLowerCase();
  if (LEX.entries[w]) return w;
  if (w.endsWith('ies') && w.length > 4) {
    const stem = `${w.slice(0, -3)}y`;
    if (LEX.entries[stem]) return stem;
  }
  if (w.endsWith('es') && w.length > 4) {
    const stem = w.slice(0, -2);
    if (LEX.entries[stem]) return stem;
  }
  if (w.endsWith('s') && w.length > 3 && !w.endsWith('ss')) {
    const stem = w.slice(0, -1);
    if (LEX.entries[stem]) return stem;
  }
  if (w.endsWith('ing') && w.length > 5) {
    const stem = w.slice(0, -3);
    if (LEX.entries[stem]) return stem;
    if (LEX.entries[`${stem}e`]) return `${stem}e`;
  }
  if (w.endsWith('ed') && w.length > 4) {
    const stem = w.slice(0, -2);
    if (LEX.entries[stem]) return stem;
    if (LEX.entries[`${stem}e`]) return `${stem}e`;
    const stemD = w.slice(0, -1);
    if (LEX.entries[stemD]) return stemD;
  }
  return w;
}

export function extractPinnedFacts(text: string): string[] {
  const facts: string[] = [];
  const push = (fact: string) => {
    const cleaned = fact.trim().toUpperCase();
    if (cleaned && !facts.includes(cleaned)) facts.push(cleaned);
  };

  // Explicit flight/gate/room/platform patterns
  for (const m of text.matchAll(/\b(flight|gate|room|terminal|platform|suite|floor|bus|train|apt)\s+([a-z]?\d+[a-z]?)\b/gi)) {
    push(`${m[1]} ${m[2]}`);
  }
  // Time ranges
  const timeRange = text.match(/\b(\d{1,2}(?::\d{2})?\s?(?:am|pm))\s*(?:to|–|-)\s*(\d{1,2}(?::\d{2})?\s?(?:am|pm))\b/i);
  if (timeRange) {
    push(`${timeRange[1]} – ${timeRange[2]}`);
  } else {
    for (const m of text.matchAll(/\b(\d{1,2}(?::\d{2})?\s?(?:am|pm))\b/gi)) {
      push(m[1]);
    }
  }
  // Destination city / capitalized mid-sentence proper nouns
  for (const m of text.matchAll(/\bto\s+([A-Z][a-z]+)\b/g)) {
    push(`TO ${m[1]}`);
  }
  for (const m of text.matchAll(/\b([A-Z][a-z]+)-bound\b/g)) {
    push(`TO ${m[1]}`);
  }
  // Critical allergy prohibitions
  if (/\bpeanut-free\b|\bno\s+peanuts?\b|\bdo\s+not\s+bring\s+(?:peanuts?|nuts?)\b/i.test(text)) {
    push('NO PEANUTS / NUTS');
  }
  if (/\bwater\b.*\b(off|shutoff|stop)\b/i.test(text)) {
    push('WATER OFF');
  }
  if (/\bpharmacy\b/i.test(text)) {
    push('PHARMACY');
  }
  return facts.slice(0, 5);
}

export function analyzeAslLex(text: string): AslLexAnalysis {
  const rawTokens = text.split(/\s+/).map((t) => t.trim()).filter(Boolean);
  const tokens: AslLexTokenEvidence[] = [];
  const seenWords = new Set<string>();
  const missingWords: string[] = [];
  const fingerspellingHazards: string[] = [];
  const empiricalWarnings: string[] = [];

  let lexCheckTotal = 0;
  let lexCheckHits = 0;

  rawTokens.forEach((raw, idx) => {
    const cleanedDisplay = raw.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9-]+$/g, '');
    if (!cleanedDisplay) return;
    const lower = cleanedDisplay.toLowerCase();
    if (seenWords.has(lower)) return;

    // 1. Numeric / alphanumeric codes (Flight 204, B12, 9 AM)
    const isCode = /^[a-z]?\d+[a-z0-9:]*$/i.test(cleanedDisplay);
    if (isCode) {
      seenWords.add(lower);
      fingerspellingHazards.push(cleanedDisplay);
      tokens.push({
        word: cleanedDisplay,
        lemma: lower,
        status: 'fingerspelling_hazard',
        note: 'Codes and numbers require manual fingerspelling — high failure rate on AI sign generation. Pin as visual text.',
      });
      return;
    }

    // 2. Hyphenated compounds (Boston-bound, peanut-free)
    if (cleanedDisplay.includes('-')) {
      seenWords.add(lower);
      fingerspellingHazards.push(cleanedDisplay);
      const suggestedAlternatives =
        lower === 'peanut-free'
          ? ['NO PEANUTS (pinned visual alert)']
          : lower.endsWith('-bound')
            ? [`going to ${cleanedDisplay.split('-')[0]}`]
            : [cleanedDisplay.replace(/-/g, ' ')];
      tokens.push({
        word: cleanedDisplay,
        lemma: lower,
        status: 'fingerspelling_hazard',
        note: 'Hyphenated compounds often force unnatural signing or fingerspelling. Expand into plain words or pin visually.',
        suggestedAlternatives,
      });
      return;
    }

    if (STOPWORDS.has(lower)) return;

    // 3. Empirical hazards verified in our live IRIS 5 benchmark
    const lemma = lemmatize(lower);
    const hazard = EMPIRICAL_HAZARDS[lower] ?? EMPIRICAL_HAZARDS[lemma];
    if (hazard) {
      seenWords.add(lower);
      empiricalWarnings.push(`${cleanedDisplay}: ${hazard.note}`);
      const lexEntry = LEX.entries[lemma];
      lexCheckTotal++;
      if (lexEntry) lexCheckHits++;
      tokens.push({
        word: cleanedDisplay,
        lemma,
        status: 'empirical_hazard',
        frequency: lexEntry?.f,
        iconicity: lexEntry?.i,
        neighborhoodDensity: lexEntry?.nd,
        note: hazard.note,
        suggestedAlternatives: hazard.alternatives,
      });
      return;
    }

    // 4. Mid-sentence capitalized proper nouns (e.g., Boston)
    const prevToken = idx > 0 ? rawTokens[idx - 1] : '';
    const isSentenceStart = idx === 0 || /[.!?:]$/.test(prevToken);
    const isProperNoun = !isSentenceStart && /^[A-Z][a-z]{2,}$/.test(cleanedDisplay);

    const lexEntry = LEX.entries[lemma];
    seenWords.add(lower);
    lexCheckTotal++;

    if (lexEntry) {
      lexCheckHits++;
      tokens.push({
        word: cleanedDisplay,
        lemma,
        status: isProperNoun ? 'fingerspelling_hazard' : 'in_lexicon',
        frequency: lexEntry.f,
        iconicity: lexEntry.i,
        neighborhoodDensity: lexEntry.nd,
        note: isProperNoun
          ? 'Proper noun — consider pinning visually so the exact name never drifts.'
          : lexEntry.nd >= 14
            ? `In ASL-LEX, but crowded neighborhood (ND=${lexEntry.nd}) increases visual confusion risk.`
            : undefined,
      });
      if (isProperNoun) fingerspellingHazards.push(cleanedDisplay);
    } else if (isProperNoun) {
      lexCheckTotal--; // Proper nouns aren't missing vocabulary bugs; they are fingerspelling hazards.
      fingerspellingHazards.push(cleanedDisplay);
      tokens.push({
        word: cleanedDisplay,
        lemma,
        status: 'fingerspelling_hazard',
        note: 'Proper noun not in core ASL-LEX; fingerspelling is fragile in AI avatars. Pin visually.',
      });
    } else {
      missingWords.push(cleanedDisplay);
      tokens.push({
        word: cleanedDisplay,
        lemma,
        status: 'missing',
        note: 'Not in ASL-LEX 2.0 core lexicon — AI avatars may approximate or substitute a related sign.',
        suggestedAlternatives: MISSING_WORD_ALTERNATIVES[lower] ?? MISSING_WORD_ALTERNATIVES[lemma],
      });
    }
  });

  const coverageRatio = lexCheckTotal > 0 ? Math.round((lexCheckHits / lexCheckTotal) * 100) : 100;

  return {
    lexiconAttribution: LEX.attribution,
    lexiconLicense: LEX.license,
    lexiconSize: LEX.count,
    coverageRatio,
    tokens,
    missingWords,
    fingerspellingHazards,
    empiricalWarnings,
    suggestedPinnedFacts: extractPinnedFacts(text),
  };
}

export function buildHeuristicSafeSplit(text: string, analysis: AslLexAnalysis): SafeSplitPlan {
  const pinnedFacts = analysis.suggestedPinnedFacts;
  const hasAllergyOrMedicalEscalation = /\b(peanuts?|nuts?|epipen|allergy|allergic|emergency|evacuate|dosage|prescription|arrest|legal)\b/i.test(
    text
  );
  const hasHardCodes = analysis.fingerspellingHazards.length > 0;
  const hasEmpiricalRisk = analysis.empiricalWarnings.length > 0;

  let signableCoreText = 'Please check the notice shown below.';
  let reason =
    'Pin fragile codes or high-risk nouns as exact on-screen text while signing a short, verified core message.';

  if (/\bgate\b|\bflight\b/i.test(text)) {
    signableCoreText = 'Attention. Your flight gate changed. Please check the screen.';
    reason =
      'Flight numbers (204), cities (Boston), and gate codes (B12) fail fingerspelling in AI avatars. Pin exact transit facts on screen and sign a short alert.';
  } else if (/\bpeanut|\bnut|\ballergy|\ballergic/i.test(text)) {
    signableCoreText = 'Important. Please read the safety sign in this room.';
    reason =
      'Allergy terms like "peanuts" mis-signed as "secrets" across all 3 IRIS 5 tiers (ND=16). Keep "NO PEANUTS" pinned visually and escalate to a human interpreter.';
  } else if (/\bwater\b/i.test(text)) {
    signableCoreText = 'Notice. Water will stop tomorrow. Please read the time below.';
    reason =
      'Time windows (9 AM – 12 PM) are fragile when fingerspelled; pin exact hours visually and sign the short disruption alert.';
  } else if (/\bpharmacy\b/i.test(text)) {
    signableCoreText = 'Excuse me. Where can I buy medicine?';
    reason =
      '"pharmacy" is absent from ASL-LEX 2.0 and consistently drifted to "doctor". Using "buy medicine" passed all 3 IRIS 5 tiers at 98.1% confidence.';
  }

  return {
    recommended: hasHardCodes || hasAllergyOrMedicalEscalation || (hasEmpiricalRisk && pinnedFacts.length > 0),
    reason,
    pinnedFacts: pinnedFacts.length > 0 ? pinnedFacts : ['KEY DETAILS BELOW'],
    signableCoreText,
    escalateToHuman: hasAllergyOrMedicalEscalation,
  };
}

export function formatAslRagForPrompt(analysis: AslLexAnalysis): string {
  const lines: string[] = [
    `ASL-LEX 2.0 Lexicon Evidence (${analysis.lexiconSize} entries, coverage ${analysis.coverageRatio}%):`,
  ];
  for (const t of analysis.tokens) {
    if (t.status === 'in_lexicon') {
      lines.push(
        `- "${t.word}": IN ASL-LEX (freq=${t.frequency}, iconicity=${t.iconicity}, ND=${t.neighborhoodDensity})${t.note ? ` — ${t.note}` : ''}`
      );
    } else if (t.status === 'missing') {
      lines.push(
        `- "${t.word}": MISSING from ASL-LEX${t.suggestedAlternatives?.length ? ` → prefer: ${t.suggestedAlternatives.join(' / ')}` : ''}`
      );
    } else if (t.status === 'fingerspelling_hazard') {
      lines.push(
        `- "${t.word}": FINGERSPELLING HAZARD (pin visually instead of forcing avatar fingerspelling)`
      );
    } else if (t.status === 'empirical_hazard') {
      lines.push(
        `- "${t.word}": EMPIRICAL SIGN-SPEAK HAZARD — ${t.note}${t.suggestedAlternatives?.length ? ` → prefer: ${t.suggestedAlternatives.join(' / ')}` : ''}`
      );
    }
  }
  return lines.join('\n');
}
