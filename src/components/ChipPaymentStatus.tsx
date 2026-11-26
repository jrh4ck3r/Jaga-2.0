import { useEffect, useState } from 'react';
import { db } from '../lib/db';

type Payment = { id: string; status: string; purpose?: string; orderId?: string | null; amountCents?: number; fulfilled: boolean; test: boolean; verificationPending: boolean; checkoutUrl: string | null };
export function isChipCheckoutUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      ['gate.chip-in.asia', 'payments.chip-in.asia'].includes(url.hostname);
  } catch { return false; }
}
export async function startChipCheckout(input: {
  purpose: 'activation' | 'renewal' | 'subscription';
  plan?: '6_month' | '1_year';
  profileId?: string;
  pin?: string;
  shippingAddress?: string;
}) {
  const response = await fetch('/api/payments/chip/checkout', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...await db.getAuthHeaders() },
    body: JSON.stringify(input)
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    const error = new Error(data.error || 'Payment unavailable. Please try again.') as Error & { code?: string };
    error.code = data.code;
    throw error;
  }
  if (isChipCheckoutUrl(data.checkoutUrl)) window.location.assign(data.checkoutUrl);
  else if (data.payment?.id) window.location.assign(`/?payment=${encodeURIComponent(data.payment.id)}`);
  else throw new Error('Checkout is not available. Please try again.');
}

export async function startChipStickerCheckout(input: { quantity: number; shippingAddress: string }) {
  const response = await fetch('/api/shop/checkout', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...await db.getAuthHeaders() },
    body: JSON.stringify({ quantity: input.quantity, shippingAddress: input.shippingAddress, channel: 'website' })
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    const error = new Error(data.error || 'Payment unavailable. Please try again.') as Error & { code?: string; error_bm?: string };
    error.code = data.code;
    error.error_bm = data.error_bm;
    throw error;
  }
  if (isChipCheckoutUrl(data.checkoutUrl)) window.location.assign(data.checkoutUrl);
  else if (data.paymentId) window.location.assign(`/?payment=${encodeURIComponent(data.paymentId)}&order=${encodeURIComponent(data.orderId || '')}`);
  else throw new Error('Checkout is not available. Please try again.');
}

export default function ChipPaymentStatus({ paymentId, userId, lang, onComplete }: {
  paymentId: string; userId?: string; lang: 'bm' | 'en'; onComplete: () => void;
}) {
  const [payment, setPayment] = useState<Payment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const bm = lang === 'bm';
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    setPayment(null); setError(''); setBusy(true);
    void (async () => {
      try {
        const result = await fetch(`/api/payments/chip/${encodeURIComponent(paymentId)}`, {
          headers: await db.getAuthHeaders(), signal: controller.signal
        });
        const data = await result.json();
        if (!result.ok) throw new Error(data.error || 'Payment unavailable.');
        setPayment(data.payment);
      } catch (e) { if (!controller.signal.aborted) setError((e as Error).message); }
      finally { if (!controller.signal.aborted) setBusy(false); }
    })();
    return () => controller.abort();
  }, [paymentId, userId]);
  async function refresh() {
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/payments/chip/${encodeURIComponent(paymentId)}/refresh`, {
        method: 'POST', headers: await db.getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Payment verification unavailable.');
      setPayment(data.payment);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  const message = !userId ? (bm ? 'Log masuk untuk melihat status pembayaran.' : 'Log in to view your payment status.')
    : busy ? (bm ? 'Mengesahkan pembayaran…' : 'Verifying payment…')
    : payment?.fulfilled ? (
        payment?.purpose === 'sticker'
          ? (bm ? 'Pembayaran disahkan. Pesanan pelekat anda telah disahkan untuk penghantaran.' : 'Payment verified. Your sticker order has been confirmed for delivery.')
      : (payment?.purpose === 'subscription'
          ? (bm ? 'Pembayaran disahkan. Pelan anda aktif dan 1 pelekat fizikal percuma anda telah dijadualkan untuk cetakan & penghantaran.' : 'Payment verified. Your plan is active and your 1 free pre-activated sticker is queued for printing & delivery.')
          : (bm ? 'Pembayaran disahkan. Langganan anda telah dikemas kini.' : 'Payment verified. Your subscription has been updated.'))
      )
    : payment?.test && payment.status === 'paid' ? (
        payment?.purpose === 'sticker'
          ? (bm ? 'Pembayaran ujian disahkan. Ini adalah pesanan mod ujian; tiada pelekat fizikal akan dihantar.' : 'Test payment verified. This is a test mode order; no physical stickers will be dispatched.')
          : (bm ? 'Pembayaran ujian disahkan. Akses berbayar tidak diaktifkan.' : 'Test payment verified. Paid access has not been activated.')
      )
    : payment?.status === 'paid' ? (
        payment?.purpose === 'sticker'
          ? (bm ? 'Pembayaran diterima; pesanan sedang diproses. Jangan bayar lagi.' : 'Payment received; order is being processed. Do not pay again.')
          : (bm ? 'Pembayaran diterima; pengaktifan sedang diproses. Jangan bayar lagi.' : 'Payment received; activation is being processed. Do not pay again.')
      )
    : payment?.status === 'failed' ? (bm ? 'Cubaan pembayaran gagal. Anda boleh mencuba semula pembayaran yang sama.' : 'Payment attempt failed. You can retry the same checkout.')
    : payment?.status === 'cancelled' ? (bm ? 'Pembayaran dibatalkan. Hubungi sokongan sebelum membuat pembayaran baharu.' : 'Payment cancelled. Contact support before starting a new payment.')
    : payment?.status === 'refunded' ? (bm ? 'Bayaran dipulangkan. Hubungi sokongan untuk bantuan.' : 'Payment refunded. Contact support for assistance.')
    : (bm ? 'Pembayaran belum disahkan. Kembali dari CHIP tidak mengesahkan pembayaran.' : 'Payment pending. Returning from CHIP does not confirm payment.');
  return <section aria-label="Payment status" className="liquid-glass-strong rounded-3xl border border-white/20 p-6 mb-6 text-white space-y-4">
    <h2 className="text-xl font-bold">{bm ? 'Status pembayaran' : 'Payment status'}</h2>
    <p role="status">{message}</p>
    {payment?.orderId && (
      <p className="text-xs font-mono text-white/70">
        {bm ? 'ID Pesanan: ' : 'Order ID: '}<span className="text-amber-300 font-bold">{payment.orderId}</span>
      </p>
    )}
    {error && <p role="alert" className="text-amber-300">{error}</p>}
    {userId && <div className="flex flex-wrap gap-3">
      <button disabled={busy} onClick={refresh} className="rounded-xl px-4 py-3 bg-white/10 disabled:opacity-50">{bm ? 'Semak semula' : 'Refresh status'}</button>
      {payment?.checkoutUrl && isChipCheckoutUrl(payment.checkoutUrl) && <a href={payment.checkoutUrl} className="rounded-xl px-4 py-3 bg-emerald-500 text-slate-950 font-bold">{bm ? 'Teruskan pembayaran' : 'Continue checkout'}</a>}
      {(payment?.fulfilled || (payment?.test && payment?.status === 'paid')) && <button onClick={onComplete} className="rounded-xl px-4 py-3 bg-emerald-500 text-slate-950 font-bold">{bm ? 'Ke papan pemuka' : 'Go to dashboard'}</button>}
    </div>}
  </section>;
}
