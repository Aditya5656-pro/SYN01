import { FormEvent, useState } from 'react';
import { User } from 'firebase/auth';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import { Check, ExternalLink, Minus, Plus, Printer, Trash2, X } from 'lucide-react';
import { BagLine, OrderReservation, PaymentMethod, PaymentState, StoreInfo } from '../types';
import { LENS_PACKAGES } from '../data/defaults';
import {
  buildUpiPayUrl,
  computeGst,
  db,
  formatInr,
  generateInvoiceNumber,
  handleFirestoreError,
  OperationType,
  PHONE_REGEX,
  sanitizeText,
  UPI_REGEX,
} from '../lib/firebase';
import { SafeImage } from './SafeImage';

interface BagDrawerProps {
  open: boolean;
  onClose: () => void;
  bag: BagLine[];
  storeInfo: StoreInfo;
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  user: User | null;
  onSignIn: () => Promise<void>;
  onViewInvoice: (order: OrderReservation) => void;
}

export function BagDrawer({
  open,
  onClose,
  bag,
  storeInfo,
  onUpdateQty,
  onRemove,
  onClear,
  user,
  onSignIn,
  onViewInvoice,
}: BagDrawerProps) {
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [lensId, setLensId] = useState(LENS_PACKAGES[0].id);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pay_at_store');
  const [utrRef, setUtrRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdOrder, setCreatedOrder] = useState<OrderReservation | null>(null);

  if (!open) return null;

  const selectedLens = LENS_PACKAGES.find((l) => l.id === lensId) || LENS_PACKAGES[0];
  const framesSubtotal = bag.reduce((sum, line) => sum + line.item.priceInr * line.qty, 0);
  const lensSubtotal = bag.length > 0 ? selectedLens.priceInr * bag.reduce((sum, l) => sum + l.qty, 0) : 0;
  const taxableSubtotal = framesSubtotal + lensSubtotal;
  const { gst, total } = computeGst(taxableSubtotal);
  const totalCount = bag.reduce((sum, line) => sum + line.qty, 0);

  const hasValidUpi = Boolean(storeInfo.upiId && UPI_REGEX.test(storeInfo.upiId.trim()));
  const upiUrl = hasValidUpi
    ? buildUpiPayUrl({
        upiId: storeInfo.upiId || '',
        payeeName: storeInfo.name,
        amountInr: total,
        note: `Sunayana Optics Order (${totalCount} item)`,
      })
    : '';

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!user) {
      setError('Sign in with Google to complete checkout.');
      return;
    }
    if (bag.length === 0) return;

    const cleanName = sanitizeText(customerName || user.displayName || '', 100);
    const cleanPhone = sanitizeText(phone, 25);
    const cleanNotes = sanitizeText(notes, 400);
    const cleanUtr = sanitizeText(utrRef, 60);

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!PHONE_REGEX.test(cleanPhone)) {
      setError('Please enter a valid contact number.');
      return;
    }
    if (paymentMethod === 'upi') {
      if (!hasValidUpi) {
        setError('UPI payments are not configured yet. Please choose Pay at Store.');
        return;
      }
      if (cleanUtr.length < 6) {
        setError('Enter your UPI transaction / UTR reference after scanning and paying.');
        return;
      }
    }

    const invoiceNumber = generateInvoiceNumber('SO');
    const itemsSummary = sanitizeText(
      bag.map((line) => `${line.item.name} × ${line.qty}`).join(', '),
      600
    );
    const paymentStatus: PaymentState =
      paymentMethod === 'upi' ? 'verification_pending' : 'unpaid';

    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      const orderRef = doc(collection(db, 'orders'));
      const orderPayload = {
        customerUid: user.uid,
        customerName: cleanName,
        phone: cleanPhone,
        itemsSummary,
        subtotalInr: Math.min(taxableSubtotal, 5000000),
        gstInr: Math.min(gst, 1000000),
        totalInr: Math.min(total, 5000000),
        itemCount: Math.min(Math.max(1, totalCount), 50),
        lensPackage: sanitizeText(selectedLens.label, 80),
        paymentMethod,
        paymentStatus,
        paymentRef: paymentMethod === 'upi' ? cleanUtr : '',
        invoiceNumber,
        status: 'reserved' as const,
        notes: cleanNotes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(orderRef, orderPayload);

      if (paymentMethod === 'upi') {
        const payRef = doc(collection(db, 'payments'));
        batch.set(payRef, {
          referenceType: 'order',
          referenceId: orderRef.id,
          customerUid: user.uid,
          customerName: cleanName,
          phone: cleanPhone,
          amountInr: Math.min(total, 5000000),
          method: 'upi',
          utrRef: cleanUtr,
          status: 'pending',
          invoiceNumber,
          notes: itemsSummary.slice(0, 380),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();

      setCreatedOrder({
        id: orderRef.id,
        ...orderPayload,
        createdAt: undefined,
        updatedAt: undefined,
      });
      onClear();
      setNotes('');
      setUtrRef('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'orders/payments');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label="Checkout bag"
    >
      <div className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#DCE2DF]">
        <div className="px-6 py-4 border-b border-[#DCE2DF] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#141918]">Checkout & Reservation</h2>
            <p className="text-xs text-[#525D59] tabular-nums">
              {totalCount} {totalCount === 1 ? 'item' : 'items'} · GST-itemized invoice
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreatedOrder(null);
              onClose();
            }}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#525D59] hover:bg-[#F1F3F2]"
            aria-label="Close bag"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {createdOrder ? (
            <div className="text-center py-8 space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#E6F2F0] text-[#0F4C46] inline-flex items-center justify-center">
                <Check className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-semibold text-[#141918]">
                {createdOrder.paymentMethod === 'upi'
                  ? 'Order placed · Payment submitted'
                  : 'Order reserved for pickup'}
              </h3>
              <p className="text-sm text-[#525D59] leading-relaxed">
                Invoice{' '}
                <span className="font-mono font-semibold text-[#141918] tabular-nums">
                  {createdOrder.invoiceNumber}
                </span>{' '}
                for <span className="font-mono font-semibold text-[#141918] tabular-nums">{formatInr(createdOrder.totalInr)}</span>.
                {createdOrder.paymentMethod === 'upi'
                  ? ' Our team will verify your UPI reference and confirm shortly.'
                  : ' Pay by Cash, Card, or UPI at our Somwar Peth counter.'}
              </p>
              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => onViewInvoice(createdOrder)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934]"
                >
                  <Printer className="w-4 h-4" />
                  View / Print Tax Invoice
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreatedOrder(null);
                    onClose();
                  }}
                  className="px-5 py-2.5 text-sm font-medium border border-[#C9D2CE] text-[#141918] rounded-lg hover:bg-[#F1F3F2]"
                >
                  Continue browsing
                </button>
              </div>
            </div>
          ) : bag.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm text-[#525D59]">Your bag is empty.</p>
              <p className="text-xs text-[#6B7672] mt-1">
                Add frames to configure lenses, pay online via UPI, or reserve for in-store trial.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Items */}
              <div className="space-y-3.5">
                {bag.map(({ item, qty }) => (
                  <div key={item.id} className="flex gap-3 pb-3.5 border-b border-[#E7ECEA]">
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-16 h-14 rounded-lg object-cover shrink-0 bg-[#F1F3F2]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-[#141918] truncate">{item.name}</p>
                        <button
                          type="button"
                          onClick={() => onRemove(item.id)}
                          className="text-[#6B7672] hover:text-[#B42318] p-0.5"
                          aria-label={`Remove ${item.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <div className="inline-flex items-center border border-[#DCE2DF] rounded-md">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, -1)}
                            className="w-7 h-7 inline-flex items-center justify-center hover:bg-[#F1F3F2]"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-xs font-mono tabular-nums">{qty}</span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, 1)}
                            className="w-7 h-7 inline-flex items-center justify-center hover:bg-[#F1F3F2]"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="text-sm font-mono font-medium text-[#141918] tabular-nums">
                          {formatInr(item.priceInr * qty)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <form id="checkout-form" onSubmit={handleCheckout} className="space-y-4">
                {!user && (
                  <div className="bg-[#F1F3F2] rounded-lg p-3.5 flex items-center justify-between gap-3">
                    <span className="text-xs text-[#141918]">Sign in with Google to place order & get receipt.</span>
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="px-3.5 py-1.5 text-xs font-medium bg-[#0F4C46] text-white rounded-md whitespace-nowrap"
                    >
                      Sign in
                    </button>
                  </div>
                )}

                <div>
                  <label htmlFor="lens-pkg" className="block text-xs font-medium text-[#141918] mb-1">
                    Lens package (per pair)
                  </label>
                  <select
                    id="lens-pkg"
                    value={lensId}
                    onChange={(e) => setLensId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C9D2CE] rounded-lg"
                  >
                    {LENS_PACKAGES.map((pkg) => (
                      <option key={pkg.id} value={pkg.id}>
                        {pkg.label} {pkg.priceInr > 0 ? `(+${formatInr(pkg.priceInr)})` : '(Included)'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="order-name" className="block text-xs font-medium text-[#141918] mb-1">
                      Full name
                    </label>
                    <input
                      id="order-name"
                      type="text"
                      required
                      maxLength={100}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={user?.displayName || 'Your name'}
                      className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="order-phone" className="block text-xs font-medium text-[#141918] mb-1">
                      Mobile
                    </label>
                    <input
                      id="order-phone"
                      type="tel"
                      required
                      maxLength={25}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98220 00000"
                      className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="order-notes" className="block text-xs font-medium text-[#141918] mb-1">
                    Prescription / fitting notes (optional)
                  </label>
                  <input
                    id="order-notes"
                    type="text"
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Right -1.50, Left -1.75 or bring Rx to store"
                    className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg"
                  />
                </div>

                {/* Payment Method */}
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs font-medium text-[#141918]">Payment method</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('pay_at_store')}
                      className={`px-3 py-2.5 text-xs font-medium rounded-lg border text-left transition-colors ${
                        paymentMethod === 'pay_at_store'
                          ? 'border-[#0F4C46] bg-[#E6F2F0] text-[#0F4C46]'
                          : 'border-[#DCE2DF] bg-white text-[#525D59]'
                      }`}
                    >
                      Pay at Store
                      <span className="block text-[11px] font-normal opacity-80 mt-0.5">Cash, Card or UPI</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('upi')}
                      className={`px-3 py-2.5 text-xs font-medium rounded-lg border text-left transition-colors ${
                        paymentMethod === 'upi'
                          ? 'border-[#0F4C46] bg-[#E6F2F0] text-[#0F4C46]'
                          : 'border-[#DCE2DF] bg-white text-[#525D59]'
                      }`}
                    >
                      UPI Pay Now
                      <span className="block text-[11px] font-normal opacity-80 mt-0.5">GPay, PhonePe, Paytm</span>
                    </button>
                  </div>

                  {paymentMethod === 'upi' && (
                    <div className="bg-[#FAFBF9] border border-[#DCE2DF] rounded-xl p-4 space-y-3">
                      {hasValidUpi ? (
                        <>
                          <div className="flex flex-col items-center text-center gap-2">
                            <div className="bg-white p-2.5 rounded-lg border border-[#DCE2DF]">
                              <QRCodeSVG value={upiUrl} size={148} level="M" />
                            </div>
                            <p className="text-xs font-mono text-[#141918] tabular-nums">
                              UPI ID: {storeInfo.upiId}
                            </p>
                            <a
                              href={upiUrl}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F4C46] hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Open UPI app to pay {formatInr(total)}
                            </a>
                          </div>
                          <div>
                            <label htmlFor="upi-utr" className="block text-xs font-medium text-[#141918] mb-1">
                              UPI Transaction / UTR reference
                            </label>
                            <input
                              id="upi-utr"
                              type="text"
                              required
                              maxLength={60}
                              value={utrRef}
                              onChange={(e) => setUtrRef(e.target.value)}
                              placeholder="Enter 12-digit UTR number"
                              className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums bg-white"
                            />
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-[#525D59] leading-relaxed">
                          Store UPI ID is not configured yet. Please select <strong>Pay at Store</strong> for now, or set your real UPI ID in <strong>Admin → Store Settings</strong> to enable live QR payments.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {error && (
                  <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}
              </form>
            </div>
          )}
        </div>

        {bag.length > 0 && !createdOrder && (
          <div className="px-6 py-4 border-t border-[#DCE2DF] bg-[#FAFBF9] space-y-2">
            <div className="space-y-1 text-xs text-[#525D59]">
              <div className="flex justify-between">
                <span>Frames ({totalCount})</span>
                <span className="font-mono tabular-nums">{formatInr(framesSubtotal)}</span>
              </div>
              {lensSubtotal > 0 && (
                <div className="flex justify-between">
                  <span>{selectedLens.label}</span>
                  <span className="font-mono tabular-nums">{formatInr(lensSubtotal)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>GST (12% eyewear)</span>
                <span className="font-mono tabular-nums">{formatInr(gst)}</span>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[#E1E7E4]">
              <span className="text-sm font-medium text-[#141918]">Total payable</span>
              <span className="text-base font-mono font-semibold text-[#141918] tabular-nums">
                {formatInr(total)}
              </span>
            </div>
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting || !user || (paymentMethod === 'upi' && !hasValidUpi)}
              className="w-full py-3 mt-1 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] disabled:opacity-50 transition-colors"
            >
              {submitting
                ? 'Processing...'
                : paymentMethod === 'upi'
                ? `Submit order & UTR (${formatInr(total)})`
                : `Confirm reservation (${formatInr(total)})`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
