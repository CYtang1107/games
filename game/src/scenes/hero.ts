// Refine the Tiny Dungeon adventurer (Kenney, CC0), preserving the original
// 16px silhouette, eye placement and warm brown hair in both views.
export const HERO_ROWS = [
  '......AAAAA.....',
  '....AAACCCAA....',
  '...AAACBHBAAA...',
  '..AAACBHHBCAAA..',
  '..AACBHBBBBCAA..',
  '..AABBDBBBDBAA..',
  '..AABDDDDDDDAA..',
  '..AADDEDDDEDAA..',
  '..AAFDEFFFEFAA..',
  '..AACFFDDDFBAA..',
  '.AAADCTJJTTDAAA.',
  'AACDDDATGADDDCAA',
  'AACDFDDBBDDFDCAA',
  'AAFDACCGCCCADFAA',
  'AAAACBCAACBCAAAA',
  '.AAAABBAABBAAAA.',
];

export const HERO_COLORS = {
  A: 0x3f2631, B: 0xbd6c4a, C: 0x763b36, D: 0xf7c282,
  E: 0x262b44, F: 0xe19a65, H: 0xe08c50,
  T: 0x23626a, J: 0x58c8b1, G: 0xffd26a,
};

// Fixed-size action cels keep the feet and physics body anchored.
export const WINDUP_ROWS = [
  '................',
  ...HERO_ROWS.slice(0,9).map(row => row.slice(1)+'.'),
  '.AACFFDDDFBAAAA.',
  'AADDDTJJTTAADDA.',
  'ACDFDATGACDDFFA.',
  'AACCAACGCCAACAA.',
  'AAACBCAAAACBCAA.',
  '.AAABBAAAABBAAA.',
];

export const STRIKE_ROWS = [
  ...HERO_ROWS.slice(0,8).map(row => '..'+row.slice(0,14)),
  '....AAFDEFFFEFAA',
  '...AAACFFDDDFBAA',
  '.AAACTTJJTTDDDDD',
  'AACDDDATGADDDFFF',
  'ACDDFACBBCACAAAA',
  'AACAACCGCCCAAAA.',
  '.AACBCAAAACBCAA.',
  '..ABBAAAAABBAAA.',
];
