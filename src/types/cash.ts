export type DrawerId = 'drawer_1' | 'drawer_2' | 'drawer_3';

export type Denomination = 1000 | 500 | 200 | 100 | 50 | 20 | 10 | 5 | 2;

export type DrawerCounts = Record<Denomination, number>;

export type Language = 'bn' | 'en';
export type ThemeMode = 'dark' | 'light';

export interface DrawerConfig {
  id: DrawerId;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
  denominations: Denomination[];
  accentHue: 'amber' | 'sky' | 'violet';
}

export const DRAWER_CONFIGS: DrawerConfig[] = [
  {
    id: 'drawer_1',
    titleBn: 'ড্রয়ার ১ · বড় নোট',
    titleEn: 'Drawer 1 · Large Notes',
    subtitleBn: '১০০০৳, ৫০০৳ ও ২০০৳ নোট',
    subtitleEn: '1000, 500 & 200 BDT Notes',
    denominations: [1000, 500, 200],
    accentHue: 'amber',
  },
  {
    id: 'drawer_2',
    titleBn: 'ড্রয়ার ২ · মাঝারি নোট',
    titleEn: 'Drawer 2 · Medium Notes',
    subtitleBn: '১০০৳ ও ৫০৳ নোট',
    subtitleEn: '100 & 50 BDT Notes',
    denominations: [100, 50],
    accentHue: 'sky',
  },
  {
    id: 'drawer_3',
    titleBn: 'ড্রয়ার ৩ · ছোট নোট',
    titleEn: 'Drawer 3 · Small Notes',
    subtitleBn: '২০৳, ১০৳, ৫৳ ও ২৳ নোট',
    subtitleEn: '20, 10, 5 & 2 BDT Notes',
    denominations: [20, 10, 5, 2],
    accentHue: 'violet',
  },
];

export const INITIAL_COUNTS: DrawerCounts = {
  1000: 0,
  500: 0,
  200: 0,
  100: 0,
  50: 0,
  20: 0,
  10: 0,
  5: 0,
  2: 0,
};

export interface TransactionEntry {
  id: string;
  drawerId: DrawerId;
  denomination: Denomination | 0;
  txType: 'in' | 'out' | 'reset';
  deltaCount: number;
  amount: number;
  note?: string;
  createdAt: number;
}

export interface EncryptedBlob {
  ciphertext: string;
  iv: string;
  alg: 'AES-GCM-256';
  v: 1;
}

export interface AppPreferences {
  language: Language;
  theme: ThemeMode;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

export interface DriveBackupFile {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
}
