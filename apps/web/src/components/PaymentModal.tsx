import React, { useState, useEffect } from 'react';
import { QrCode, Smartphone, CheckCircle2, ShieldCheck, ArrowRight, Lock, Loader2, Film, AlertCircle, Building2, Copy } from 'lucide-react';

interface PaymentModalItem {
  id: string;
  name: string;
  type?: string;
  previewUrl?: string | null;
  thumbnailUrl?: string | null;
  downloadPrice?: number;
}

interface PaymentModalProps {
  photo: {
    id: string;
    name: string;
    type?: string;
    previewUrl?: string | null;
    thumbnailUrl?: string | null;
    downloadPrice: number;
  };
  items?: PaymentModalItem[];
  eventTitle: string;
  guestToken?: string;
  faceMatchToken?: string | null;
  onClose: () => void;
  onSuccess: (downloadUrl: string, downloads?: Array<{ mediaId: string; originalFilename?: string; downloadUrl: string; token?: string }>) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({ photo, items, eventTitle, guestToken, faceMatchToken, onClose, onSuccess }) => {
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'qr' | 'bank' | 'card'>('upi');
  const [upiId, setUpiId] = useState('guest@okhdfcbank');
  const [isProcessing, setIsProcessing] = useState(false);
  const [step, setStep] = useState<'details' | 'authenticating' | 'complete'>('details');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [receiverConfig, setReceiverConfig] = useState<{
    paymentUpiId?: string;
    paymentUpiName?: string;
    paymentQrImageUrl?: string;
    bankAccountHolder?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    bankName?: string;
    bankBranch?: string;
  }>({});

  useEffect(() => {
    fetch('/api/v1/system/public-config')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data) setReceiverConfig(data);
      })
      .catch(() => {});
  }, []);

  const copyValue = (key: string, val: string) => {
    if (!val) return;
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const targetItems: PaymentModalItem[] = items && items.length > 0 ? items : [photo];
  const isBatch = targetItems.length > 1;
  const fallbackUnit = guestToken ? 50 : 3;
  const totalAmount = targetItems.reduce((sum, item) => sum + Number(item.downloadPrice ?? fallbackUnit), 0);
  const isVideo = photo.type === 'video';
  const thumbSrc = photo.thumbnailUrl || photo.previewUrl || '';

  const handlePay = async () => {
    setIsProcessing(true);
    setStep('authenticating');
    setErrorMsg(null);

    try {
      // 1. Create single or batch order on backend (enforces server-side Face AI tier pricing)
      const orderRes = isBatch
        ? await fetch('/api/v1/media/batch-order', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mediaIds: targetItems.map(i => i.id),
              buyerName: 'Guest Relatives',
              ...(guestToken ? { guestToken } : {}),
              ...(faceMatchToken ? { faceMatchToken } : {})
            })
          })
        : await fetch(`/api/v1/media/${targetItems[0].id}/create-order`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              buyerName: 'Guest Relatives',
              ...(guestToken ? { guestToken } : {}),
              ...(faceMatchToken ? { faceMatchToken } : {})
            })
          });
      const orderData = await orderRes.json();
      if (!orderRes.ok) throw new Error(orderData.error || 'Failed to create order');

      // 2. Simulate server-side payment gateway webhook & signature verification
      setTimeout(async () => {
        try {
          const verifyRes = await fetch('/api/v1/payments/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderId: orderData.orderId,
              gatewayPaymentId: `pay_razor_${Date.now()}`
            })
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) throw new Error(verifyData.error || 'Payment verification failed');

          setStep('complete');
          setIsProcessing(false);
          const downloadsList = Array.isArray(verifyData.downloads) && verifyData.downloads.length > 0
            ? verifyData.downloads
            : verifyData.downloadUrl
              ? [{ mediaId: targetItems[0].id, originalFilename: targetItems[0].name, downloadUrl: verifyData.downloadUrl }]
              : [];
          setTimeout(() => {
            onSuccess(verifyData.downloadUrl, downloadsList);
          }, 900);
        } catch (err: any) {
          setErrorMsg(err.message || 'Payment verification failed');
          setIsProcessing(false);
          setStep('details');
        }
      }, 1200);

    } catch (err: any) {
      setErrorMsg(err.message || 'Payment failed');
      setIsProcessing(false);
      setStep('details');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200 overflow-y-auto">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Instant UPI Checkout</h3>
              <p className="text-[11px] text-slate-400 font-mono">256-bit Encrypted Payment</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            disabled={isProcessing}
            className="w-7 h-7 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-xs transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {step === 'details' && (
            <>
              {/* Item preview summary */}
              <div className="flex gap-4 p-3.5 rounded-2xl bg-slate-950 border border-slate-800/80 items-center">
                {thumbSrc ? (
                  <img
                    src={thumbSrc}
                    alt={photo.name}
                    className="w-16 h-16 rounded-xl object-cover border border-slate-800 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-cyan-400 shrink-0">
                    <Film className="w-6 h-6" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] text-cyan-400 uppercase font-mono tracking-wider font-semibold block truncate">
                    {eventTitle} • {isBatch ? `${targetItems.length} Selected Files` : isVideo ? 'HD Video' : 'Original Photo'}
                  </span>
                  <h4 className="text-xs font-bold text-white truncate mt-0.5">
                    {isBatch ? `${targetItems.length} original photos & videos` : photo.name}
                  </h4>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm font-black text-emerald-400">₹{totalAmount}</span>
                    {guestToken && (
                      <span className={`px-1.5 py-0.5 rounded text-[9px] border font-semibold ${
                        faceMatchToken && !isBatch && Number(photo.downloadPrice ?? 50) <= 10
                          ? 'bg-emerald-950 text-emerald-400 border-emerald-800/60'
                          : !isBatch && Number(photo.downloadPrice ?? 50) >= 50
                            ? 'bg-amber-950 text-amber-300 border-amber-700/60'
                            : 'bg-cyan-950 text-cyan-300 border-cyan-800/60'
                      }`}>
                        {isBatch
                          ? 'Smart Face Pricing'
                          : Number(photo.downloadPrice ?? 50) <= 10
                            ? 'Your Photo Rate'
                            : 'Other Person Rate'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-2">Select Payment Method</label>
                <div className="grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('upi')}
                    className={`p-2.5 rounded-xl border text-center transition-all ${
                      paymentMethod === 'upi'
                        ? 'bg-cyan-500/10 border-cyan-500 text-cyan-300 font-bold'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 mx-auto mb-1" />
                    <span className="text-[11px] block">UPI</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('qr')}
                    className={`p-2.5 rounded-xl border text-center transition-all ${
                      paymentMethod === 'qr'
                        ? 'bg-cyan-500/10 border-cyan-500 text-cyan-300 font-bold'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <QrCode className="w-4 h-4 mx-auto mb-1" />
                    <span className="text-[11px] block">Scan QR</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bank')}
                    className={`p-2.5 rounded-xl border text-center transition-all ${
                      paymentMethod === 'bank'
                        ? 'bg-cyan-500/10 border-cyan-500 text-cyan-300 font-bold'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Building2 className="w-4 h-4 mx-auto mb-1" />
                    <span className="text-[11px] block">Bank</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`p-2.5 rounded-xl border text-center transition-all ${
                      paymentMethod === 'card'
                        ? 'bg-cyan-500/10 border-cyan-500 text-cyan-300 font-bold'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Lock className="w-4 h-4 mx-auto mb-1" />
                    <span className="text-[11px] block">Cards</span>
                  </button>
                </div>
              </div>

              {/* UPI ID input + Merchant Receiver */}
              {paymentMethod === 'upi' && (
                <div className="space-y-2.5">
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <span className="text-slate-500 block text-[10px]">Pay To ({receiverConfig.paymentUpiName || 'Pixligram Platform'})</span>
                      <span className="font-mono font-bold text-emerald-400 truncate block">
                        {receiverConfig.paymentUpiId || 'pixligram@upi'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyValue('upi', receiverConfig.paymentUpiId || 'pixligram@upi')}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-cyan-300 hover:text-white font-semibold shrink-0 inline-flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" /> {copiedField === 'upi' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] text-slate-400">Your UPI ID (VPA)</label>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => setUpiId('guest@okaxis')} className="px-2 py-0.5 bg-slate-900 border border-slate-800 rounded-md text-[10px] text-cyan-400 hover:bg-slate-800">GPay</button>
                      <button type="button" onClick={() => setUpiId('guest@ybl')} className="px-2 py-0.5 bg-slate-900 border border-slate-800 rounded-md text-[10px] text-purple-400 hover:bg-slate-800">PhonePe</button>
                      <button type="button" onClick={() => setUpiId('guest@paytm')} className="px-2 py-0.5 bg-slate-900 border border-slate-800 rounded-md text-[10px] text-sky-400 hover:bg-slate-800">Paytm</button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={upiId}
                    onChange={e => setUpiId(e.target.value)}
                    placeholder="yourname@upi"
                    className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500 font-mono"
                  />
                  <span className="text-[10px] text-slate-500 block">Instant 1-click mobile verification on iOS & Android</span>
                </div>
              )}

              {paymentMethod === 'qr' && (
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-center space-y-2">
                  <div className="w-36 h-36 mx-auto bg-white p-2 rounded-xl overflow-hidden flex items-center justify-center">
                    <img
                      src={
                        receiverConfig.paymentQrImageUrl
                          ? receiverConfig.paymentQrImageUrl
                          : `/api/v1/social/qr?text=${encodeURIComponent(`upi://pay?pa=${receiverConfig.paymentUpiId || 'pixligram@upi'}&pn=${receiverConfig.paymentUpiName || 'Pixligram'}&am=${totalAmount}&cu=INR`)}`
                      }
                      alt="Official Payment QR Code"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <span className="text-[11px] text-slate-300 font-semibold block">
                    Scan via GPay / PhonePe / Paytm to pay ₹{totalAmount}
                  </span>
                  <span className="text-[10px] font-mono text-cyan-400 block">
                    UPI: {receiverConfig.paymentUpiId || 'pixligram@upi'}
                  </span>
                </div>
              )}

              {paymentMethod === 'bank' && (
                <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                  {receiverConfig.bankAccountNumber ? (
                    <>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Account Holder:</span>
                        <span className="text-white font-semibold text-right">{receiverConfig.bankAccountHolder || receiverConfig.paymentUpiName}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Bank Name:</span>
                        <span className="text-white font-semibold text-right">
                          {receiverConfig.bankName || 'Partner Bank'}{receiverConfig.bankBranch ? ` (${receiverConfig.bankBranch})` : ''}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Account No:</span>
                        <button
                          type="button"
                          onClick={() => copyValue('acct', receiverConfig.bankAccountNumber || '')}
                          className="font-mono font-bold text-emerald-400 inline-flex items-center gap-1 hover:underline"
                        >
                          {receiverConfig.bankAccountNumber} <Copy className="w-3 h-3" />
                          {copiedField === 'acct' && <span className="text-[10px] text-cyan-300 ml-1">Copied</span>}
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">IFSC Code:</span>
                        <button
                          type="button"
                          onClick={() => copyValue('ifsc', receiverConfig.bankIfsc || '')}
                          className="font-mono font-bold text-cyan-300 inline-flex items-center gap-1 hover:underline"
                        >
                          {receiverConfig.bankIfsc} <Copy className="w-3 h-3" />
                          {copiedField === 'ifsc' && <span className="text-[10px] text-emerald-300 ml-1">Copied</span>}
                        </button>
                      </div>
                    </>
                  ) : (
                    <span className="text-slate-400 block text-center py-2">
                      Bank account transfer not configured yet. Please pay via UPI or Scan QR.
                    </span>
                  )}
                </div>
              )}

              {paymentMethod === 'card' && (
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
                  <span>💳 All Indian Visa, Mastercard, and RuPay cards accepted.</span>
                </div>
              )}

              <button
                type="button"
                onClick={handlePay}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-slate-950 font-black hover:brightness-110 shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 text-sm transition-all"
              >
                Pay ₹{totalAmount}.00 & Download {isBatch ? `${targetItems.length} Files` : 'Original'} <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}

          {step === 'authenticating' && (
            <div className="py-12 text-center space-y-4">
              <Loader2 className="w-12 h-12 text-cyan-400 animate-spin mx-auto" />
              <div>
                <h4 className="text-base font-bold text-white">Contacting Payment Gateway...</h4>
                <p className="text-xs text-slate-400 mt-1">Simulating secure UPI 2-factor authentication & settlement.</p>
              </div>
            </div>
          )}

          {step === 'complete' && (
            <div className="py-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-emerald-500/20 border border-emerald-500 text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h4 className="text-lg font-bold text-white">Payment Confirmed!</h4>
              <p className="text-xs text-slate-400">Unlocking cryptographic entitlement and initiating high-res download...</p>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="p-4 bg-slate-950/80 border-t border-slate-800/80 text-center text-[10px] text-slate-500">
          🔒 Payments secured by PixLix Gateway • 100% Money-back guarantee
        </div>
      </div>
    </div>
  );
};
