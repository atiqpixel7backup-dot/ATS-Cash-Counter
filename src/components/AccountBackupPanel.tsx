import React, { useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Cloud,
  CloudUpload,
  Download,
  HardDrive,
  KeyRound,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { COPY, formatTimeLabel } from '../i18n/translations';
import { DriveBackupFile, Language } from '../types/cash';
import { ConfirmDialog } from './ConfirmDialog';

interface AccountBackupPanelProps {
  language: Language;
  user: User | null;
  driveAccessToken: string | null;
  isOnline: boolean;
  syncBusy: boolean;
  syncStatusMessage: string | null;
  driveBackups: DriveBackupFile[];
  driveBusy: boolean;
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (username: string, email: string, password: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onManualCloudSync: () => Promise<void>;
  onLoadDriveBackups: () => Promise<void>;
  onSaveDriveBackup: () => Promise<void>;
  onRestoreDriveBackup: (fileId: string) => Promise<void>;
  onDeleteDriveBackup: (fileId: string) => Promise<void>;
  onDownloadLocalEncryptedFile: () => Promise<void>;
  onImportLocalEncryptedFile: (file: File) => Promise<void>;
}

export const AccountBackupPanel: React.FC<AccountBackupPanelProps> = ({
  language,
  user,
  driveAccessToken,
  isOnline,
  syncBusy,
  syncStatusMessage,
  driveBackups,
  driveBusy,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onResetPassword,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  onManualCloudSync,
  onLoadDriveBackups,
  onSaveDriveBackup,
  onRestoreDriveBackup,
  onDeleteDriveBackup,
  onDownloadLocalEncryptedFile,
  onImportLocalEncryptedFile,
}) => {
  const t = COPY[language];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [authTab, setAuthTab] = useState<'signin' | 'signup' | 'recover'>('signin');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authFeedback, setAuthFeedback] = useState<{
    type: 'error' | 'info';
    text: string;
  } | null>(null);

  const [confirmState, setConfirmState] = useState<
    | { kind: 'save' }
    | { kind: 'restore'; fileId: string; fileName: string }
    | { kind: 'delete'; fileId: string; fileName: string }
    | null
  >(null);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthFeedback(null);
    setAuthLoading(true);
    try {
      if (authTab === 'signin') {
        await onEmailSignIn(email, password);
      } else if (authTab === 'signup') {
        await onEmailSignUp(username, email, password);
        setAuthFeedback({
          type: 'info',
          text: t.verifyEmailBanner,
        });
      } else {
        await onResetPassword(email);
        setAuthFeedback({
          type: 'info',
          text: t.resetEmailSent,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      const friendly = msg.includes('operation-not-allowed')
        ? `${msg} — ${t.emailPassDisabledNote}`
        : msg;
      setAuthFeedback({ type: 'error', text: friendly });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleClick = async () => {
    setAuthFeedback(null);
    setAuthLoading(true);
    try {
      await onGoogleSignIn();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in cancelled';
      setAuthFeedback({ type: 'error', text: msg });
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left Column: Account, Cloud Sync & Encryption */}
      <div className="rounded-3xl border border-amber-400/50 dark:border-amber-500/30 bg-white/90 dark:bg-[#110e09]/92 p-6 space-y-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-stone-950 dark:text-amber-50">
              {t.accountSyncTitle}
            </h2>
            <p className="mt-1.5 text-sm font-medium text-stone-700 dark:text-amber-200/85 flex items-center gap-1.5 flex-wrap">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{t.encryptionBadge}</span>
              <span aria-hidden="true">·</span>
              <span>{t.localModeActive}</span>
            </p>
          </div>
        </div>

        {user ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-300/60 dark:border-amber-500/25 bg-amber-50/70 dark:bg-black/60 p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-stone-600 dark:text-amber-200/75">
                  {t.signedInAs}
                </div>
                <div className="text-base font-bold text-stone-950 dark:text-amber-50 truncate">
                  {user.displayName || user.email}
                </div>
                <div className="text-sm font-medium text-stone-700 dark:text-amber-200/85 truncate">
                  {user.email}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="water-drop-btn water-drop-neutral text-stone-900 dark:text-amber-100 rounded-xl px-4 py-2.5 text-sm font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.signOutBtn}</span>
              </button>
            </div>

            {!user.emailVerified && (
              <div className="rounded-2xl border border-amber-500/50 bg-amber-500/15 p-4 space-y-3">
                <div className="flex items-start gap-2.5 text-sm font-medium text-amber-900 dark:text-amber-200">
                  <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{t.verifyEmailBanner}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void onResendVerification()}
                    className="px-3.5 py-2 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 cursor-pointer"
                  >
                    {t.resendVerify}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onRefreshVerification()}
                    className="px-3.5 py-2 rounded-lg border border-amber-600/50 text-amber-900 dark:text-amber-100 text-sm font-semibold cursor-pointer"
                  >
                    {t.refreshVerify}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!isOnline || syncBusy || !user.emailVerified}
                onClick={() => void onManualCloudSync()}
                className="water-drop-btn water-drop-plus rounded-xl px-5 py-3 text-sm font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Cloud className={`w-4 h-4 ${syncBusy ? 'animate-pulse' : ''}`} />
                <span>{t.syncNow}</span>
              </button>
              {syncStatusMessage && (
                <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  {syncStatusMessage}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Official Google Sign-In Button */}
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void handleGoogleClick()}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span>{t.signInGoogle}</span>
              </div>
            </button>

            <div className="flex items-center gap-3 text-sm font-medium text-stone-600 dark:text-amber-200/75">
              <div className="h-px flex-1 bg-amber-300/60 dark:bg-amber-500/25" />
              <span>{t.orEmailPass}</span>
              <div className="h-px flex-1 bg-amber-300/60 dark:bg-amber-500/25" />
            </div>

            {/* Email / Password / Recovery Tabs */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-amber-100/90 dark:bg-amber-950/60 border border-amber-300/60 dark:border-amber-500/25">
              {(['signin', 'signup', 'recover'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setAuthTab(tab);
                    setAuthFeedback(null);
                  }}
                  className={`flex-1 py-2 px-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    authTab === tab
                      ? 'bg-white dark:bg-amber-500 text-stone-950 shadow-xs'
                      : 'text-stone-700 dark:text-amber-200'
                  }`}
                >
                  {tab === 'signin'
                    ? t.tabSignIn
                    : tab === 'signup'
                      ? t.tabSignUp
                      : t.tabRecover}
                </button>
              ))}
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authTab === 'signup' && (
                <div>
                  <label className="block text-sm font-semibold text-stone-800 dark:text-amber-100 mb-1">
                    {t.usernameLabel}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={64}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-black/60 px-3.5 py-2.5 text-base text-stone-950 dark:text-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-stone-800 dark:text-amber-100 mb-1">
                  {t.emailLabel}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-black/60 px-3.5 py-2.5 text-base text-stone-950 dark:text-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>

              {authTab !== 'recover' && (
                <div>
                  <label className="block text-sm font-semibold text-stone-800 dark:text-amber-100 mb-1">
                    {t.passwordLabel}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-black/60 px-3.5 py-2.5 text-base text-stone-950 dark:text-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
              )}

              {authFeedback && (
                <div
                  className={`rounded-xl p-3 text-sm font-medium ${
                    authFeedback.type === 'error'
                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/35'
                      : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/35'
                  }`}
                >
                  {authFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full water-drop-btn water-drop-plus rounded-xl py-3 px-4 text-base font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>
                  {authTab === 'signin'
                    ? t.signInBtn
                    : authTab === 'signup'
                      ? t.signUpBtn
                      : t.sendResetBtn}
                </span>
              </button>
            </form>
          </div>
        )}

        {/* Offline File Export / Import */}
        <div className="pt-4 border-t border-amber-300/60 dark:border-amber-500/25 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void onDownloadLocalEncryptedFile()}
            className="water-drop-btn water-drop-neutral text-stone-900 dark:text-amber-100 rounded-xl px-4 py-2.5 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{t.exportJsonBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="water-drop-btn water-drop-neutral text-stone-900 dark:text-amber-100 rounded-xl px-4 py-2.5 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>
              {language === 'bn' ? 'ফাইল থেকে রিস্টোর' : 'Import Encrypted File'}
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void onImportLocalEncryptedFile(file);
                e.target.value = '';
              }
            }}
          />
        </div>
      </div>

      {/* Right Column: Direct Google Drive Encrypted Backup & Restore */}
      <div className="rounded-3xl border border-amber-400/50 dark:border-amber-500/30 bg-white/90 dark:bg-[#110e09]/92 p-6 space-y-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-stone-950 dark:text-amber-50">
              {t.driveSectionTitle}
            </h2>
            <p className="mt-1.5 text-sm font-medium text-stone-700 dark:text-amber-200/85 leading-relaxed">
              {t.driveSectionDesc}
            </p>
          </div>
        </div>

        {!driveAccessToken ? (
          <div className="rounded-2xl border border-amber-300/60 dark:border-amber-500/25 bg-amber-50/70 dark:bg-black/60 p-5 space-y-3.5">
            <p className="text-sm font-medium text-stone-800 dark:text-amber-100 leading-relaxed">
              {language === 'bn'
                ? 'আপনার নিজের Google Drive-এ সরাসরি এনক্রিপ্টেড ব্যাকআপ সেভ বা রিস্টোর করতে নিচের বাটনে ক্লিক করে Google অ্যাকাউন্ট যুক্ত করুন।'
                : 'Connect your Google account below to save or restore AES-256 encrypted backups directly inside your personal Google Drive.'}
            </p>
            <button
              type="button"
              disabled={!isOnline || authLoading}
              onClick={() => void handleGoogleClick()}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span>{t.driveConnectBtn}</span>
              </div>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={!isOnline || driveBusy}
                onClick={() => setConfirmState({ kind: 'save' })}
                className="water-drop-btn water-drop-plus rounded-xl px-4 py-3 text-sm font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <CloudUpload className="w-4 h-4" />
                <span>{t.driveSaveBtn}</span>
              </button>

              <button
                type="button"
                disabled={!isOnline || driveBusy}
                onClick={() => void onLoadDriveBackups()}
                className="water-drop-btn water-drop-neutral text-stone-900 dark:text-amber-100 rounded-xl px-4 py-3 text-sm font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${driveBusy ? 'animate-spin' : ''}`} />
                <span>{t.driveRefreshBtn}</span>
              </button>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-stone-700 dark:text-amber-200/85 mb-2">
                {t.driveBackupsList}
              </h3>

              {driveBackups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-amber-400/50 dark:border-amber-500/30 p-6 text-center text-sm font-medium text-stone-600 dark:text-amber-200/80">
                  {t.driveNoBackups}
                </div>
              ) : (
                <div className="divide-y divide-amber-200/70 dark:divide-amber-500/20 rounded-2xl border border-amber-300/60 dark:border-amber-500/25">
                  {driveBackups.map((file) => (
                    <div
                      key={file.id}
                      className="p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-stone-950 dark:text-amber-50 truncate">
                          {file.name}
                        </div>
                        <div className="text-xs font-medium text-stone-600 dark:text-amber-200/80">
                          {formatTimeLabel(new Date(file.modifiedTime).getTime(), language)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={driveBusy}
                          onClick={() =>
                            setConfirmState({
                              kind: 'restore',
                              fileId: file.id,
                              fileName: file.name,
                            })
                          }
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          {t.driveRestoreBtn}
                        </button>
                        <button
                          type="button"
                          disabled={driveBusy}
                          onClick={() =>
                            setConfirmState({
                              kind: 'delete',
                              fileId: file.id,
                              fileName: file.name,
                            })
                          }
                          aria-label={t.driveDeleteBtn}
                          className="p-2 rounded-lg text-stone-500 dark:text-amber-300/70 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Explicit Confirmation Dialog for All Google Drive Mutations */}
      <ConfirmDialog
        open={confirmState !== null}
        title={
          confirmState?.kind === 'save'
            ? t.driveConfirmOverwriteTitle
            : confirmState?.kind === 'restore'
              ? t.driveConfirmRestoreTitle
              : t.driveConfirmDeleteTitle
        }
        description={
          confirmState?.kind === 'save'
            ? t.driveConfirmOverwriteDesc
            : confirmState?.kind === 'restore'
              ? `${t.driveConfirmRestoreDesc} (${confirmState.fileName})`
              : `${t.driveConfirmDeleteDesc} (${confirmState?.kind === 'delete' ? confirmState.fileName : ''})`
        }
        confirmLabel={t.confirm}
        cancelLabel={t.cancel}
        destructive={confirmState?.kind === 'delete'}
        busy={driveBusy}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          const target = confirmState;
          setConfirmState(null);
          if (!target) return;
          if (target.kind === 'save') {
            void onSaveDriveBackup();
          } else if (target.kind === 'restore') {
            void onRestoreDriveBackup(target.fileId);
          } else if (target.kind === 'delete') {
            void onDeleteDriveBackup(target.fileId);
          }
        }}
      />
    </div>
  );
};
