import { RARITY_META, getItemMeta } from '../cargoGrid';
import { HULLS } from '../data';
import { HullId, RarityTier, ShapeMatrix } from '../types';

type Palette = Record<string, string>;

interface PixelSpriteSpec {
  palette: Palette;
  grid: string[]; // 16x16 or 20x20 rows
}

const iconUrlCache = new Map<string, string>();

const COMMODITY_SPRITES: Record<string, PixelSpriteSpec> = {
  ore: {
    palette: {
      '.': '',
      K: '#090d16',
      D: '#334155',
      M: '#64748b',
      L: '#94a3b8',
      H: '#cbd5e1',
      R: '#b45309',
      O: '#f59e0b',
    },
    grid: [
      '................',
      '.....KKKK.......',
      '....KMHHMK......',
      '...KMHHHLLK.....',
      '..KMMHLLMDMK....',
      '..KDMLLDRODK....',
      '.KDDMMRRODDMK...',
      '.KDMMLDDDDMMK...',
      '.KDDMMLMMDDRK...',
      '..KDDMMMDRROK...',
      '..KDDDDDDRRMK...',
      '...KDDDDDMMK....',
      '....KDDDDDK.....',
      '.....KKKKK......',
      '................',
      '................',
    ],
  },
  crystals: {
    palette: {
      '.': '',
      K: '#040914',
      B: '#0369a1',
      C: '#0ea5e9',
      T: '#2dd4bf',
      L: '#7dd3fc',
      W: '#f0fdfa',
    },
    grid: [
      '................',
      '.......KK.......',
      '......KWWK......',
      '.....KWLWK......',
      '....KWLLCWK.....',
      '...KKWLCCTKK....',
      '..KWLKLCCTKCK...',
      '..KLCKLCCCKCK...',
      '.KLLCKTCCCTCBK..',
      '.KCCCKTTTTCBBK..',
      '.KCBBCBBBBBBK...',
      '..KBBBBBBBBK....',
      '..KKKKKKKKKK....',
      '................',
      '................',
      '................',
    ],
  },
  fuel: {
    palette: {
      '.': '',
      K: '#070b14',
      D: '#334155',
      S: '#64748b',
      L: '#94a3b8',
      O: '#d97706',
      G: '#fbbf24',
      Y: '#fef08a',
      C: '#38bdf8',
      W: '#e0f2fe',
    },
    grid: [
      '................',
      '.....KKKKKK.....',
      '....KLLLLLLK....',
      '....KSSSSSSK....',
      '...KKOOOOOOKK...',
      '...KOGGGGGGYK...',
      '...KOGCCCCGYK...',
      '...KOGCWWCGYK...',
      '...KOGCCCCGYK...',
      '...KOGGGGGGYK...',
      '...KOOOOOOOOK...',
      '...KDDDDDDDDK...',
      '....KSSSSSSK....',
      '....KKKKKKKK....',
      '................',
      '................',
    ],
  },
  tech: {
    palette: {
      '.': '',
      K: '#060a12',
      E: '#065f46',
      G: '#10b981',
      T: '#34d399',
      D: '#1e293b',
      C: '#38bdf8',
      Y: '#fbbf24',
      W: '#f8fafc',
    },
    grid: [
      '................',
      '..K.K.K..K.K.K..',
      '..KKKKKKKKKKKK..',
      '.KEGGGGGGGGGGGK.',
      '.KGYGDDDDDDGTGK.',
      '.KGGGDDDDDDGGGK.',
      '.KEGGDDCCDDGGGK.',
      '.KGGGDCWWCDGTGK.',
      '.KEGGDDCCDDGGGK.',
      '.KGGGDDDDDDGGGK.',
      '.KGYGDDDDDDGTGK.',
      '.KEEEEEEEEEEEGK.',
      '..KKKKKKKKKKKK..',
      '..Y.Y.Y..Y.Y.Y..',
      '................',
      '................',
    ],
  },
  luxury: {
    palette: {
      '.': '',
      K: '#0a0714',
      R: '#881337',
      M: '#e11d48',
      P: '#fb7185',
      G: '#f59e0b',
      Y: '#fde047',
      W: '#fff1f2',
    },
    grid: [
      '................',
      '................',
      '..KKKKKKKKKKKK..',
      '.KRMMMMGGMMMMRK.',
      '.KMPPPPYYPPPPMK.',
      '.KMPWWPYYPWWPMK.',
      '.KRMMMMGGMMMMRK.',
      '.KRRRRRYYRRRRRK.',
      '.KRMMMMGGMMMMRK.',
      '.KMPPPPYYPPPPMK.',
      '.KRRRRRYYRRRRRK.',
      '..KKKKKKKKKKKK..',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  contraband: {
    palette: {
      '.': '',
      K: '#09060e',
      D: '#1e1b2e',
      R: '#9f1239',
      C: '#f43f5e',
      M: '#e879f9',
      W: '#fdf4ff',
      Y: '#fbbf24',
    },
    grid: [
      '................',
      '...KKKKKKKKKK...',
      '..KDDDDDDDDDDK..',
      '..KDRRRRRRRRDK..',
      '..KRCYCCCCYCRK..',
      '..KRCWWWWWWCRK..',
      '..KDRMMMMMMRDK..',
      '..KDRMWWWWMDDK..',
      '..KDRMMMMMMRDK..',
      '..KRCYCCCCYCRK..',
      '..KDRRRRRRRRDK..',
      '..KDDDDDDDDDDK..',
      '...KKKKKKKKKK...',
      '................',
      '................',
      '................',
    ],
  },
  data_drive: {
    palette: {
      '.': '',
      K: '#050914',
      B: '#1e3a8a',
      S: '#3b82f6',
      C: '#38bdf8',
      W: '#e0f2fe',
      Y: '#fbbf24',
      D: '#0f172a',
    },
    grid: [
      '................',
      '...KKKKKKKKKK...',
      '..KBBBBBBBBBBK..',
      '..KBCCCCCCCCBK..',
      '..KBCWWWWWWCBK..',
      '..KBCCCCCCCCBK..',
      '..KBBBBBBBBBBK..',
      '..KDDDDDDDDDDK..',
      '..KDDCCDDCCDDK..',
      '..KDDDDDDDDDDK..',
      '..KBBBYYYYBBBK..',
      '..KBBBYYYYBBBK..',
      '...KKKKKKKKKK...',
      '................',
      '................',
      '................',
    ],
  },
  machinery: {
    palette: {
      '.': '',
      K: '#080b12',
      D: '#334155',
      S: '#64748b',
      L: '#cbd5e1',
      O: '#d97706',
      Y: '#fbbf24',
      C: '#38bdf8',
    },
    grid: [
      '................',
      '..KKKKK.........',
      '.KYYYYYK........',
      '.KYOOOYK........',
      '.KYSSSYK........',
      '.KYDDDYK........',
      '.KYSSSYKKKKKK...',
      '.KYYYYYSSSSSSK..',
      '.KOOOOYDDCCDDK..',
      '.KYYYYYSSSSSSK..',
      '.KLLLLLDDDDDDK..',
      '..KKKKKKKKKKKK..',
      '...KSSSK..KSSK..',
      '...KKKKK..KKKK..',
      '................',
      '................',
    ],
  },
  reactors: {
    palette: {
      '.': '',
      K: '#070512',
      P: '#581c87',
      V: '#a855f7',
      M: '#e879f9',
      W: '#faf5ff',
      G: '#f59e0b',
      Y: '#fde047',
      D: '#1e293b',
    },
    grid: [
      '................',
      '.KKKKKKKKKKKKKK.',
      '.KGGGGGGGGGGGGK.',
      '.KGPYYYYYYYYPGK.',
      '.KGPVVWWWWVVPGK.',
      '.KGPYYYYYYYYPGK.',
      '.KKKKKKKKKKKKKK.',
      '....KPVMMVPK....',
      '....KPVWWVPK....',
      '....KPVMMVPK....',
      '....KDDDDDDK....',
      '....KGGGGGGK....',
      '.....KKKKKK.....',
      '................',
      '................',
      '................',
    ],
  },
};

const PART_SPRITES: Record<string, PixelSpriteSpec> = {
  wp_pulse: {
    palette: {
      '.': '',
      K: '#050914',
      D: '#1e293b',
      S: '#64748b',
      L: '#cbd5e1',
      B: '#0284c7',
      C: '#38bdf8',
      W: '#e0f2fe',
    },
    grid: [
      '................',
      '................',
      '................',
      '....KKKKK.......',
      '...KSSSSSKKKKK..',
      '..KLLSSSSCCCCWK.',
      '.KDDSSBBBWWWWWK.',
      '.KDDSSBBBCCCCWK.',
      '..KLLSSSSKKKKK..',
      '...KDDDDK.......',
      '....KKKK........',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  wp_repeater: {
    palette: {
      '.': '',
      K: '#050914',
      D: '#1e293b',
      S: '#64748b',
      T: '#14b8a6',
      C: '#5eead4',
      W: '#f0fdfa',
    },
    grid: [
      '................',
      '................',
      '...KKKKKKKKKK...',
      '..KSSSTTTTCCCWK.',
      '..KDDDTTTTWWWWK.',
      '..KSSSSSSSSSSK..',
      '..KDDDDDDDDDK...',
      '..KSSSTTTTCCCWK.',
      '..KDDDTTTTWWWWK.',
      '..KKKKKKKKKK....',
      '..KDDDDK........',
      '..KSSSDK........',
      '...KKKK.........',
      '................',
      '................',
      '................',
    ],
  },
  wp_plasma: {
    palette: {
      '.': '',
      K: '#09070f',
      D: '#334155',
      S: '#64748b',
      O: '#d97706',
      G: '#fbbf24',
      Y: '#fef08a',
      W: '#ffffff',
    },
    grid: [
      '................',
      '................',
      '...KKKKKKKK.....',
      '..KSSSSSSSSKK...',
      '.KSDDOGGGOOSSK..',
      '.KSDGGYYYGGSSWK.',
      '.KSDGYWWWYGSWWK.',
      '.KSDGGYYYGGSSWK.',
      '.KSDDOGGGOOSSK..',
      '..KDDDDDDDDKK...',
      '...KKKKKKKK.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  wp_rail: {
    palette: {
      '.': '',
      K: '#080510',
      D: '#1e293b',
      S: '#94a3b8',
      R: '#be123c',
      C: '#f43f5e',
      M: '#e879f9',
      W: '#fff1f2',
    },
    grid: [
      '................',
      '................',
      '................',
      '..KKKKKKKKKKKK..',
      '.KSSDDDDDDSSSK..',
      '.KSRRRRRRCCCCWK.',
      'KDDMMMMMMWWWWWWK',
      '.KSRRRRRRCCCCWK.',
      '.KSSDDDDDDSSSK..',
      '..KKKKKKKKKKKK..',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  sh_deflector: {
    palette: {
      '.': '',
      K: '#050914',
      D: '#1e293b',
      B: '#0284c7',
      C: '#38bdf8',
      L: '#7dd3fc',
      W: '#e0f2fe',
    },
    grid: [
      '................',
      '.....KKKKKK.....',
      '....KLLLLLLK....',
      '...KLCWWWWCLK...',
      '..KLCWCCCCWCLK..',
      '..KBCBBBBBBCBK..',
      '..KBCBBBBBBCBK..',
      '..KLCWCCCCWCLK..',
      '...KLCCCCCCLK...',
      '....KBBBBBBK....',
      '.....KDDDDK.....',
      '......KKKK......',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  sh_aegis: {
    palette: {
      '.': '',
      K: '#050e0a',
      E: '#065f46',
      G: '#22c55e',
      L: '#4ade80',
      W: '#dcfce7',
      S: '#64748b',
    },
    grid: [
      '................',
      '....KKKKKKKK....',
      '...KLLLLLLLLK...',
      '..KLGGGGGGGGLK..',
      '..KLGWWWWWWGLK..',
      '..KLGWEEEEWGLK..',
      '..KLGWEWWEEGLK..',
      '..KLGWEWWEEGLK..',
      '..KLGWEEEEWGLK..',
      '...KLGGGGGGGLK..',
      '....KLGGGGGLK...',
      '.....KSSSSSK....',
      '......KKKKK.....',
      '................',
      '................',
      '................',
    ],
  },
  sh_flux: {
    palette: {
      '.': '',
      K: '#0a0812',
      O: '#b45309',
      G: '#fbbf24',
      Y: '#fef08a',
      W: '#ffffff',
      C: '#38bdf8',
      D: '#1e293b',
    },
    grid: [
      '................',
      '.KKKKKKKKKKKKKK.',
      '.KGGGGGGGGGGGGK.',
      '.KGYWWWWWWWWYGK.',
      '.KGYCCCCCCCCYGK.',
      '.KGOOOOOOOOOOGK.',
      '..KKKKKKKKKKKK..',
      '.....KGGGGK.....',
      '.....KGYWYK.....',
      '.....KGOOGK.....',
      '.....KDDDDK.....',
      '......KKKK......',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  ar_alloy: {
    palette: {
      '.': '',
      K: '#080c14',
      D: '#334155',
      M: '#64748b',
      L: '#94a3b8',
      H: '#e2e8f0',
    },
    grid: [
      '................',
      '................',
      '..KKKKKKKKKKKK..',
      '.KHHHHHHHHHHHHK.',
      '.KHMMMMMMMMMMHK.',
      '.KHMLLMMMMLLMMK.',
      '.KHMLLMMMMLLMMK.',
      '.KHMMMMMMMMMMDK.',
      '.KHDDDDDDDDDDDK.',
      '.KDDDDDDDDDDDDK.',
      '..KKKKKKKKKKKK..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  ar_reactive: {
    palette: {
      '.': '',
      K: '#060c0f',
      D: '#1e293b',
      S: '#64748b',
      G: '#10b981',
      L: '#6ee7b7',
      Y: '#fbbf24',
    },
    grid: [
      '................',
      '..KKKKKKKKKKKK..',
      '.KSSSSKGGKSSSSK.',
      '.KSDDSKLLKSDDSK.',
      '.KSSSSKGGKSSSSK.',
      '.KKKKKKYYKKKKKK.',
      '.KGGGGKDDKGGGGK.',
      '.KGLLGKSSKGLLGK.',
      '.KGGGGKDDKGGGGK.',
      '.KDDDDKYYKDDDDK.',
      '..KKKKKKKKKKKK..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  ar_titan: {
    palette: {
      '.': '',
      K: '#060914',
      D: '#1e293b',
      B: '#1d4ed8',
      C: '#38bdf8',
      S: '#94a3b8',
      G: '#fbbf24',
      Y: '#fef08a',
    },
    grid: [
      '................',
      '.KKKKKKKKKKKKKK.',
      '.KGGGGGGGGGGGGK.',
      '.KGBBBBBBBBBBGK.',
      '.KGBSSSSSSSSBGK.',
      '.KGBSYCCCCYSBGK.',
      '.KGBSYCCCCYSBGK.',
      '.KGBSSSSSSSSBGK.',
      '.KGBBBBBBBBBBGK.',
      '.KGDDDDDDDDDDGK.',
      '.KKKKKKKKKKKKKK.',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  en_ion: {
    palette: {
      '.': '',
      K: '#050914',
      D: '#1e293b',
      S: '#64748b',
      L: '#cbd5e1',
      B: '#0284c7',
      C: '#38bdf8',
      W: '#e0f2fe',
    },
    grid: [
      '................',
      '....KKKKKKKK....',
      '...KLLLLLLLLK...',
      '...KSSSSSSSSK...',
      '...KDDDDDDDDK...',
      '..KSSSSSSSSSSK..',
      '..KBBBBBBBBBBK..',
      '..KCCCCCCCCCCK..',
      '...KCCCCCCCCK...',
      '...KCWWWWWWCK...',
      '....KCCWWCCK....',
      '.....KCCCCK.....',
      '......KKKK......',
      '................',
      '................',
      '................',
    ],
  },
  en_afterburner: {
    palette: {
      '.': '',
      K: '#0a0710',
      D: '#334155',
      S: '#94a3b8',
      R: '#ea580c',
      O: '#f59e0b',
      Y: '#fde047',
      W: '#ffffff',
    },
    grid: [
      '................',
      '..KKKKK.........',
      '.KSSSSSK........',
      '.KSDDDSK........',
      '.KSSSSSKKKKK....',
      '.KDDDDDSSSSSK...',
      '.KRRRRROOOOOOK..',
      '.KROYYYWYYYYOK..',
      '.KRRRRROOOOOOK..',
      '..KKKKKKKKKKKK..',
      '....KYYK..KYYK..',
      '....KKKK..KKKK..',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  en_vector: {
    palette: {
      '.': '',
      K: '#080512',
      D: '#1e293b',
      S: '#94a3b8',
      P: '#7e22ce',
      V: '#c084fc',
      M: '#f0abfc',
      W: '#ffffff',
    },
    grid: [
      '................',
      '.....KKKKKK.....',
      '....KPPPPPPK....',
      '....KPVVVVPK....',
      '..KKKPVWWVPKKK..',
      '.KSSSSPMMPSSSSK.',
      '.KSDDDPPPPDDDSK.',
      '.KSVVVMMMMVVVSK.',
      '.KPVVWWWWWWVVPK.',
      '..KKKKKKKKKKKK..',
      '...KMMK..KMMK...',
      '....KK....KK....',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  sup_dampener: {
    palette: {
      '.': '',
      K: '#050a14',
      S: '#64748b',
      L: '#cbd5e1',
      T: '#14b8a6',
      C: '#5eead4',
      W: '#f0fdfa',
    },
    grid: [
      '................',
      '....KKKKKKKK....',
      '...KCCCCCCCCK...',
      '..KCTTTTTTTTCK..',
      '..KCTKLLLLKTCK..',
      '.KCTKLSWWWLKTCK.',
      '.KCTKLSWWWLKTCK.',
      '.KCTKLSSSSLKTCK.',
      '..KCTKLLLLKTCK..',
      '..KCTTTTTTTTCK..',
      '...KCCCCCCCCK...',
      '....KKKKKKKK....',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  sup_mining: {
    palette: {
      '.': '',
      K: '#080a12',
      D: '#334155',
      O: '#d97706',
      Y: '#fbbf24',
      C: '#5eead4',
      W: '#ffffff',
    },
    grid: [
      '................',
      '................',
      '..KKKKKKKK......',
      '.KYYYYYYYYKK....',
      '.KYOOOOOOYCCKK..',
      '.KYDDDDDDYWWWWK.',
      '.KYOOOOOOYCCKK..',
      '.KYYYYYYYYKK....',
      '..KKKKKKKK......',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  sup_scanner: {
    palette: {
      '.': '',
      K: '#050b12',
      D: '#1e293b',
      S: '#94a3b8',
      G: '#10b981',
      L: '#4ade80',
      C: '#38bdf8',
      W: '#e0f2fe',
    },
    grid: [
      '................',
      '..KKKKK.........',
      '.KSSSSSK........',
      '.KSDCCSK........',
      '.KSCWCSKKKK.....',
      '.KSDCCSGLLGK....',
      '.KSSSSSGGGGK....',
      '.KDDDDDDDDDK....',
      '..KGGGGGGGGK....',
      '...KKKKKKKK.....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  sup_cloak: {
    palette: {
      '.': '',
      K: '#070512',
      D: '#1e1b4b',
      P: '#6b21a8',
      V: '#a855f7',
      C: '#38bdf8',
      W: '#f5f3ff',
    },
    grid: [
      '................',
      '................',
      '..KKKKKKKKKKKK..',
      '.KDDDDPPPPDDDDK.',
      '.KDVVVWWWWVVVDK.',
      '.KDVCWWWWWWCVDK.',
      '.KDVVVPPPPVVVDK.',
      '.KDDDDDDDDDDDDK.',
      '..KKKKKKKKKKKK..',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  sup_hyper: {
    palette: {
      '.': '',
      K: '#050914',
      B: '#1e40af',
      C: '#38bdf8',
      L: '#7dd3fc',
      W: '#ffffff',
      S: '#64748b',
    },
    grid: [
      '................',
      '..KKKKKKKKKKKK..',
      '.KSSCCCCCCCCSSK.',
      '.KSBBWWWWWWBBSK.',
      '.KCBWLLLLLLWBCK.',
      '.KCBWLWWWWLWBCK.',
      '.KCBWLWWWWLWBCK.',
      '.KCBWLLLLLLWBCK.',
      '.KSBBWWWWWWBBSK.',
      '.KSSCCCCCCCCSSK.',
      '..KKKKKKKKKKKK..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  sup_warp: {
    palette: {
      '.': '',
      K: '#080514',
      P: '#6b21a8',
      V: '#c084fc',
      M: '#f0abfc',
      G: '#f59e0b',
      Y: '#fde047',
      W: '#ffffff',
    },
    grid: [
      '................',
      '.KKKKKKKKKKKKKK.',
      '.KGGGGGGGGGGGGK.',
      '.KGYVVWWWWVVYGK.',
      '.KGYVMMWWMMVYGK.',
      '.KGGGGGGGGGGGGK.',
      '..KKKKKKKKKKKK..',
      '....KPVVVVPK....',
      '....KPVWWVPK....',
      '....KPPPPPPK....',
      '.....KKKKKK.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  sup_tractor: {
    palette: {
      '.': '',
      K: '#050a14',
      D: '#1e293b',
      S: '#64748b',
      L: '#cbd5e1',
      T: '#0d9488',
      C: '#2dd4bf',
      B: '#38bdf8',
      W: '#f0fdfa',
    },
    grid: [
      '................',
      '..KKKKK.........',
      '.KLLLLSK........',
      '.KLDDDSKK.......',
      '.KSDTTTCKK..KK..',
      '.KSDTCWWCBK.KCK.',
      '.KSDTCWWCBK.KWK.',
      '.KSDTTTCKK..KCK.',
      '.KLDDDSKK...KK..',
      '.KLLLLSK........',
      '..KKKKK....KK...',
      '...........KCK..',
      '...........KWK..',
      '...........KK...',
      '................',
      '................',
    ],
  },
  sup_tractor_heavy: {
    palette: {
      '.': '',
      K: '#050a14',
      D: '#1e293b',
      S: '#64748b',
      L: '#cbd5e1',
      O: '#d97706',
      G: '#fbbf24',
      C: '#38bdf8',
      T: '#5eead4',
      W: '#ffffff',
    },
    grid: [
      '................',
      '.KKKKKKKK.......',
      '.KGGGGGGSK......',
      '.KGOOOODSKK.....',
      '.KSDDDTTCCKK.KK.',
      '.KSDDTWWWWCK.KTK',
      '.KSDDTWWWWCK.KWK',
      '.KSDDDTTCCKK.KTK',
      '.KGOOOODSKK..KK.',
      '.KGGGGGGSK......',
      '.KKKKKKKK..KK...',
      '..KGGK.....KCK..',
      '..KDDK.....KWK..',
      '..KKKK.....KK...',
      '................',
      '................',
    ],
  },
  dr_mining: {
    palette: {
      '.': '',
      K: '#070a12',
      Y: '#f59e0b',
      L: '#fde047',
      D: '#475569',
      S: '#94a3b8',
      C: '#38bdf8',
      W: '#f8fafc',
    },
    grid: [
      '................',
      '.....KKKKKK.....',
      '....KYYYYYYK....',
      '...KYLLLLLLYK...',
      '..KDYYYYYYYYDK..',
      '.KSSDDDDDDDDSSK.',
      '.KSDCCCCCCCCDSK.',
      '.KSDCWCCCCWCDSK.',
      '.KSSDDDDDDDDSSK.',
      '..KDSSSSSSSSDK..',
      '...KDK....KDK...',
      '..KYK......KYK..',
      '..KWK......KWK..',
      '...K........K...',
      '................',
      '................',
    ],
  },
  dr_combat: {
    palette: {
      '.': '',
      K: '#09060d',
      R: '#dc2626',
      L: '#fb7185',
      D: '#1e293b',
      S: '#64748b',
      O: '#fbbf24',
      W: '#fff1f2',
    },
    grid: [
      '................',
      '......KKKK......',
      '.....KRRRRK.....',
      '....KRLLLLRK....',
      '..KKKDDDDDDKKK..',
      '.KRRRDDDDDDRRRK.',
      '.KRLSDWOOOWDSRK.',
      '.KRRRDDDDDDRRRK.',
      '..KKKDDDDDDKKK..',
      '...KSS....SSK...',
      '..KRRK....KRRK..',
      '..KWK......KWK..',
      '...K........K...',
      '................',
      '................',
      '................',
    ],
  },
  dr_repair: {
    palette: {
      '.': '',
      K: '#050c0a',
      G: '#16a34a',
      L: '#4ade80',
      W: '#f0fdf4',
      D: '#1e293b',
      S: '#94a3b8',
      T: '#2dd4bf',
    },
    grid: [
      '................',
      '.....KKKKKK.....',
      '....KGGGGGGK....',
      '...KGLWWWWLGK...',
      '..KDDGWWWWGDDK..',
      '.KSSGGGGGGGGSSK.',
      '.KSDDLWWWWLDDsK.'.replace('s', 'S'),
      '.KSDDGWWWWGDDSK.',
      '.KSSDDDDDDDDSSK.',
      '..KTTDDDDDDTTK..',
      '...KK......KK...',
      '..KLLK....KLLK..',
      '...KK......KK...',
      '................',
      '................',
      '................',
    ],
  },
};

const HULL_SPRITES: Record<HullId, PixelSpriteSpec> = {
  scout: {
    palette: {
      '.': '',
      K: '#060a14',
      D: '#1e293b',
      M: '#475569',
      L: '#94a3b8',
      C: '#38bdf8',
      W: '#e0f2fe',
      O: '#f97316',
      Y: '#fde047',
    },
    grid: [
      '....................',
      '....................',
      '......KK............',
      '.....KMDK...........',
      '....KMMMDKK.........',
      '...KMMMMMDDKK.......',
      '.KOOKMMMMMMMDDKK....',
      '.KYYKMMLLLLLLLDDKK..',
      '.KOOKMLLCCCCCCLLMDK.',
      '..KKKMLLCCWWWCLLMMK.',
      '..KKKMLLCCCCCCLLMDK.',
      '.KOOKMMLLLLLLLDDKK..',
      '.KYYKMMMMMMMDDKK....',
      '...KMMMMMDDKK.......',
      '....KMMMDKK.........',
      '.....KMDK...........',
      '......KK............',
      '....................',
      '....................',
      '....................',
    ],
  },
  freighter: {
    palette: {
      '.': '',
      K: '#070a12',
      D: '#334155',
      M: '#64748b',
      L: '#cbd5e1',
      A: '#d97706',
      Y: '#fbbf24',
      C: '#38bdf8',
      W: '#e0f2fe',
      O: '#f97316',
    },
    grid: [
      '....................',
      '....KKKKKKKKKKKK....',
      '...KDDDDDDDDDDDDKK..',
      '..KDMAAAAAMMAAAAADK.',
      '.KOOKMYYYYMMYYYYMDK.',
      '.KYYKMAAAAMMAAAALDK.',
      '.KOOKMMMMMMMMMMMLCCK',
      '..KKKDMLLLLLLLLLLCWK',
      '.KOOKDMLLLLLLLLLLCWK',
      '.KYYKDMLLLLLLLLLLCWK',
      '.KOOKDMLLLLLLLLLLCWK',
      '..KKKMMMMMMMMMMMLCCK',
      '.KOOKMAAAAMMAAAALDK.',
      '.KYYKMYYYYMMYYYYMDK.',
      '..KDMAAAAAMMAAAAADK.',
      '...KDDDDDDDDDDDDKK..',
      '....KKKKKKKKKKKK....',
      '....................',
      '....................',
      '....................',
    ],
  },
  corvette: {
    palette: {
      '.': '',
      K: '#050814',
      D: '#1e1b4b',
      P: '#3730a3',
      M: '#475569',
      L: '#94a3b8',
      C: '#2dd4bf',
      W: '#f0fdfa',
      R: '#f43f5e',
      O: '#fbbf24',
    },
    grid: [
      '....................',
      '.......KKK..........',
      '......KPRPK.........',
      '....KKMPPPMKK.......',
      '...KMPPPPPPPDKK.....',
      '.KOOKMPMMMMMPDDKK...',
      '.KOWKMLLLLLLLPPDDKK.',
      '..KKKMLLCCCCCCLLMDDK',
      '.KOOKMLLCCWWWCLLMCCK',
      '.KOWKMLLCCWWWCLLMCCK',
      '..KKKMLLCCCCCCLLMDDK',
      '.KOOKMLLLLLLLPPDDKK.',
      '.KOWKMPMMMMMPDDKK...',
      '...KMPPPPPPPDKK.....',
      '....KKMPPPMKK.......',
      '......KPRPK.........',
      '.......KKK..........',
      '....................',
      '....................',
      '....................',
    ],
  },
};

const CREW_SPRITES: Record<string, PixelSpriteSpec> = {
  crew_nav: {
    palette: {
      '.': '',
      K: '#060a14',
      H: '#9a3412',
      A: '#c2410c',
      S: '#fed7aa',
      D: '#fdba74',
      V: '#38bdf8',
      W: '#e0f2fe',
      B: '#0f172a',
      C: '#0284c7',
      L: '#7dd3fc',
    },
    grid: [
      '......KKKKKKKK......',
      '....KKHHHHHHHHKK....',
      '...KHHAAAAAAAAHHK...',
      '..KHAAHHHHHHHHAAHK..',
      '..KHAKKKKKKKKKKAHK..',
      '..KHKVVVVVVVVVVKHK..',
      '..KHKVWWVVVVWWVKHK..',
      '..KHKVVVVVVVVVVKHK..',
      '...KKSSSSSSSSSSKK...',
      '...KKSSSDDDDSSSKK...',
      '....KSSSSSSSSSSK....',
      '....KKSSSSSSSSKK....',
      '...KBBCCCCCCCCBBK...',
      '..KBCCCCCCCCCCCCBK..',
      '..KBCCLLLLLLLLCCBK..',
      '..KBCCCCCCCCCCCCBK..',
      '.KBBCCCCCCCCCCCCBBK.',
      '.KBBBBCCCCCCCCBBBBK.',
      '....................',
      '....................',
    ],
  },
  crew_gunner: {
    palette: {
      '.': '',
      K: '#09060e',
      H: '#dc2626',
      R: '#991b1b',
      S: '#e7c6a5',
      D: '#c29b75',
      E: '#1e293b',
      G: '#fbbf24',
      Y: '#fef08a',
      M: '#64748b',
      V: '#be123c',
    },
    grid: [
      '.......KKKKKK.......',
      '......KHHHHHHK......',
      '.....KHHHHHHHHK.....',
      '....KRRRRRRRRRRK....',
      '...KSSSSSSSSSSSSK...',
      '...KSSSSSSSSSSSSK...',
      '...KSEEKSSSSKGGGK...',
      '...KSEEKSSSSKGYGK...',
      '...KSSSSSSSSKKKKK...',
      '...KSSSDDDDDDSSSK...',
      '....KSSDDDDDDSSK....',
      '...KKMMMMMMMMMMKK...',
      '..KMMVVVVVVVVVVMMK..',
      '..KMVVVGGGGGGVVVMK..',
      '.KMMVVVRRRRRRVVVMMK.',
      '.KMMVVVVVVVVVVVVMMK.',
      '.KMMMMMMMMMMMMMMMMK.',
      '.KKKKKKKKKKKKKKKKKK.',
      '....................',
      '....................',
    ],
  },
  crew_shield: {
    palette: {
      '.': '',
      K: '#050a14',
      H: '#1e293b',
      B: '#334155',
      S: '#fde6cd',
      D: '#e8bfa0',
      E: '#0f172a',
      C: '#2dd4bf',
      W: '#f8fafc',
      L: '#cbd5e1',
      T: '#0d9488',
    },
    grid: [
      '......KKKKKKKK......',
      '....KKHHHHHHHHKK....',
      '...KHHBBBBBBBBHHK...',
      '..KHBHHHHHHHHHHBHK..',
      '..KHSSSSSSSSSSSSHK..',
      '..KCSSSSSSSSSSSSCK..',
      '..KCSEESSSSSSEESCK..',
      '..KCSSSSSSSSSSSSCK..',
      '...KSSSDDDDDDSSSK...',
      '...KCSSDDDDDDSSCK...',
      '....KKSSSSSSSSKK....',
      '...KWWTTTTTTTTWWK...',
      '..KWWWWCCCCCCCCWWK..',
      '..KWWWWWWWWWWWWWWK..',
      '.KLLWWWWWWCCWWWWLLK.',
      '.KLLWWWWWWWWWWWWLLK.',
      '.KLLWWWWWWWWWWWWLLK.',
      '.KKKKKKKKKKKKKKKKKK.',
      '....................',
      '....................',
    ],
  },
  crew_broker: {
    palette: {
      '.': '',
      K: '#090812',
      H: '#475569',
      L: '#94a3b8',
      S: '#d6a985',
      D: '#b0805c',
      G: '#fbbf24',
      Y: '#fef08a',
      C: '#38bdf8',
      P: '#312e81',
      B: '#1e1b4b',
    },
    grid: [
      '.....KKKKKKKKKK.....',
      '....KLLLLLLLLLLK....',
      '...KHHHHHHHHHHHHK...',
      '...KSSSSSSSSSSSSK...',
      '...KSKKKSSSSKEESK...',
      '...KSKYKSSSSKSSSK...',
      '...KSHHHHHHHHHHSK...',
      '...KSHLLLLLLLLHSK...',
      '...KSHHHHHHHHHHSK...',
      '....KHHHHHHHHHHK....',
      '...KKPPPPPPPPPPKK...',
      '..KGGPPPPCCPPPPGGK..',
      '..KGGPPPPYYPPPPGGK..',
      '.KBBBPPPPPPPPPBBBBK.',
      '.KBBBPPGGGGGGPPBBBK.',
      '.KBBBPPPPPPPPPPBBBK.',
      '.KKKKKKKKKKKKKKKKKK.',
      '....................',
      '....................',
      '....................',
    ],
  },
};

function renderSpecToDataUrl(spec: PixelSpriteSpec, rotation: 0 | 1 | 2 | 3 = 0): string {
  const rows = spec.grid.length;
  const cols = spec.grid[0]?.length ?? 16;
  const canvas = document.createElement('canvas');
  canvas.width = rotation % 2 === 1 ? rows : cols;
  canvas.height = rotation % 2 === 1 ? cols : rows;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;

  ctx.save();
  if (rotation === 1) {
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
  } else if (rotation === 2) {
    ctx.translate(canvas.width, canvas.height);
    ctx.rotate(Math.PI);
  } else if (rotation === 3) {
    ctx.translate(0, canvas.height);
    ctx.rotate(-Math.PI / 2);
  }

  for (let y = 0; y < rows; y++) {
    const line = spec.grid[y];
    for (let x = 0; x < line.length; x++) {
      const ch = line[x];
      const color = spec.palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.restore();
  return canvas.toDataURL('image/png');
}

export function getItemIconDataUrl(
  kind: 'commodity' | 'part',
  itemId: string,
  rotation: 0 | 1 | 2 | 3 = 0
): string {
  const cacheKey = `${kind}_${itemId}_r${rotation}`;
  const cached = iconUrlCache.get(cacheKey);
  if (cached) return cached;

  const spec = kind === 'commodity' ? COMMODITY_SPRITES[itemId] : PART_SPRITES[itemId];
  if (!spec) return '';
  const url = renderSpecToDataUrl(spec, rotation);
  iconUrlCache.set(cacheKey, url);
  return url;
}

export function getCrewIconDataUrl(crewId: string): string {
  const cacheKey = `crew_${crewId}`;
  const cached = iconUrlCache.get(cacheKey);
  if (cached) return cached;
  const spec = CREW_SPRITES[crewId] ?? CREW_SPRITES.crew_nav;
  const url = renderSpecToDataUrl(spec, 0);
  iconUrlCache.set(cacheKey, url);
  return url;
}

const hullSourceCache = new Map<HullId, CanvasImageSource>();
const hullDataUrlCache = new Map<HullId, string>();

export function registerHullTextureSource(hullId: HullId, source: CanvasImageSource): void {
  hullSourceCache.set(hullId, source);
  try {
    const w = (source as { naturalWidth?: number; width?: number }).naturalWidth || (source as { width?: number }).width || 256;
    const h = (source as { naturalHeight?: number; height?: number }).naturalHeight || (source as { height?: number }).height || 256;
    const targetSize = Math.min(128, Math.max(64, w));
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = Math.max(1, Math.round((h / Math.max(1, w)) * targetSize));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/png');
      if (url && url.startsWith('data:image/')) {
        hullDataUrlCache.set(hullId, url);
      }
    }
  } catch {
    // Fallback pixel sprite will be used automatically
  }
}

export function getHullTextureSource(hullId: HullId): CanvasImageSource | null {
  return hullSourceCache.get(hullId) ?? null;
}

export function getHullFallbackDataUrl(hullId: HullId): string {
  const cacheKey = `hull_fallback_${hullId}`;
  const cached = iconUrlCache.get(cacheKey);
  if (cached) return cached;
  const spec = HULL_SPRITES[hullId] ?? HULL_SPRITES.scout;
  const url = renderSpecToDataUrl(spec, 0);
  iconUrlCache.set(cacheKey, url);
  return url;
}

export function getHullSpriteUrl(hullId: HullId): string {
  return hullDataUrlCache.get(hullId) ?? getHullFallbackDataUrl(hullId);
}

export function renderItemIconHtml(
  kind: 'commodity' | 'part',
  itemId: string,
  sizePx = 36,
  rarityOverride?: RarityTier
): string {
  const meta = getItemMeta(kind, itemId);
  const rarity = rarityOverride ?? meta?.rarity ?? 'common';
  const rmeta = RARITY_META[rarity];
  const url = getItemIconDataUrl(kind, itemId, 0);
  return `
    <div class="pixel-icon-frame rarity-${rarity}" style="width:${sizePx}px; height:${sizePx}px; border-color:${rmeta.border}; background:${rmeta.bg};">
      <img src="${url}" alt="${meta?.name ?? itemId}" class="pixel-icon-img" />
    </div>
  `;
}

export function renderHullIconHtml(hullId: HullId, sizePx = 48): string {
  const hull = HULLS[hullId];
  const url = getHullSpriteUrl(hullId);
  const fallbackUrl = getHullFallbackDataUrl(hullId);
  return `
    <div class="pixel-icon-frame hull-icon-frame" style="width:${sizePx}px; height:${sizePx}px;">
      <img src="${url}" data-fallback="${fallbackUrl}" onerror="if(this.dataset.fallback && this.src!==this.dataset.fallback){this.src=this.dataset.fallback;}" alt="${hull.name}" class="pixel-icon-img" style="padding:3px;" />
    </div>
  `;
}

export function renderCrewIconHtml(crewId: string, name: string, sizePx = 44): string {
  const url = getCrewIconDataUrl(crewId);
  return `
    <div class="pixel-icon-frame crew-icon-frame" style="width:${sizePx}px; height:${sizePx}px;">
      <img src="${url}" alt="${name}" class="pixel-icon-img" />
    </div>
  `;
}

export function renderMiniShapeHtml(shape: ShapeMatrix, rarity: RarityTier): string {
  const rmeta = RARITY_META[rarity];
  const rows = shape.length;
  const cols = shape[0]?.length ?? 1;
  const cells = shape
    .flatMap((row) =>
      row.map((v) =>
        v === 1
          ? `<span class="mini-shape-cell filled" style="background:${rmeta.border};"></span>`
          : `<span class="mini-shape-cell empty"></span>`
      )
    )
    .join('');

  return `<span class="mini-shape-grid" style="grid-template-columns:repeat(${cols}, 6px); grid-template-rows:repeat(${rows}, 6px);" title="Grid footprint">${cells}</span>`;
}
