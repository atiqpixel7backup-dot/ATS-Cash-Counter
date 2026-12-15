import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Cloud,
  History,
  Layers,
  Moon,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { AccountBackupPanel } from './components/AccountBackupPanel';
import { DrawerCompartment } from './components/DrawerCompartment';
import { HistoryPanel } from './components/HistoryPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SplashScreen } from './components/SplashScreen';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { COPY, formatCount, formatCurrency } from './i18n/translations';
import { decryptJson, encryptJson } from './services/cryptoService';
import {
  createDriveBackupEnvelope,
  decryptDriveBackupEnvelope,
  deleteDriveBackup,
  downloadDriveBackup,
  DriveBackupEnvelope,
  listDriveBackups,
  uploadEncryptedDriveBackup,
} from './services/driveBackupService';
import {
  clearCloudTransactions,
  deleteSingleCloudTransaction,
  ensureUserVaultProfile,
  fetchEncryptedStateFromCloud,
  fetchEncryptedTransactionsFromCloud,
  logoutAccount,
  pushEncryptedTransactionToCloud,
  reloadCurrentUser,
  resendVerificationEmail,
  saveEncryptedStateToCloud,
  sendResetPasswordLink,
  signInWithEmail,
  signInWithGoogleDrive,
  signUpWithEmail,
  subscribeAuthState,
} from './services/firebaseService';
import {
  getOrCreateLocalAesKey,
  loadLocalEncryptedVault,
  loadPreferences,
  saveLocalEncryptedVault,
  savePreferences,
  setLocalAesKey,
} from './services/localVaultStore';
import {
  playCashInSound,
  playCashOutSound,
  playErrorSound,
  playSuccessChord,
  playWaterDropSelect,
  triggerHaptic,
} from './services/soundService';
import {
  AppPreferences,
  Denomination,
  DRAWER_CONFIGS,
  DrawerCounts,
  DrawerId,
  DriveBackupFile,
  INITIAL_COUNTS,
  TransactionEntry,
} from './types/cash';

type ActiveTab = 'drawers' | 'history' | 'backup';

export default function App() {
  const isOnline = useOnlineStatus();

  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('drawers');

  const [prefs, setPrefs] = useState<AppPreferences>({
    language: 'bn',
    theme: 'dark',
    soundEnabled: true,
    hapticsEnabled: true,
  });
  const [prefsLoaded, setPrefsLoaded] = useState(false);

  const [vaultKey, setVaultKey] = useState<string>('');
  const [counts, setCounts] = useState<DrawerCounts>({ ...INITIAL_COUNTS });
  const [transactions, setTransactions] = useState<TransactionEntry[]>([]);
  const [vaultVersion, setVaultVersion] = useState<number>(1);
  const [pendingSync, setPendingSync] = useState<boolean>(false);
  const [localLoaded, setLocalLoaded] = useState<boolean>(false);

  const [selectedNotes, setSelectedNotes] = useState<
    Record<DrawerId, Denomination | null>
  >({
    drawer_1: null,
    drawer_2: null,
    drawer_3: null,
  });

  const [user, setUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncStatusMessage, setSyncStatusMessage] = useState<string | null>(null);

  const [driveBackups, setDriveBackups] = useState<DriveBackupFile[]>([]);
  const [driveBusy, setDriveBusy] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);

  const syncTimerRef = useRef<number | null>(null);
  const t = COPY[prefs.language];

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Apply Tailwind v4 `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (prefs.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = prefs.language;
  }, [prefs.theme, prefs.language]);

  // Boot: load preferences & encrypted local IndexedDB vault
  useEffect(() => {
    let active = true;
    (async () => {
      const loadedPrefs = await loadPreferences();
      const key = await getOrCreateLocalAesKey();
      const localVault = await loadLocalEncryptedVault(key);
      if (!active) return;

      setPrefs(loadedPrefs);
      setPrefsLoaded(true);
      setVaultKey(key);
      setCounts(localVault.counts);
      setTransactions(localVault.transactions);
      setVaultVersion(localVault.version);
      setPendingSync(localVault.pendingSync);
      setLocalLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist preferences when changed
  useEffect(() => {
    if (!prefsLoaded) return;
    void savePreferences(prefs);
  }, [prefs, prefsLoaded]);

  // Persist local encrypted vault whenever counts/transactions change
  useEffect(() => {
    if (!localLoaded || !vaultKey) return;
    void saveLocalEncryptedVault(
      {
        counts,
        transactions,
        version: vaultVersion,
        pendingSync,
        updatedAt: Date.now(),
      },
      vaultKey
    );
  }, [counts, transactions, vaultVersion, pendingSync, localLoaded, vaultKey]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = subscribeAuthState((authUser, token) => {
      setUser(authUser);
      setDriveToken(token);
      if (!authUser) {
        setDriveBackups([]);
      }
    });
    return unsub;
  }, []);

  // Sync profile + cloud state when authenticated, verified, online, and local loaded
  const syncWithCloud = useCallback(
    async (targetUser: User, currentLocalKey: string, pushLocalFirst: boolean) => {
      if (!targetUser.emailVerified || !isOnline) return;
      setSyncBusy(true);
      try {
        const authoritativeKey = await ensureUserVaultProfile(
          targetUser,
          currentLocalKey
        );
        if (authoritativeKey !== currentLocalKey) {
          await setLocalAesKey(authoritativeKey);
          setVaultKey(authoritativeKey);
        }

        const cloudState = await fetchEncryptedStateFromCloud(
          targetUser.uid,
          authoritativeKey
        );

        if (pushLocalFirst || !cloudState || vaultVersion > cloudState.version) {
          await saveEncryptedStateToCloud(
            targetUser.uid,
            authoritativeKey,
            counts,
            vaultVersion
          );
          setPendingSync(false);
        } else if (cloudState.version >= vaultVersion) {
          setCounts(cloudState.counts);
          setVaultVersion(cloudState.version);
          setPendingSync(false);
        }

        const cloudTxs = await fetchEncryptedTransactionsFromCloud(
          targetUser.uid,
          authoritativeKey
        );
        if (cloudTxs.length > 0) {
          setTransactions((prev) => {
            const byId = new Map<string, TransactionEntry>();
            for (const tx of cloudTxs) byId.set(tx.id, tx);
            for (const tx of prev) {
              if (!byId.has(tx.id)) byId.set(tx.id, tx);
            }
            return Array.from(byId.values())
              .sort((a, b) => b.createdAt - a.createdAt)
              .slice(0, 200);
          });
        }

        setSyncStatusMessage(COPY[prefs.language].syncSuccess);
      } catch (err) {
        console.error('Cloud sync failed:', err);
      } finally {
        setSyncBusy(false);
      }
    },
    [counts, isOnline, prefs.language, vaultVersion]
  );

  // Auto-sync on coming online or signing in with verified email
  useEffect(() => {
    if (!localLoaded || !vaultKey || !user || !user.emailVerified || !isOnline) {
      return;
    }
    void syncWithCloud(user, vaultKey, pendingSync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, user?.emailVerified, isOnline, localLoaded]);

  // Debounced cloud state sync (>= 1.2s) after drawer updates
  useEffect(() => {
    if (!localLoaded || !vaultKey || !user || !user.emailVerified || !isOnline || !pendingSync) {
      return;
    }
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      void saveEncryptedStateToCloud(user.uid, vaultKey, counts, vaultVersion)
        .then(() => setPendingSync(false))
        .catch((err) => console.error('Debounced state sync failed:', err));
    }, 1200);
    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [counts, vaultVersion, pendingSync, user, vaultKey, isOnline, localLoaded]);

  // Computed totals across all 3 drawers
  const totals = useMemo(() => {
    const byDrawer: Record<DrawerId, number> = {
      drawer_1: 0,
      drawer_2: 0,
      drawer_3: 0,
    };
    let grandTotal = 0;
    let totalNotes = 0;

    for (const cfg of DRAWER_CONFIGS) {
      let sum = 0;
      for (const denom of cfg.denominations) {
        const c = counts[denom] || 0;
        sum += denom * c;
        totalNotes += c;
      }
      byDrawer[cfg.id] = sum;
      grandTotal += sum;
    }
    return { byDrawer, grandTotal, totalNotes };
  }, [counts]);

  const handleSelectNote = useCallback(
    (drawerId: DrawerId, note: Denomination) => {
      setSelectedNotes((prev) => ({
        ...prev,
        [drawerId]: note,
      }));
      playWaterDropSelect(prefs.soundEnabled);
      triggerHaptic(prefs.hapticsEnabled, 14);
    },
    [prefs.soundEnabled, prefs.hapticsEnabled]
  );

  const handleAdjustNote = useCallback(
    (
      drawerId: DrawerId,
      note: Denomination | null,
      delta: number,
      memo?: string
    ): { ok: boolean; reason?: 'no_note' | 'below_zero' } => {
      if (!note) {
        playErrorSound(prefs.soundEnabled);
        triggerHaptic(prefs.hapticsEnabled, [20, 40, 20]);
        return { ok: false, reason: 'no_note' };
      }

      const currentCount = counts[note] || 0;
      const nextCount = currentCount + delta;
      if (nextCount < 0) {
        playErrorSound(prefs.soundEnabled);
        triggerHaptic(prefs.hapticsEnabled, [20, 40, 20]);
        return { ok: false, reason: 'below_zero' };
      }

      const txEntry: TransactionEntry = {
        id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        drawerId,
        denomination: note,
        txType: delta > 0 ? 'in' : 'out',
        deltaCount: Math.abs(delta),
        amount: Math.abs(delta) * note,
        note: memo,
        createdAt: Date.now(),
      };

      setCounts((prev) => ({
        ...prev,
        [note]: nextCount,
      }));
      setTransactions((prev) => [txEntry, ...prev].slice(0, 200));
      setVaultVersion((v) => v + 1);
      setPendingSync(true);

      if (delta > 0) {
        playCashInSound(prefs.soundEnabled);
        triggerHaptic(prefs.hapticsEnabled, 18);
      } else {
        playCashOutSound(prefs.soundEnabled);
        triggerHaptic(prefs.hapticsEnabled, 22);
      }

      if (user && user.emailVerified && isOnline && vaultKey) {
        void pushEncryptedTransactionToCloud(user.uid, vaultKey, txEntry).catch((err) =>
          console.error('Transaction cloud push failed:', err)
        );
      }

      return { ok: true };
    },
    [
      counts,
      prefs.soundEnabled,
      prefs.hapticsEnabled,
      user,
      isOnline,
      vaultKey,
    ]
  );

  const handleDeleteTransaction = useCallback(
    (txId: string) => {
      setTransactions((prev) => prev.filter((item) => item.id !== txId));
      if (user && user.emailVerified && isOnline) {
        void deleteSingleCloudTransaction(user.uid, txId).catch((err) =>
          console.error('Cloud tx delete failed:', err)
        );
      }
      triggerHaptic(prefs.hapticsEnabled, 12);
    },
    [user, isOnline, prefs.hapticsEnabled]
  );

  const handleResetDrawer = async (clearHistory: boolean) => {
    const previousTotal = totals.grandTotal;
    const oldIds = transactions.map((tx) => tx.id);

    setCounts({ ...INITIAL_COUNTS });
    setSelectedNotes({ drawer_1: null, drawer_2: null, drawer_3: null });

    if (clearHistory) {
      setTransactions([]);
      if (user && user.emailVerified && isOnline) {
        void clearCloudTransactions(user.uid, oldIds).catch((err) =>
          console.error('Clear cloud transactions failed:', err)
        );
      }
    } else if (previousTotal > 0) {
      const resetTx: TransactionEntry = {
        id: `tx_reset_${Date.now()}`,
        drawerId: 'drawer_1',
        denomination: 0,
        txType: 'reset',
        deltaCount: 0,
        amount: previousTotal,
        note: prefs.language === 'bn' ? 'দিন শেষ রিসেট' : 'End of day reset',
        createdAt: Date.now(),
      };
      setTransactions((prev) => [resetTx, ...prev].slice(0, 200));
      if (user && user.emailVerified && isOnline && vaultKey) {
        void pushEncryptedTransactionToCloud(user.uid, vaultKey, resetTx).catch((err) =>
          console.error('Reset tx push failed:', err)
        );
      }
    }

    setVaultVersion((v) => v + 1);
    setPendingSync(true);
    setShowResetModal(false);
    playSuccessChord(prefs.soundEnabled);
    triggerHaptic(prefs.hapticsEnabled, [18, 30, 18]);
  };

  // Auth & Google Drive Handlers
  const handleGoogleSignIn = async () => {
    const res = await signInWithGoogleDrive();
    setUser(res.user);
    setDriveToken(res.accessToken);
    playSuccessChord(prefs.soundEnabled);
    if (res.accessToken && isOnline) {
      setDriveBusy(true);
      try {
        const files = await listDriveBackups(res.accessToken);
        setDriveBackups(files);
      } catch {
        // Ignore initial list failure if user retries
      } finally {
        setDriveBusy(false);
      }
    }
  };

  const handleLoadDriveBackups = async () => {
    if (!driveToken) return;
    setDriveBusy(true);
    try {
      const files = await listDriveBackups(driveToken);
      setDriveBackups(files);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'DRIVE_UNAUTHORIZED') {
        setDriveToken(null);
      }
      showToast(
        prefs.language === 'bn'
          ? 'Google Drive তালিকা লোড করা যায়নি। অনুগ্রহ করে আবার অনুমতি দিন।'
          : 'Could not load Drive backups. Please re-authorize Google Drive.'
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const handleSaveDriveBackup = async () => {
    if (!driveToken || !vaultKey) return;
    setDriveBusy(true);
    try {
      const envelope = await createDriveBackupEnvelope(
        counts,
        transactions,
        vaultVersion,
        vaultKey
      );
      await uploadEncryptedDriveBackup(driveToken, envelope);
      const files = await listDriveBackups(driveToken);
      setDriveBackups(files);
      playSuccessChord(prefs.soundEnabled);
      triggerHaptic(prefs.hapticsEnabled, [16, 28, 16]);
      showToast(
        prefs.language === 'bn'
          ? 'এনক্রিপ্টেড ব্যাকআপ সফলভাবে Google Drive-এ সেভ হয়েছে!'
          : 'Encrypted backup saved to your Google Drive!'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'DRIVE_UNAUTHORIZED') setDriveToken(null);
      showToast(
        prefs.language === 'bn'
          ? 'Google Drive-এ ব্যাকআপ সেভ করতে সমস্যা হয়েছে।'
          : 'Failed to save backup to Google Drive.'
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const handleRestoreDriveBackup = async (fileId: string) => {
    if (!driveToken || !vaultKey) return;
    setDriveBusy(true);
    try {
      const envelope = await downloadDriveBackup(driveToken, fileId);
      const restored = await decryptDriveBackupEnvelope(envelope, vaultKey);
      setCounts(restored.counts);
      setTransactions(restored.transactions);
      setVaultVersion((v) => Math.max(v + 1, restored.version + 1));
      setPendingSync(true);
      playSuccessChord(prefs.soundEnabled);
      triggerHaptic(prefs.hapticsEnabled, [20, 30, 20]);
      showToast(
        prefs.language === 'bn'
          ? 'Google Drive ব্যাকআপ থেকে সফলভাবে রিস্টোর হয়েছে!'
          : 'Cash drawer restored from Google Drive backup!'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'DRIVE_UNAUTHORIZED') setDriveToken(null);
      showToast(
        prefs.language === 'bn'
          ? 'ব্যাকআপটি ডিক্রিপ্ট বা রিস্টোর করা যায়নি। একই অ্যাকাউন্ট ব্যবহার করছেন কি না যাচাই করুন।'
          : 'Could not decrypt or restore this backup with your current vault key.'
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDeleteDriveBackup = async (fileId: string) => {
    if (!driveToken) return;
    setDriveBusy(true);
    try {
      await deleteDriveBackup(driveToken, fileId);
      setDriveBackups((prev) => prev.filter((f) => f.id !== fileId));
      playCashOutSound(prefs.soundEnabled);
      showToast(
        prefs.language === 'bn'
          ? 'Google Drive ব্যাকআপ মুছে ফেলা হয়েছে।'
          : 'Backup deleted from Google Drive.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'DRIVE_UNAUTHORIZED') setDriveToken(null);
      showToast(
        prefs.language === 'bn'
          ? 'ব্যাকআপ মুছতে সমস্যা হয়েছে।'
          : 'Failed to delete Drive backup.'
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDownloadLocalEncryptedFile = async () => {
    if (!vaultKey) return;
    const encrypted = await encryptJson(
      { counts, transactions, version: vaultVersion, exportedAt: Date.now() },
      vaultKey
    );
    const envelope: DriveBackupEnvelope = {
      app: 'TakaVault',
      schemaVersion: 1,
      exportedAt: Date.now(),
      encrypted,
    };
    const blob = new Blob([JSON.stringify(envelope, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `takavault-backup-${new Date().toISOString().slice(0, 10)}.enc.json`;
    a.click();
    URL.revokeObjectURL(url);
    playSuccessChord(prefs.soundEnabled);
  };

  const handleImportLocalEncryptedFile = async (file: File) => {
    if (!vaultKey) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as DriveBackupEnvelope;
      const decoded = await decryptJson<{
        counts: DrawerCounts;
        transactions: TransactionEntry[];
        version: number;
      }>(parsed.encrypted.ciphertext, parsed.encrypted.iv, vaultKey);

      setCounts({ ...INITIAL_COUNTS, ...decoded.counts });
      setTransactions(Array.isArray(decoded.transactions) ? decoded.transactions : []);
      setVaultVersion((v) => v + 1);
      setPendingSync(true);
      playSuccessChord(prefs.soundEnabled);
      showToast(
        prefs.language === 'bn'
          ? 'এনক্রিপ্টেড ফাইল থেকে হিসাব রিস্টোর হয়েছে!'
          : 'Restored successfully from encrypted backup file!'
      );
    } catch {
      playErrorSound(prefs.soundEnabled);
      showToast(
        prefs.language === 'bn'
          ? 'ফাইলটি ডিক্রিপ্ট করা যায়নি।'
          : 'Could not decrypt this backup file.'
      );
    }
  };

  return (
    <div className="min-h-screen vault-canvas text-stone-950 dark:text-amber-50 transition-colors duration-200 pb-24 md:pb-10">
      <SplashScreen
        visible={showSplash}
        language={prefs.language}
        onDone={() => setShowSplash(false)}
      />

      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 border-b border-amber-400/50 dark:border-amber-500/25 bg-amber-50/88 dark:bg-[#090806]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('drawers');
            }}
            className="text-xl sm:text-2xl font-extrabold tracking-tight text-stone-950 dark:text-amber-300 whitespace-nowrap shrink-0"
          >
            {t.appName}
          </a>

          {/* Zone 2: Concise Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-base font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('drawers')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
                activeTab === 'drawers'
                  ? 'text-emerald-700 dark:text-emerald-400 underline underline-offset-8 decoration-2'
                  : 'text-stone-700 dark:text-amber-200/80 hover:text-stone-950 dark:hover:text-white'
              }`}
            >
              {t.navDrawers}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
                activeTab === 'history'
                  ? 'text-emerald-700 dark:text-emerald-400 underline underline-offset-8 decoration-2'
                  : 'text-stone-700 dark:text-amber-200/80 hover:text-stone-950 dark:hover:text-white'
              }`}
            >
              {t.navHistory}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('backup')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
                activeTab === 'backup'
                  ? 'text-emerald-700 dark:text-emerald-400 underline underline-offset-8 decoration-2'
                  : 'text-stone-700 dark:text-amber-200/80 hover:text-stone-950 dark:hover:text-white'
              }`}
            >
              {t.navBackup}
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('backup')}
              className="water-drop-btn water-drop-plus rounded-xl px-4 py-2.5 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? user.displayName || t.navBackup : t.navBackup}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        {/* Workspace Control Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-semibold text-stone-800 dark:text-amber-200/90 flex items-center gap-2 flex-wrap">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{t.appSubtitle}</span>
            <span aria-hidden="true">·</span>
            <span>{t.encryptionBadge}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language Switcher */}
            <div className="flex items-center p-0.5 rounded-xl bg-amber-200/75 dark:bg-amber-950/70 border border-amber-400/50 dark:border-amber-500/30">
              <button
                type="button"
                onClick={() =>
                  setPrefs((p) => ({ ...p, language: 'bn' }))
                }
                className={`px-3 py-1.5 rounded-lg text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  prefs.language === 'bn'
                    ? 'bg-white dark:bg-amber-500 text-stone-950 shadow-xs'
                    : 'text-stone-800 dark:text-amber-200'
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() =>
                  setPrefs((p) => ({ ...p, language: 'en' }))
                }
                className={`px-3 py-1.5 rounded-lg text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  prefs.language === 'en'
                    ? 'bg-white dark:bg-amber-500 text-stone-950 shadow-xs'
                    : 'text-stone-800 dark:text-amber-200'
                }`}
              >
                EN
              </button>
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() =>
                setPrefs((p) => ({
                  ...p,
                  theme: p.theme === 'dark' ? 'light' : 'dark',
                }))
              }
              className="water-drop-btn water-drop-neutral text-stone-900 dark:text-amber-100 rounded-xl px-3.5 py-2 text-sm font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[42px]"
            >
              {prefs.theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span>{t.lightMode}</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-amber-800" />
                  <span>{t.darkMode}</span>
                </>
              )}
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={() =>
                setPrefs((p) => ({ ...p, soundEnabled: !p.soundEnabled }))
              }
              className="water-drop-btn water-drop-neutral text-stone-900 dark:text-amber-100 rounded-xl px-3.5 py-2 text-sm font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[42px]"
            >
              {prefs.soundEnabled ? (
                <>
                  <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden sm:inline">{t.soundOn}</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-stone-500 dark:text-amber-300/60" />
                  <span className="hidden sm:inline">{t.soundOff}</span>
                </>
              )}
            </button>

            {/* Haptics Toggle */}
            <button
              type="button"
              onClick={() =>
                setPrefs((p) => ({ ...p, hapticsEnabled: !p.hapticsEnabled }))
              }
              className="water-drop-btn water-drop-neutral text-stone-900 dark:text-amber-100 rounded-xl px-3.5 py-2 text-sm font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[42px]"
            >
              <Smartphone
                className={`w-4 h-4 ${
                  prefs.hapticsEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-stone-500 dark:text-amber-300/60'
                }`}
              />
              <span className="hidden sm:inline">
                {prefs.hapticsEnabled ? t.hapticsOn : t.hapticsOff}
              </span>
            </button>

            {/* PWA Install Button */}
            <PWAInstallButton language={prefs.language} />

            {/* Reset / Close Day Button */}
            <button
              type="button"
              onClick={() => setShowResetModal(true)}
              className="water-drop-btn water-drop-neutral text-rose-700 dark:text-rose-400 rounded-xl px-3.5 py-2 text-sm font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[42px]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.resetDayBtn}</span>
            </button>
          </div>
        </div>

        {/* Grand Total Hero Summary (Always visible on Drawers tab, compact KPI overview) */}
        <section className="rounded-3xl border border-amber-400/60 dark:border-amber-500/35 bg-white/92 dark:bg-[#120e08]/95 p-5 sm:p-7 shadow-[0_14px_34px_-10px_rgba(180,83,9,0.2)] dark:shadow-[0_16px_38px_-10px_rgba(0,0,0,0.9)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <div className="text-sm sm:text-base font-bold text-amber-900 dark:text-amber-300">
                {t.grandTotalLabel}
              </div>
              <div className="mt-1.5 flex items-baseline gap-4 flex-wrap">
                <span className="text-4xl sm:text-5xl lg:text-6xl font-extrabold font-mono-num tracking-tight text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(totals.grandTotal, prefs.language)}
                </span>
                <span className="text-base font-mono-num font-bold text-stone-800 dark:text-amber-100">
                  {t.totalNotesLabel}: {formatCount(totals.totalNotes)} {t.notesUnit}
                </span>
              </div>
            </div>

            {/* 3-Box Breakdown Side-by-Side */}
            <div className="grid grid-cols-3 gap-3 sm:gap-4 lg:min-w-[460px]">
              <div className="rounded-2xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50/80 dark:bg-black/65 p-3.5 sm:p-4">
                <div className="text-xs sm:text-sm font-bold text-stone-700 dark:text-amber-200/90 truncate">
                  {t.box1Short}
                </div>
                <div className="mt-1 text-lg sm:text-xl font-extrabold font-mono-num text-stone-950 dark:text-amber-50 truncate">
                  {formatCurrency(totals.byDrawer.drawer_1, prefs.language)}
                </div>
              </div>

              <div className="rounded-2xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50/80 dark:bg-black/65 p-3.5 sm:p-4">
                <div className="text-xs sm:text-sm font-bold text-stone-700 dark:text-amber-200/90 truncate">
                  {t.box2Short}
                </div>
                <div className="mt-1 text-lg sm:text-xl font-extrabold font-mono-num text-stone-950 dark:text-amber-50 truncate">
                  {formatCurrency(totals.byDrawer.drawer_2, prefs.language)}
                </div>
              </div>

              <div className="rounded-2xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50/80 dark:bg-black/65 p-3.5 sm:p-4">
                <div className="text-xs sm:text-sm font-bold text-stone-700 dark:text-amber-200/90 truncate">
                  {t.box3Short}
                </div>
                <div className="mt-1 text-lg sm:text-xl font-extrabold font-mono-num text-stone-950 dark:text-amber-50 truncate">
                  {formatCurrency(totals.byDrawer.drawer_3, prefs.language)}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Main Active Tab View */}
        {activeTab === 'drawers' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
            {DRAWER_CONFIGS.map((cfg) => (
              <DrawerCompartment
                key={cfg.id}
                config={cfg}
                counts={counts}
                selectedNote={selectedNotes[cfg.id]}
                language={prefs.language}
                onSelectNote={handleSelectNote}
                onAdjustNote={handleAdjustNote}
              />
            ))}
          </div>
        )}

        {activeTab === 'history' && (
          <HistoryPanel
            transactions={transactions}
            language={prefs.language}
            onDeleteTransaction={handleDeleteTransaction}
          />
        )}

        {activeTab === 'backup' && (
          <AccountBackupPanel
            language={prefs.language}
            user={user}
            driveAccessToken={driveToken}
            isOnline={isOnline}
            syncBusy={syncBusy}
            syncStatusMessage={syncStatusMessage}
            driveBackups={driveBackups}
            driveBusy={driveBusy}
            onGoogleSignIn={handleGoogleSignIn}
            onEmailSignIn={async (em, pw) => {
              await signInWithEmail(em, pw);
              playSuccessChord(prefs.soundEnabled);
            }}
            onEmailSignUp={async (un, em, pw) => {
              await signUpWithEmail(un, em, pw);
              playSuccessChord(prefs.soundEnabled);
            }}
            onResetPassword={async (em) => {
              await sendResetPasswordLink(em);
            }}
            onResendVerification={resendVerificationEmail}
            onRefreshVerification={async () => {
              const refreshed = await reloadCurrentUser();
              if (refreshed) {
                setUser({ ...refreshed } as User);
                if (refreshed.emailVerified && vaultKey && isOnline) {
                  await syncWithCloud(refreshed, vaultKey, true);
                }
              }
            }}
            onSignOut={async () => {
              await logoutAccount();
              setSyncStatusMessage(null);
            }}
            onManualCloudSync={async () => {
              if (user && vaultKey) {
                await syncWithCloud(user, vaultKey, true);
                playSuccessChord(prefs.soundEnabled);
              }
            }}
            onLoadDriveBackups={handleLoadDriveBackups}
            onSaveDriveBackup={handleSaveDriveBackup}
            onRestoreDriveBackup={handleRestoreDriveBackup}
            onDeleteDriveBackup={handleDeleteDriveBackup}
            onDownloadLocalEncryptedFile={handleDownloadLocalEncryptedFile}
            onImportLocalEncryptedFile={handleImportLocalEncryptedFile}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (Ergonomic Thumb Zone) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-amber-50/95 dark:bg-[#090806]/95 backdrop-blur-md border-t border-amber-400/50 dark:border-amber-500/25"
      >
        <div className="grid grid-cols-3 h-16 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('drawers')}
            className={`flex flex-col items-center justify-center gap-1 h-full cursor-pointer ${
              activeTab === 'drawers'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-stone-700 dark:text-amber-200/75'
            }`}
          >
            <Layers className="w-5 h-5" />
            <span className="text-xs font-bold whitespace-nowrap">
              {t.navDrawers}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex flex-col items-center justify-center gap-1 h-full cursor-pointer ${
              activeTab === 'history'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-stone-700 dark:text-amber-200/75'
            }`}
          >
            <History className="w-5 h-5" />
            <span className="text-xs font-bold whitespace-nowrap">
              {t.navHistory}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`flex flex-col items-center justify-center gap-1 h-full cursor-pointer ${
              activeTab === 'backup'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-stone-700 dark:text-amber-200/75'
            }`}
          >
            <Cloud className="w-5 h-5" />
            <span className="text-xs font-bold whitespace-nowrap">
              {t.navBackup}
            </span>
          </button>
        </div>
      </nav>

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div className="fixed bottom-20 md:bottom-4 left-4 z-40 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-lg">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{t.offlineBanner}</span>
        </div>
      )}

      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-5 right-4 z-40 max-w-sm rounded-xl bg-stone-950 dark:bg-emerald-700 text-amber-50 dark:text-white px-4 py-3 text-sm font-semibold shadow-xl border border-amber-500/30">
          {toastMessage}
        </div>
      )}

      {/* Day Reset / Close Day Confirmation Modal */}
      {showResetModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-400/50 dark:border-amber-500/30 bg-white dark:bg-[#110e09] p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-stone-950 dark:text-amber-50">
              {t.resetModalTitle}
            </h3>
            <p className="mt-2.5 text-base text-stone-700 dark:text-amber-200/85 leading-relaxed">
              {t.resetModalDesc}
            </p>

            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={() => void handleResetDrawer(false)}
                className="w-full water-drop-btn water-drop-plus rounded-xl py-3 px-4 text-base font-bold cursor-pointer"
              >
                {t.resetCountsOnly}
              </button>
              <button
                type="button"
                onClick={() => void handleResetDrawer(true)}
                className="w-full water-drop-btn water-drop-minus rounded-xl py-3 px-4 text-base font-bold cursor-pointer"
              >
                {t.resetEverything}
              </button>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="w-full water-drop-btn water-drop-neutral text-stone-900 dark:text-amber-100 rounded-xl py-3 px-4 text-base font-bold cursor-pointer"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
