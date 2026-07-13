/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-floating-promises */
// Client tsconfig is browser-only (`types: []`); the Node test-runner modules
// are pulled in explicitly, and node:test's `test()` returns a promise the
// runner drives, so the calls are intentionally not awaited.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  buildResultCard,
  shareResultCard,
  type ResultCardData,
  type ShareNavigator,
} from './resultCard';

function base(overrides: Partial<ResultCardData> = {}): ResultCardData {
  return {
    sectorCode: '7G',
    sectorName: 'THE WIDOWMAKER',
    label: 'BEST',
    timeSeconds: 42.128,
    route: 'L-R',
    landing: 'stick',
    medal: { tier: 'gold', sectorRecord: false, gapSeconds: 0.34, rivalCallsign: 'NOVA-6' },
    rivalsDown: 0,
    wraithSlayer: false,
    ...overrides,
  };
}

describe('buildResultCard — structure & omission rules', () => {
  test('header + run + medal are always present (3 lines minimum)', () => {
    const card = buildResultCard(base());
    const lines = card.split('\n');
    assert.equal(lines.length, 3);
    assert.equal(lines[0], 'CANYON RUN — SECTOR 7G: THE WIDOWMAKER');
    assert.equal(lines[1], '🚀 BEST 42.13s · route L-R · ◆ stuck the landing');
    assert.equal(lines[2], '🥇 GOLD — 0.34s CLEAR OF NOVA-6');
  });

  test('rivals line appears only when rivalsDown >= 1', () => {
    assert.equal(buildResultCard(base({ rivalsDown: 0 })).split('\n').length, 3);
    const withRivals = buildResultCard(base({ rivalsDown: 1 }));
    assert.ok(withRivals.includes('\n☠ 1 RIVALS DOWN'));
  });

  test('WRAITH SLAYER is suffixed on the rivals line only when earned', () => {
    assert.equal(
      buildResultCard(base({ rivalsDown: 4, wraithSlayer: true })).split('\n')[3],
      '☠ 4 RIVALS DOWN · WRAITH SLAYER'
    );
    assert.equal(
      buildResultCard(base({ rivalsDown: 4, wraithSlayer: false })).split('\n')[3],
      '☠ 4 RIVALS DOWN'
    );
  });

  test('WRAITH SLAYER never surfaces without a rivals line (rivalsDown 0)', () => {
    const card = buildResultCard(base({ rivalsDown: 0, wraithSlayer: true }));
    assert.equal(card.includes('WRAITH SLAYER'), false);
    assert.equal(card.split('\n').length, 3);
  });

  test('ghost line appears only when a ghost code is present', () => {
    assert.equal(buildResultCard(base()).includes('👻'), false);
    const withGhost = buildResultCard(base({ ghostCode: 'SC-RUN:260713-ABC123' }));
    assert.ok(withGhost.endsWith('👻 race me: SC-RUN:260713-ABC123'));
  });

  test('card never exceeds 5 lines even with every optional line', () => {
    const card = buildResultCard(
      base({ rivalsDown: 4, wraithSlayer: true, ghostCode: 'SC-RUN:260713-ABC123' })
    );
    assert.equal(card.split('\n').length, 5);
  });
});

describe('buildResultCard — run line variants', () => {
  test('FIRST RUN label', () => {
    assert.ok(buildResultCard(base({ label: 'FIRST RUN' })).includes('🚀 FIRST RUN '));
  });

  test('landing tokens are exact for each Landing value', () => {
    assert.ok(buildResultCard(base({ landing: 'stick' })).includes('· ◆ stuck the landing'));
    assert.ok(buildResultCard(base({ landing: 'crash' })).includes('· ✕ hard contact'));
    assert.ok(buildResultCard(base({ landing: 'skip' })).includes('· – fly-by'));
  });

  test('route is rendered verbatim in L-R form', () => {
    assert.ok(buildResultCard(base({ route: 'R-L' })).includes('· route R-L ·'));
  });

  test('time renders to 2 decimals', () => {
    assert.ok(buildResultCard(base({ timeSeconds: 8 })).includes('🚀 BEST 8.00s '));
  });
});

describe('buildResultCard — medal / near-miss variants (SPEC §5)', () => {
  const medalOf = (medal: ResultCardData['medal']) => buildResultCard(base({ medal })).split('\n')[2];

  test('gold with sector record', () => {
    assert.equal(medalOf({ tier: 'gold', sectorRecord: true }), '🥇 GOLD — SECTOR RECORD');
  });

  test('gold near-miss defaults the rival to NOVA-6', () => {
    assert.equal(medalOf({ tier: 'gold', gapSeconds: 0.5 }), '🥇 GOLD — 0.50s CLEAR OF NOVA-6');
  });

  test('silver states gap from gold', () => {
    assert.equal(medalOf({ tier: 'silver', gapSeconds: 0.12 }), '🥈 SILVER — 0.12s FROM GOLD');
  });

  test('bronze states gap from silver', () => {
    assert.equal(medalOf({ tier: 'bronze', gapSeconds: 1.4 }), '🥉 BRONZE — 1.40s FROM SILVER');
  });

  test('no medal states gap from bronze, no emoji/label', () => {
    assert.equal(medalOf({ tier: 'none', gapSeconds: 0.09 }), '0.09s FROM BRONZE');
  });

  test('DNF states loss point and splits survived', () => {
    assert.equal(
      medalOf({ tier: 'dnf', lostAtPct: 63, splitsSurvived: 'CP1 CP2' }),
      'SHIP LOST AT 63% — CP1 CP2'
    );
  });

  test('physical close calls append to the canonical medal line', () => {
    assert.equal(
      medalOf({ tier: 'silver', gapSeconds: 0.12, closeCalls: 2 }),
      '🥈 SILVER — 0.12s FROM GOLD · CLOSE! ×2'
    );
  });
});

describe('buildResultCard — emoji exactness', () => {
  test('signature emojis and separators are the exact code points', () => {
    const card = buildResultCard(
      base({ rivalsDown: 2, ghostCode: 'X', medal: { tier: 'gold', sectorRecord: true } })
    );
    assert.ok(card.includes('—')); // U+2014 em dash (header + medal)
    assert.ok(card.includes(' · ')); // U+00B7 middle dot
    assert.ok(card.includes('🚀'));
    assert.ok(card.includes('🥇'));
    assert.ok(card.includes('☠'));
    assert.ok(card.includes('👻'));
  });
});

describe('shareResultCard', () => {
  test('uses navigator.share when available', async () => {
    let shared: string | undefined;
    const nav: ShareNavigator = { share: async ({ text }) => void (shared = text) };
    const method = await shareResultCard('CARD', nav);
    assert.equal(method, 'share');
    assert.equal(shared, 'CARD');
  });

  test('falls back to clipboard when share is unavailable', async () => {
    let copied: string | undefined;
    const nav: ShareNavigator = { clipboard: { writeText: async (t) => void (copied = t) } };
    const method = await shareResultCard('CARD', nav);
    assert.equal(method, 'clipboard');
    assert.equal(copied, 'CARD');
  });

  test('falls back to clipboard when share rejects (e.g. dismissed)', async () => {
    let copied: string | undefined;
    const nav: ShareNavigator = {
      share: async () => {
        throw new Error('AbortError');
      },
      clipboard: { writeText: async (t) => void (copied = t) },
    };
    const method = await shareResultCard('CARD', nav);
    assert.equal(method, 'clipboard');
    assert.equal(copied, 'CARD');
  });

  test('reports unavailable when neither channel exists', async () => {
    assert.equal(await shareResultCard('CARD', {}), 'unavailable');
    assert.equal(await shareResultCard('CARD', undefined), 'unavailable');
  });
});
