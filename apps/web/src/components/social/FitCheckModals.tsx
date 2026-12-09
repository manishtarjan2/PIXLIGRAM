import React from 'react';
import { IndianRupee, RefreshCw, Shirt, Wallet, X } from 'lucide-react';

interface FitCheckModalsProps {
  fcTipTargetPost: any;
  fcTipAmount: number;
  fcTipRating: number;
  fcTipMessage: string;
  fcTipSending: boolean;
  onCloseTip: () => void;
  onChangeTipAmount: (amt: number) => void;
  onChangeTipRating: (score: number) => void;
  onChangeTipMessage: (msg: string) => void;
  onSubmitTip: (e: React.FormEvent) => void;
  fcWalletOpen: boolean;
  fcWalletLoading: boolean;
  fcWalletData: any;
  fcWithdrawUpi: string;
  fcWithdrawAmt: string;
  fcWithdrawSending: boolean;
  onCloseWallet: () => void;
  onChangeWithdrawUpi: (upi: string) => void;
  onChangeWithdrawAmt: (amt: string) => void;
  onSubmitWithdraw: (e: React.FormEvent) => void;
}

export const FitCheckModals: React.FC<FitCheckModalsProps> = ({
  fcTipTargetPost,
  fcTipAmount,
  fcTipRating,
  fcTipMessage,
  fcTipSending,
  onCloseTip,
  onChangeTipAmount,
  onChangeTipRating,
  onChangeTipMessage,
  onSubmitTip,
  fcWalletOpen,
  fcWalletLoading,
  fcWalletData,
  fcWithdrawUpi,
  fcWithdrawAmt,
  fcWithdrawSending,
  onCloseWallet,
  onChangeWithdrawUpi,
  onChangeWithdrawAmt,
  onSubmitWithdraw
}) => {
  return (
    <>
      {fcTipTargetPost && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => !fcTipSending && onCloseTip()}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full sm:max-w-md bg-slate-900 border border-emerald-500/40 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-emerald-950/50 to-slate-950">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                  <Shirt className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-white truncate">Super-Rate &amp; Tip Creator</h3>
                  <p className="text-[11px] text-slate-400 truncate">
                    Send UPI tip directly to {fcTipTargetPost.author_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !fcTipSending && onCloseTip()}
                className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={onSubmitTip} className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Select Tip Amount (INR)</label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[5, 10, 20, 50, 100].map(amt => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => onChangeTipAmount(amt)}
                      className={`py-2 rounded-xl text-xs font-black border transition-all ${fcTipAmount === amt
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md shadow-emerald-500/25'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-emerald-500/50'
                        }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Super-Rating Score</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { score: 8, label: '8/10 Fresh ✨' },
                    { score: 9, label: '9/10 Drip 💎' },
                    { score: 10, label: '10/10 Fire 🔥' }
                  ].map(opt => (
                    <button
                      key={opt.score}
                      type="button"
                      onClick={() => onChangeTipRating(opt.score)}
                      className={`py-2 rounded-xl text-xs font-bold border transition-all ${fcTipRating === opt.score
                        ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-amber-400/50'
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Compliment Note (Optional)</label>
                <input
                  type="text"
                  maxLength={160}
                  placeholder="Love that jacket & sneakers combo!"
                  value={fcTipMessage}
                  onChange={e => onChangeTipMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={fcTipSending}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black text-sm hover:brightness-110 shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <IndianRupee className="w-4 h-4" />
                {fcTipSending ? 'Processing Tip...' : `Send ₹${fcTipAmount} Super-Rate (${fcTipRating}/10)`}
              </button>
            </form>
          </div>
        </div>
      )}

      {fcWalletOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={onCloseWallet}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full sm:max-w-lg bg-slate-900 border border-emerald-500/40 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-emerald-950/50 to-slate-950">
              <div className="flex items-center gap-2.5">
                <Wallet className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="text-sm font-extrabold text-white">FC Creator Wallet</h3>
                  <p className="text-[11px] text-slate-400">Your Fit Check ratings, tips &amp; UPI payouts</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseWallet}
                className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto dark-scroll">
              {fcWalletLoading && !fcWalletData ? (
                <div className="py-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" /> Loading earnings...
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-950/40 border border-emerald-500/35 text-center">
                      <div className="text-[10px] font-bold uppercase text-emerald-300">Available</div>
                      <div className="text-xl font-black text-white mt-0.5">₹{fcWalletData?.availableBalanceInr || 0}</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 text-center">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Total Earned</div>
                      <div className="text-xl font-black text-cyan-300 mt-0.5">₹{fcWalletData?.totalEarnedInr || 0}</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 text-center">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Avg Fit Score</div>
                      <div className="text-xl font-black text-amber-300 mt-0.5">
                        {fcWalletData?.avgFitScore ? `★ ${fcWalletData.avgFitScore}` : '—'}
                      </div>
                    </div>
                  </div>

                  <form onSubmit={onSubmitWithdraw} className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2.5">
                    <div className="text-xs font-bold text-white flex items-center justify-between">
                      <span>Withdraw to UPI</span>
                      <span className="text-[10px] text-slate-400">Min ₹10</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="UPI ID (e.g. name@oksbi)"
                        value={fcWithdrawUpi}
                        onChange={e => onChangeWithdrawUpi(e.target.value)}
                        className="sm:col-span-2 px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                        required
                      />
                      <input
                        type="number"
                        min={10}
                        placeholder="Amount ₹"
                        value={fcWithdrawAmt}
                        onChange={e => onChangeWithdrawAmt(e.target.value)}
                        className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={fcWithdrawSending || (fcWalletData?.availableBalanceInr || 0) < 10}
                      className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs hover:brightness-110 disabled:opacity-40"
                    >
                      {fcWithdrawSending ? 'Submitting Payout...' : 'Withdraw Earnings via UPI'}
                    </button>
                  </form>

                  <div className="space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Recent Fit Check Tips ({fcWalletData?.totalTipsCount || 0})
                    </div>
                    {(!fcWalletData?.recentTips || fcWalletData.recentTips.length === 0) ? (
                      <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 text-center text-xs text-slate-400">
                        Post outfits in <strong>FC • Fit Check</strong> to receive paid Super-Ratings &amp; tips from fans!
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {fcWalletData.recentTips.map((t: any) => (
                          <div key={t.id} className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">
                                {t.tipperName} <span className="text-amber-300 font-semibold">• {t.superRating}/10 🔥</span>
                              </div>
                              {t.message && <div className="text-[11px] text-slate-400 truncate">"{t.message}"</div>}
                            </div>
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-black shrink-0">
                              +₹{t.amountInr}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
