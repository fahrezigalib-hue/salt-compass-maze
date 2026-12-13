// The five charts of the Drowned Atlas. Each is bigger, more braided with
// loops, and haunted by one more ink wraith than the last. Seeds are fixed:
// a chart is a place, not a dice roll.

export const LEVELS = [
  {
    name: 'Chart I — Shallows of Ink',
    cols: 15, rows: 11, seed: 12071, shards: 3, wraiths: 0,
    braid: 0.10, par: 60, ink: 5,
    blurb: 'Shallow water, honest walls. Learn the ink, gather three shards, and find the rose.',
  },
  {
    name: 'Chart II — The Kelp Rows',
    cols: 19, rows: 13, seed: 48133, shards: 3, wraiths: 1,
    braid: 0.14, par: 85, ink: 5,
    blurb: 'Something drifts between the kelp rows. It is slow. You should not be.',
  },
  {
    name: 'Chart III — Widow’s Reef',
    cols: 21, rows: 15, seed: 90210, shards: 4, wraiths: 2,
    braid: 0.17, par: 140, ink: 6,
    blurb: 'Loops everywhere, so a wrong turn is a choice, not a sentence. Spend ink wisely.',
  },
  {
    name: 'Chart IV — The Sunken Ledger',
    cols: 25, rows: 17, seed: 31415, shards: 4, wraiths: 3,
    braid: 0.20, par: 150, ink: 6,
    blurb: 'Every corridor was once an account. The wraiths still collect.',
  },
  {
    name: 'Chart V — Heart of the Atlas',
    cols: 29, rows: 19, seed: 27182, shards: 5, wraiths: 4,
    braid: 0.22, par: 195, ink: 7,
    blurb: 'The last page. Five shards, four hunters, one golden rose. Chart it all.',
  },
];

export const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
