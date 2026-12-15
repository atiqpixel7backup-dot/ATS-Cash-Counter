import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { COPY } from '../i18n/translations';
import { Language } from '../types/cash';

interface SplashScreenProps {
  visible: boolean;
  language: Language;
  onDone: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  visible,
  language,
  onDone,
}) => {
  const t = COPY[language];

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(onDone, 1250);
    return () => window.clearTimeout(timer);
  }, [visible, onDone]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          onClick={onDone}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#070605] text-amber-50 px-6 cursor-pointer select-none"
        >
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-amber-500/20 blur-3xl" />
          </div>

          <motion.div
            initial={{ scale: 0.85, opacity: 0, y: 14 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex flex-col items-center text-center max-w-sm"
          >
            {/* 3D Glossy Vault Emblem */}
            <div className="w-24 h-24 rounded-3xl water-drop-btn water-drop-note-active flex flex-col items-center justify-center gap-1.5 p-3 mb-6">
              <div className="w-12 h-2.5 rounded-full bg-white/95 shadow-sm" />
              <div className="w-12 h-2.5 rounded-full bg-white/80 shadow-sm" />
              <div className="w-12 h-2.5 rounded-full bg-white/65 shadow-sm" />
            </div>

            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-amber-300">
              {t.appName}
            </h1>
            <p className="mt-2.5 text-base text-amber-100 font-semibold">
              {t.appSubtitle}
            </p>
            <div className="mt-5 flex items-center gap-2 text-sm text-amber-200/90">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{t.splashTagline}</span>
            </div>

            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 1.05, ease: 'easeInOut' }}
              className="mt-8 w-48 h-1.5 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 origin-left"
            />

            <button
              type="button"
              onClick={onDone}
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-300 hover:text-white transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              {t.skipSplash}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
