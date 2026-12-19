import { Printer, X } from 'lucide-react';
import { OrderReservation, StoreInfo } from '../types';
import { formatInr } from '../lib/firebase';

interface InvoiceModalProps {
  order: OrderReservation | null;
  storeInfo: StoreInfo;
  onClose: () => void;
}

export function InvoiceModal({ order, storeInfo, onClose }: InvoiceModalProps) {
  if (!order) return null;

  const subtotal = order.subtotalInr ?? order.totalInr;
  const gst = order.gstInr ?? 0;
  const invoiceNo = order.invoiceNumber || `SO-${order.id.slice(0, 8).toUpperCase()}`;
  const issuedDate = order.createdAt
    ? new Date(order.createdAt.seconds * 1000).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

  const payLabel =
    order.paymentStatus === 'paid'
      ? 'Paid'
      : order.paymentStatus === 'verification_pending'
      ? 'Pending verification'
      : order.paymentStatus === 'refunded'
      ? 'Refunded'
      : 'Unpaid (Pay at store)';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="Tax invoice"
      onClick={onClose}
    >
      <div
        className="print-only-invoice bg-white w-full max-w-2xl rounded-2xl border border-[#DCE2DF] p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print flex items-center justify-between pb-4 mb-5 border-b border-[#DCE2DF]">
          <h2 className="text-base font-semibold text-[#141918]">Tax Invoice / Order Receipt</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934]"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-lg text-[#525D59] inline-flex items-center justify-center hover:bg-[#F1F3F2]"
              aria-label="Close invoice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-6 text-sm">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#E7ECEA]">
            <div>
              <p className="font-display text-2xl font-semibold text-[#141918]">{storeInfo.name}</p>
              <p className="text-xs text-[#525D59] max-w-xs mt-1 leading-relaxed">
                {storeInfo.address}
              </p>
              {storeInfo.phone && (
                <p className="text-xs font-mono text-[#525D59] mt-1 tabular-nums">
                  Phone: {storeInfo.phone}
                </p>
              )}
              {storeInfo.gstin && (
                <p className="text-xs font-mono text-[#141918] mt-1">
                  GSTIN: {storeInfo.gstin}
                </p>
              )}
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-[#6B7672]">Invoice number</p>
              <p className="font-mono font-semibold text-[#141918] text-base tabular-nums">
                {invoiceNo}
              </p>
              <p className="text-xs text-[#525D59] mt-1 tabular-nums">Issued: {issuedDate}</p>
              <p className="text-xs font-medium text-[#0F4C46] mt-1">Status: {payLabel}</p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-[#6B7672] mb-1">Billed to</p>
              <p className="text-sm font-semibold text-[#141918]">{order.customerName}</p>
              <p className="font-mono text-[#525D59] tabular-nums">{order.phone}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-[#6B7672] mb-1">Payment details</p>
              <p className="text-sm font-medium text-[#141918]">
                {order.paymentMethod === 'upi' ? 'UPI Payment' : 'Pay at Store'}
              </p>
              {order.paymentRef && (
                <p className="font-mono text-[#525D59] tabular-nums">Ref / UTR: {order.paymentRef}</p>
              )}
            </div>
          </div>

          <div className="border-y border-[#DCE2DF] py-4 space-y-2.5">
            <div className="flex justify-between gap-4">
              <span className="text-[#141918] font-medium">{order.itemsSummary}</span>
              <span className="font-mono text-[#141918] tabular-nums shrink-0">
                {formatInr(subtotal)}
              </span>
            </div>
            {order.lensPackage && (
              <p className="text-xs text-[#525D59]">Lens option: {order.lensPackage}</p>
            )}
            {order.notes && <p className="text-xs text-[#6B7672]">Note: {order.notes}</p>}
          </div>

          <div className="space-y-2 text-sm max-w-xs ml-auto">
            <div className="flex justify-between text-[#525D59]">
              <span>Taxable subtotal</span>
              <span className="font-mono tabular-nums">{formatInr(subtotal)}</span>
            </div>
            {gst > 0 && (
              <div className="flex justify-between text-[#525D59]">
                <span>GST (12% eyewear)</span>
                <span className="font-mono tabular-nums">{formatInr(gst)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-semibold text-[#141918] pt-2 border-t border-[#DCE2DF]">
              <span>Total amount</span>
              <span className="font-mono tabular-nums">{formatInr(order.totalInr)}</span>
            </div>
          </div>

          <p className="text-[11px] text-[#6B7672] pt-4 border-t border-[#E7ECEA]">
            Thank you for choosing Sunayana Optics, Somwar Peth, Pune. Present this invoice number during frame pickup, warranty claims, or follow-up adjustments.
          </p>
        </div>
      </div>
    </div>
  );
}
