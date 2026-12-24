export interface GiftItem {
  type: 'wish' | 'finale';
  title: string;
  message: string;
  style: { box: number; ribbon: number; tagAccent: string; w: number; h: number; d: number };
}
const s = (box: number, ribbon: number, tagAccent: string, w: number, h: number, d: number) =>
  ({ box, ribbon, tagAccent, w, h, d });

export const GIFTS: GiftItem[] = [
  { type: 'wish', title: 'A Season of Happiness', style: s(0xb3203a, 0xf6d896, '#b3203a', 0.72, 0.6, 0.72),
     message: "Merry Christmas, [Name]! May your days be filled with genuine laughter, beautiful memories, good food, and countless little reasons to smile. You deserve all the happiness this season has to offer." },
  { type: 'wish', title: 'More Than Just Gifts', style: s(0x1e4f8f, 0xdcebff, '#1e4f8f', 0.66, 0.5, 0.66),
     message: "[Name], I hope life gifts you with things money can't buy: peace of mind, genuine friendships, good health, endless love, and happiness that stays long after Christmas is over." },
  { type: 'wish', title: 'A Little Extra Magic', style: s(0xe08ba0, 0xfff3e2, '#c46c86', 0.62, 0.66, 0.62),
     message: "Merry Christmas, [Name]! May this season surprise you in the best ways, bring your heart peace, and fill your days with unexpected blessings and beautiful moments." },
  { type: 'wish', title: 'Cheers to 2026', style: s(0x14603f, 0xf2cf7d, '#14603f', 0.74, 0.54, 0.66),
     message: "[Name], as 2026 comes to an end, I hope you can look back and appreciate how far you've come. Whatever the year brought your way, I hope you find reasons to be proud of yourself." },
  { type: 'wish', title: 'Hello, 2027!', style: s(0xc8861f, 0x8a1c30, '#c8861f', 0.7, 0.58, 0.7),
     message: "[Name], here's to a 2027 filled with bigger opportunities, answered prayers, exciting adventures, personal growth, and achievements that make you smile. May this next chapter be everything you hope for and more!" },
  { type: 'wish', title: 'The Gift of Good People', style: s(0x5b3c92, 0xf4b6c7, '#5b3c92', 0.62, 0.62, 0.62),
     message: "[Name], may you always be surrounded by people who genuinely care about you, friendships that feel like home, and people who make life a little brighter just by being around." },
  { type: 'wish', title: 'A Peaceful Christmas', style: s(0xf2ece4, 0xb3203a, '#8a1c30', 0.72, 0.52, 0.72),
     message: "[Name], whatever this year has brought your way, I hope you get to slow down, breathe, laugh a little louder, worry a little less, and enjoy the beautiful moments this Christmas has to offer." },
  { type: 'wish', title: 'Unlimited Blessings', style: s(0x17808a, 0xfff0c2, '#17808a', 0.64, 0.56, 0.64),
     message: "Merry Christmas, [Name]! May your worries be few, your blessings be plenty, your opportunities be endless, and your smile have a thousand reasons to show up." },
  { type: 'finale', title: 'A Beautiful Reminder', style: s(0xf4e6c8, 0xd4a23c, '#d4a23c', 0.95, 0.78, 0.95),
     message: "[Name], never forget that you are appreciated, valued, and capable of amazing things. I hope this Christmas reminds you just how special you are and how much goodness you deserve." },
];
