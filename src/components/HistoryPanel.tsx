import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, RotateCcw, Search, Trash2 } from 'lucide-react';
import { COPY, formatCount, formatCurrency, formatTimeLabel, getDrawerName } from '../i18n/translations';
import { DrawerId, Language, TransactionEntry } from '../types/cash';

interface HistoryPanelProps {
  transactions: TransactionEntry[];
  language: Language;
  onDeleteTransaction: (txId: string) => void;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  transactions,
  language,
  onDeleteTransaction,
}) => {
  const t = COPY[language];
  const [typeFilter, setTypeFilter] = useState<'all' | 'in' | 'out'>('all');
  const [drawerFilter, setDrawerFilter] = useState<'all' | DrawerId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const summary = useMemo(() => {
    let cashIn = 0;
    let cashOut = 0;
    for (const tx of transactions) {
      if (tx.txType === 'in') cashIn += tx.amount;
      else if (tx.txType === 'out') cashOut += tx.amount;
    }
    return {
      cashIn,
      cashOut,
      net: cashIn - cashOut,
    };
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.txType !== typeFilter) return false;
      if (drawerFilter !== 'all' && tx.drawerId !== drawerFilter) return false;
      if (q) {
        const hay = `${tx.denomination} ${tx.amount} ${tx.note || ''} ${getDrawerName(
          tx.drawerId,
          language
        )}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, typeFilter, drawerFilter, searchQuery, language]);

  return (
    <div className="space-y-5">
      {/* Daily Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-amber-400/50 dark:border-amber-500/30 bg-white/90 dark:bg-[#110e09]/92 p-5">
          <div className="text-sm font-semibold text-stone-700 dark:text-amber-200/85">
            {t.todayIn}
          </div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-extrabold font-mono-num text-emerald-700 dark:text-emerald-400">
            +{formatCurrency(summary.cashIn, language)}
          </div>
        </div>
        <div className="rounded-2xl border border-amber-400/50 dark:border-amber-500/30 bg-white/90 dark:bg-[#110e09]/92 p-5">
          <div className="text-sm font-semibold text-stone-700 dark:text-amber-200/85">
            {t.todayOut}
          </div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-extrabold font-mono-num text-rose-700 dark:text-rose-400">
            -{formatCurrency(summary.cashOut, language)}
          </div>
        </div>
        <div className="rounded-2xl border border-amber-400/50 dark:border-amber-500/30 bg-white/90 dark:bg-[#110e09]/92 p-5">
          <div className="text-sm font-semibold text-stone-700 dark:text-amber-200/85">
            {t.netFlow}
          </div>
          <div
            className={`mt-1.5 text-2xl sm:text-3xl font-extrabold font-mono-num ${
              summary.net >= 0
                ? 'text-stone-950 dark:text-amber-50'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {summary.net > 0 ? '+' : ''}
            {formatCurrency(summary.net, language)}
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="rounded-2xl border border-amber-400/50 dark:border-amber-500/30 bg-white/90 dark:bg-[#110e09]/92 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h2 className="text-lg sm:text-xl font-bold text-stone-950 dark:text-amber-50">
            {t.historyTitle}
          </h2>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Type Filter */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-amber-100/90 dark:bg-amber-950/60 border border-amber-300/60 dark:border-amber-500/25">
              {(['all', 'in', 'out'] as const).map((ft) => (
                <button
                  key={ft}
                  type="button"
                  onClick={() => setTypeFilter(ft)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    typeFilter === ft
                      ? 'bg-white dark:bg-amber-500 text-stone-950 shadow-xs'
                      : 'text-stone-700 dark:text-amber-200 hover:text-stone-950 dark:hover:text-white'
                  }`}
                >
                  {ft === 'all' ? t.filterAll : ft === 'in' ? t.filterIn : t.filterOut}
                </button>
              ))}
            </div>

            {/* Drawer Filter */}
            <select
              value={drawerFilter}
              onChange={(e) => setDrawerFilter(e.target.value as 'all' | DrawerId)}
              className="rounded-xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-black/60 px-3.5 py-2.5 text-sm font-semibold text-stone-900 dark:text-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            >
              <option value="all">{t.filterAll}</option>
              <option value="drawer_1">{t.box1Short}</option>
              <option value="drawer_2">{t.box2Short}</option>
              <option value="drawer_3">{t.box3Short}</option>
            </select>

            {/* Search */}
            <div className="relative flex-1 sm:flex-initial min-w-[200px]">
              <Search className="w-4 h-4 text-amber-700 dark:text-amber-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={language === 'bn' ? 'নোট বা বিবরণ খুঁজুন...' : 'Search note or memo...'}
                className="w-full rounded-xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-black/60 pl-9 pr-3.5 py-2.5 text-sm font-medium text-stone-950 dark:text-amber-50 placeholder:text-stone-500 dark:placeholder:text-amber-200/50 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
          </div>
        </div>

        {/* Transaction Rows */}
        <div className="mt-5 divide-y divide-amber-200/70 dark:divide-amber-500/20">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-base font-medium text-stone-600 dark:text-amber-200/80">
              {t.historyEmpty}
            </div>
          ) : (
            filtered.map((tx) => {
              const isIn = tx.txType === 'in';
              const isReset = tx.txType === 'reset';

              return (
                <div
                  key={tx.id}
                  className="py-3.5 flex items-center justify-between gap-3 hover:bg-amber-50/70 dark:hover:bg-amber-950/30 rounded-xl px-2.5 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isReset
                          ? 'bg-amber-200/70 dark:bg-amber-900/40 text-stone-800 dark:text-amber-200'
                          : isIn
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {isReset ? (
                        <RotateCcw className="w-4 h-4" />
                      ) : isIn ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="text-base font-bold text-stone-950 dark:text-amber-50 truncate">
                        {isReset
                          ? language === 'bn'
                            ? 'হিসাব রিসেট'
                            : 'Drawer Reset'
                          : `৳${tx.denomination} × ${formatCount(tx.deltaCount)}`}
                        {tx.note ? ` · ${tx.note}` : ''}
                      </div>
                      <div className="text-sm font-medium text-stone-700 dark:text-amber-200/80 flex items-center gap-1.5 truncate">
                        <span>{getDrawerName(tx.drawerId, language)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimeLabel(tx.createdAt, language)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-base font-extrabold font-mono-num ${
                        isReset
                          ? 'text-stone-600 dark:text-amber-200/75'
                          : isIn
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {isReset
                        ? formatCurrency(tx.amount, language)
                        : `${isIn ? '+' : '-'}${formatCurrency(tx.amount, language)}`}
                    </span>

                    <button
                      type="button"
                      onClick={() => onDeleteTransaction(tx.id)}
                      aria-label="Delete entry"
                      className="p-2 rounded-lg text-stone-500 dark:text-amber-300/70 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
