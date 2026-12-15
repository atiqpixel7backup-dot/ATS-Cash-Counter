import React, { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Minus, Plus, Wallet } from 'lucide-react';
import { COPY, formatCount, formatCurrency } from '../i18n/translations';
import { Denomination, DrawerConfig, DrawerCounts, Language } from '../types/cash';

interface DrawerCompartmentProps {
  config: DrawerConfig;
  counts: DrawerCounts;
  selectedNote: Denomination | null;
  language: Language;
  onSelectNote: (drawerId: DrawerConfig['id'], note: Denomination) => void;
  onAdjustNote: (
    drawerId: DrawerConfig['id'],
    note: Denomination | null,
    delta: number,
    memo?: string
  ) => { ok: boolean; reason?: 'no_note' | 'below_zero' };
}

export const DrawerCompartment: React.FC<DrawerCompartmentProps> = ({
  config,
  counts,
  selectedNote,
  language,
  onSelectNote,
  onAdjustNote,
}) => {
  const t = COPY[language];
  const [stepMultiplier, setStepMultiplier] = useState<1 | 5 | 10>(1);
  const [memo, setMemo] = useState('');
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);

  const drawerTotal = config.denominations.reduce(
    (sum, denom) => sum + denom * (counts[denom] || 0),
    0
  );
  const drawerNoteCount = config.denominations.reduce(
    (sum, denom) => sum + (counts[denom] || 0),
    0
  );

  const showNotice = (msg: string) => {
    setInlineNotice(msg);
    window.setTimeout(() => {
      setInlineNotice((prev) => (prev === msg ? null : prev));
    }, 2200);
  };

  const handleAdjust = (sign: 1 | -1) => {
    const res = onAdjustNote(
      config.id,
      selectedNote,
      sign * stepMultiplier,
      memo.trim() || undefined
    );
    if (!res.ok) {
      if (res.reason === 'no_note') {
        showNotice(t.selectNoteFirstWarning);
      } else if (res.reason === 'below_zero') {
        showNotice(t.cannotGoNegative);
      }
      return;
    }
    if (memo.trim()) {
      setMemo('');
    }
  };

  const accentBadgeClass =
    config.accentHue === 'amber'
      ? 'text-amber-700 dark:text-amber-300 bg-amber-500/15 border border-amber-500/30'
      : config.accentHue === 'sky'
        ? 'text-amber-800 dark:text-amber-200 bg-amber-400/15 border border-amber-400/35'
        : 'text-amber-900 dark:text-yellow-300 bg-yellow-500/15 border border-yellow-500/30';

  return (
    <section
      aria-label={language === 'bn' ? config.titleBn : config.titleEn}
      className="rounded-3xl border border-amber-400/50 dark:border-amber-500/30 bg-white/90 dark:bg-[#110e09]/92 p-5 sm:p-6 shadow-[0_12px_30px_-10px_rgba(180,83,9,0.16)] dark:shadow-[0_14px_34px_-10px_rgba(0,0,0,0.85)] flex flex-col justify-between"
    >
      {/* Compartment Header */}
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${accentBadgeClass}`}
            >
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-stone-950 dark:text-amber-50 truncate">
                {language === 'bn' ? config.titleBn : config.titleEn}
              </h2>
              <p className="text-sm font-medium text-stone-700 dark:text-amber-200/85 truncate">
                {language === 'bn' ? config.subtitleBn : config.subtitleEn}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-xs font-semibold text-stone-700 dark:text-amber-200/85">
              {t.drawerTotalLabel}
            </div>
            <div className="text-2xl font-extrabold font-mono-num text-emerald-700 dark:text-emerald-400">
              {formatCurrency(drawerTotal, language)}
            </div>
            <div className="text-xs font-semibold text-stone-700 dark:text-amber-200/90 font-mono-num">
              {formatCount(drawerNoteCount)} {t.notesUnit}
            </div>
          </div>
        </div>

        {/* Denomination Water-Drop Buttons Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3.5">
          {config.denominations.map((denom) => {
            const isSelected = selectedNote === denom;
            const count = counts[denom] || 0;
            const noteSubtotal = denom * count;

            return (
              <motion.button
                key={denom}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onSelectNote(config.id, denom)}
                aria-pressed={isSelected}
                className={`water-drop-btn rounded-2xl p-4 text-left min-h-[84px] flex flex-col justify-between cursor-pointer ${
                  isSelected
                    ? 'water-drop-note-active'
                    : 'water-drop-note text-stone-950 dark:text-amber-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="text-xl sm:text-2xl font-extrabold font-mono-num tracking-tight">
                    ৳{denom}
                  </span>
                  {isSelected ? (
                    <CheckCircle2 className="w-5 h-5 text-white shrink-0 drop-shadow-sm" />
                  ) : (
                    <span className="text-sm font-mono-num font-bold text-amber-800 dark:text-amber-300">
                      ×{formatCount(count)}
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-baseline justify-between gap-1 w-full">
                  <span
                    className={`text-sm font-mono-num font-bold ${
                      isSelected
                        ? 'text-white'
                        : 'text-stone-800 dark:text-amber-100'
                    }`}
                  >
                    {formatCurrency(noteSubtotal, language)}
                  </span>
                  {isSelected && (
                    <span className="text-sm font-mono-num font-bold text-white">
                      ×{formatCount(count)}
                    </span>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Selected Note Status + Step Multiplier + +/- Controls */}
      <div className="mt-5 pt-4 border-t border-amber-300/60 dark:border-amber-500/25 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-stone-800 dark:text-amber-100 truncate">
            {selectedNote ? (
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                {t.selectedNoteLabel}: ৳{selectedNote}
              </span>
            ) : (
              <span>{t.selectNotePrompt}</span>
            )}
          </div>

          {/* Step Multiplier Segmented Control */}
          <div
            className="flex items-center gap-1 p-0.5 rounded-lg bg-amber-100/90 dark:bg-amber-950/70 border border-amber-300/60 dark:border-amber-500/25 shrink-0"
            role="group"
            aria-label="Step multiplier"
          >
            {([1, 5, 10] as const).map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => setStepMultiplier(step)}
                className={`px-2.5 py-1 text-xs font-mono-num font-bold rounded-md transition-colors cursor-pointer ${
                  stepMultiplier === step
                    ? 'bg-white dark:bg-amber-500 text-stone-950 dark:text-stone-950 shadow-xs'
                    : 'text-stone-700 dark:text-amber-200 hover:text-stone-950 dark:hover:text-white'
                }`}
              >
                ×{step}
              </button>
            ))}
          </div>
        </div>

        {/* Optional Quick Memo */}
        <input
          type="text"
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          maxLength={48}
          placeholder={t.quickNotePlaceholder}
          className="w-full rounded-xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-black/60 px-3.5 py-2.5 text-sm font-medium text-stone-950 dark:text-amber-50 placeholder:text-stone-500 dark:placeholder:text-amber-200/50 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
        />

        {inlineNotice && (
          <div className="text-sm font-semibold text-amber-700 dark:text-amber-300">
            {inlineNotice}
          </div>
        )}

        {/* Prominent 3D Water-Drop + / - Buttons */}
        <div className="grid grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => handleAdjust(-1)}
            className="water-drop-btn water-drop-minus rounded-2xl py-3.5 px-4 min-h-[56px] flex items-center justify-center gap-2 text-base font-bold whitespace-nowrap cursor-pointer"
          >
            <Minus className="w-5 h-5 shrink-0" />
            <span>
              {t.cashOutBtn} {stepMultiplier > 1 ? `×${stepMultiplier}` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleAdjust(1)}
            className="water-drop-btn water-drop-plus rounded-2xl py-3.5 px-4 min-h-[56px] flex items-center justify-center gap-2 text-base font-bold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-5 h-5 shrink-0" />
            <span>
              {t.cashInBtn} {stepMultiplier > 1 ? `×${stepMultiplier}` : ''}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};
