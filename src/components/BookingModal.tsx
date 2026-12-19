import { FormEvent, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import { Check, X } from 'lucide-react';
import { OpticalService, PaymentMethod, StoreInfo } from '../types';
import { TIME_SLOTS } from '../data/defaults';
import {
  buildUpiPayUrl,
  DATE_REGEX,
  db,
  formatInr,
  generateInvoiceNumber,
  handleFirestoreError,
  OperationType,
  PHONE_REGEX,
  sanitizeText,
  UPI_REGEX,
} from '../lib/firebase';

interface BookingModalProps {
  open: boolean;
  onClose: () => void;
  services: OpticalService[];
  storeInfo: StoreInfo;
  initialServiceId?: string;
  user: User | null;
  onSignIn: () => Promise<void>;
  onBooked?: () => void;
}

function getDefaultDate(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return tomorrow.toISOString().slice(0, 10);
}

export function BookingModal({
  open,
  onClose,
  services,
  storeInfo,
  initialServiceId,
  user,
  onSignIn,
  onBooked,
}: BookingModalProps) {
  const activeServices = services.filter((s) => s.active);
  const [serviceId, setServiceId] = useState(initialServiceId || activeServices[0]?.id || 'eyewear-prescriptions');
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [preferredDate, setPreferredDate] = useState(getDefaultDate());
  const [preferredSlot, setPreferredSlot] = useState(TIME_SLOTS[0]);
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pay_at_store');
  const [utrRef, setUtrRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedRef, setConfirmedRef] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      setConfirmedRef('');
      setPaymentMethod('pay_at_store');
      setUtrRef('');
      if (initialServiceId) {
        setServiceId(initialServiceId);
      } else if (activeServices.length > 0 && !activeServices.some((s) => s.id === serviceId)) {
        setServiceId(activeServices[0].id);
      }
      if (user) {
        setCustomerName((prev) => prev || user.displayName || '');
        setEmail((prev) => prev || user.email || '');
      }
    }
  }, [open, initialServiceId, user, activeServices.length]);

  if (!open) return null;

  const selectedService = activeServices.find((s) => s.id === serviceId) || activeServices[0];
  const feeInr = selectedService?.feeInr ?? 0;
  const hasValidUpi = Boolean(storeInfo.upiId && UPI_REGEX.test(storeInfo.upiId.trim()));
  const upiUrl =
    hasValidUpi && feeInr > 0
      ? buildUpiPayUrl({
          upiId: storeInfo.upiId || '',
          payeeName: storeInfo.name,
          amountInr: feeInr,
          note: `${selectedService?.title || 'Appointment'} booking`,
        })
      : '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!user) {
      setError('Please sign in with Google first to confirm your booking.');
      return;
    }

    const cleanName = sanitizeText(customerName, 100);
    const cleanPhone = sanitizeText(phone, 25);
    const cleanEmail = sanitizeText(email || user.email || '', 120);
    const cleanNotes = sanitizeText(notes, 600);
    const cleanUtr = sanitizeText(utrRef, 60);

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!PHONE_REGEX.test(cleanPhone)) {
      setError('Please enter a valid phone number (digits, +, -, or spaces).');
      return;
    }
    if (!DATE_REGEX.test(preferredDate)) {
      setError('Please pick a valid appointment date.');
      return;
    }
    if (!selectedService) {
      setError('Please choose an optical service.');
      return;
    }
    const useUpi = feeInr > 0 && paymentMethod === 'upi';
    if (useUpi) {
      if (!hasValidUpi) {
        setError('UPI is not configured yet. Please select Pay at Store.');
        return;
      }
      if (cleanUtr.length < 6) {
        setError('Enter your UPI transaction / UTR reference after paying.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      const apptRef = doc(collection(db, 'appointments'));
      batch.set(apptRef, {
        customerUid: user.uid,
        customerName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        serviceId: selectedService.id,
        serviceTitle: sanitizeText(selectedService.title, 100),
        preferredDate,
        preferredSlot,
        notes: cleanNotes,
        feeInr,
        paymentMethod: useUpi ? 'upi' : 'pay_at_store',
        paymentStatus: useUpi ? 'verification_pending' : 'unpaid',
        paymentRef: useUpi ? cleanUtr : '',
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (useUpi) {
        const payRef = doc(collection(db, 'payments'));
        batch.set(payRef, {
          referenceType: 'appointment',
          referenceId: apptRef.id,
          customerUid: user.uid,
          customerName: cleanName,
          phone: cleanPhone,
          amountInr: feeInr,
          method: 'upi',
          utrRef: cleanUtr,
          status: 'pending',
          invoiceNumber: generateInvoiceNumber('AP'),
          notes: `${selectedService.title} (${preferredDate} ${preferredSlot})`.slice(0, 380),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setConfirmedRef(apptRef.id.slice(0, 8).toUpperCase());
      setNotes('');
      setUtrRef('');
      onBooked?.();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'appointments/payments');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="bg-white w-full max-w-lg rounded-xl border border-[#DCE2DF] max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#DCE2DF]">
          <div>
            <h2 id="booking-modal-title" className="text-xl font-semibold text-[#141918]">
              Book an eye appointment
            </h2>
            <p className="text-xs text-[#525D59] mt-0.5">
              Vasanti Apartment, Somwar Peth · {storeInfo.weekdayHours || 'Mon–Sat · 10 AM – 8:30 PM'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#525D59] hover:bg-[#F1F3F2] hover:text-[#141918]"
            aria-label="Close booking dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          {confirmedRef ? (
            <div className="text-center py-6">
              <div className="w-12 h-12 rounded-full bg-[#E6F2F0] text-[#0F4C46] inline-flex items-center justify-center mb-4">
                <Check className="w-6 h-6" />
              </div>
              <h3 className="text-2xl font-semibold text-[#141918] mb-2">Appointment requested</h3>
              <p className="text-sm text-[#525D59] max-w-sm mx-auto mb-5 leading-relaxed">
                Reference <span className="font-mono font-medium text-[#141918] tabular-nums">#{confirmedRef}</span> saved for{' '}
                {selectedService?.title} on <span className="font-mono tabular-nums">{preferredDate}</span> at {preferredSlot}.
                {feeInr > 0 && paymentMethod === 'upi'
                  ? ' We will verify your UPI payment reference shortly.'
                  : ' Track confirmation status anytime in your account.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] transition-colors"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {!user && (
                <div className="bg-[#F1F3F2] border border-[#DCE2DF] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-sm text-[#141918]">
                    Sign in with Google so you can track or reschedule your booking.
                  </div>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-4 py-2 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] whitespace-nowrap shrink-0"
                  >
                    Sign in
                  </button>
                </div>
              )}

              <div>
                <label htmlFor="booking-service" className="block text-sm font-medium text-[#141918] mb-1.5">
                  Service
                </label>
                <select
                  id="booking-service"
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C9D2CE] rounded-lg text-[#141918]"
                >
                  {activeServices.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.title} ({service.durationMins} min · {service.feeInr === 0 ? 'Complimentary' : formatInr(service.feeInr)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="booking-name" className="block text-sm font-medium text-[#141918] mb-1.5">
                    Full name
                  </label>
                  <input
                    id="booking-name"
                    type="text"
                    required
                    maxLength={100}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Aarav Kulkarni"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#C9D2CE] rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="booking-phone" className="block text-sm font-medium text-[#141918] mb-1.5">
                    Mobile number
                  </label>
                  <input
                    id="booking-phone"
                    type="tel"
                    required
                    maxLength={25}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98220 00000"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="booking-date" className="block text-sm font-medium text-[#141918] mb-1.5">
                    Preferred date
                  </label>
                  <input
                    id="booking-date"
                    type="date"
                    required
                    min={new Date().toISOString().slice(0, 10)}
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="booking-slot" className="block text-sm font-medium text-[#141918] mb-1.5">
                    Time slot
                  </label>
                  <select
                    id="booking-slot"
                    value={preferredSlot}
                    onChange={(e) => setPreferredSlot(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C9D2CE] rounded-lg font-mono tabular-nums"
                  >
                    {TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {feeInr > 0 && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-[#141918]">Consultation fee</span>
                    <span className="font-mono font-semibold text-[#141918] tabular-nums">{formatInr(feeInr)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('pay_at_store')}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border ${
                        paymentMethod === 'pay_at_store'
                          ? 'border-[#0F4C46] bg-[#E6F2F0] text-[#0F4C46]'
                          : 'border-[#DCE2DF] text-[#525D59]'
                      }`}
                    >
                      Pay at clinic
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('upi')}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border ${
                        paymentMethod === 'upi'
                          ? 'border-[#0F4C46] bg-[#E6F2F0] text-[#0F4C46]'
                          : 'border-[#DCE2DF] text-[#525D59]'
                      }`}
                    >
                      Pay now via UPI
                    </button>
                  </div>

                  {paymentMethod === 'upi' && (
                    <div className="bg-[#FAFBF9] border border-[#DCE2DF] rounded-xl p-4 space-y-2.5">
                      {hasValidUpi ? (
                        <div className="flex flex-col sm:flex-row items-center gap-4">
                          <div className="bg-white p-2 rounded-lg border border-[#DCE2DF] shrink-0">
                            <QRCodeSVG value={upiUrl} size={108} level="M" />
                          </div>
                          <div className="w-full space-y-2">
                            <p className="text-xs font-mono text-[#141918] break-all">UPI: {storeInfo.upiId}</p>
                            <input
                              type="text"
                              required
                              maxLength={60}
                              value={utrRef}
                              onChange={(e) => setUtrRef(e.target.value)}
                              placeholder="Enter 12-digit UTR after paying"
                              className="w-full px-3 py-2 text-xs border border-[#C9D2CE] rounded-lg font-mono tabular-nums bg-white"
                            />
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-[#525D59]">
                          Store UPI ID is not configured yet. Choose <strong>Pay at clinic</strong>, or add your UPI ID in <strong>Admin → Store Settings</strong>.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="booking-notes" className="block text-sm font-medium text-[#141918] mb-1.5">
                  Notes (optional)
                </label>
                <textarea
                  id="booking-notes"
                  rows={2}
                  maxLength={600}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Existing prescription power, frame repair issue, or contact lens brand"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#C9D2CE] rounded-lg resize-none"
                />
              </div>

              {error && (
                <p className="text-sm text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 text-sm font-medium text-[#525D59] hover:text-[#141918]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !user || (feeInr > 0 && paymentMethod === 'upi' && !hasValidUpi)}
                  className="px-6 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] disabled:opacity-50 transition-colors"
                >
                  {submitting ? 'Submitting...' : 'Confirm booking'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
