import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ArrowLeft, Printer } from 'lucide-react';
import {
  Appointment,
  Inquiry,
  OrderReservation,
  PaymentRecord,
  ReviewItem,
} from '../types';
import { db, formatInr, handleFirestoreError, OperationType } from '../lib/firebase';

interface AccountViewProps {
  user: User | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBack: () => void;
  onBookExam: () => void;
  onViewInvoice: (order: OrderReservation) => void;
}

export function AccountView({
  user,
  onSignIn,
  onSignOut,
  onBack,
  onBookExam,
  onViewInvoice,
}: AccountViewProps) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [orders, setOrders] = useState<OrderReservation[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setAppointments([]);
      setOrders([]);
      setPayments([]);
      setInquiries([]);
      setReviews([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubAppts = onSnapshot(
      query(collection(db, 'appointments'), where('customerUid', '==', user.uid), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Appointment, 'id'>) }));
        list.sort((a, b) => (b.preferredDate || '').localeCompare(a.preferredDate || ''));
        setAppointments(list);
        setLoading(false);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'appointments')
    );

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), where('customerUid', '==', user.uid), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderReservation, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setOrders(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'orders')
    );

    const unsubPayments = onSnapshot(
      query(collection(db, 'payments'), where('customerUid', '==', user.uid), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setPayments(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'payments')
    );

    const unsubInquiries = onSnapshot(
      query(collection(db, 'inquiries'), where('customerUid', '==', user.uid), limit(30)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Inquiry, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setInquiries(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'inquiries')
    );

    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), where('authorUid', '==', user.uid), limit(30)),
      (snap) => {
        setReviews(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReviewItem, 'id'>) })));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'reviews')
    );

    return () => {
      unsubAppts();
      unsubOrders();
      unsubPayments();
      unsubInquiries();
      unsubReviews();
    };
  }, [user?.uid]);

  const cancelAppointment = async (appt: Appointment) => {
    try {
      await updateDoc(doc(db, 'appointments', appt.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `appointments/${appt.id}`);
    }
  };

  const cancelOrder = async (order: OrderReservation) => {
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  return (
    <main className="max-w-[1000px] mx-auto px-5 sm:px-8 py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-[#525D59] hover:text-[#141918] mb-8"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Sunayana Optics
      </button>

      {!user ? (
        <div className="bg-white border border-[#DCE2DF] rounded-xl p-10 text-center max-w-lg mx-auto">
          <h1 className="text-3xl font-semibold text-[#141918] mb-3">Your optical account</h1>
          <p className="text-sm text-[#525D59] mb-6 leading-relaxed">
            Sign in with Google to view appointments, orders, printable GST invoices, payments, and contact inquiries.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-6 py-3 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934]"
          >
            Sign in with Google
          </button>
        </div>
      ) : (
        <div className="space-y-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#DCE2DF]">
            <div>
              <h1 className="text-3xl font-semibold text-[#141918]">{user.displayName || 'Customer Account'}</h1>
              <p className="text-sm text-[#525D59] mt-1">{user.email}</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onBookExam}
                className="px-4 py-2 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934]"
              >
                Book new exam
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="px-4 py-2 text-sm font-medium border border-[#C9D2CE] text-[#141918] rounded-lg hover:bg-[#F1F3F2]"
              >
                Sign out
              </button>
            </div>
          </div>

          <section>
            <h2 className="text-xl font-semibold text-[#141918] mb-4">Orders & Invoices</h2>
            {orders.length === 0 ? (
              <p className="text-sm text-[#525D59] py-6 border-y border-[#E7ECEA]">
                No frame orders or reservations yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E7ECEA] border-y border-[#E7ECEA]">
                {orders.map((order) => (
                  <div key={order.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#141918]">
                        {order.itemsSummary}
                        {order.lensPackage && order.lensPackage !== 'Frames only' ? ` · ${order.lensPackage}` : ''}
                      </p>
                      <p className="text-xs text-[#525D59] mt-0.5 tabular-nums">
                        {order.invoiceNumber ? `${order.invoiceNumber} · ` : ''}
                        {formatInr(order.totalInr)} · Order: <span className="capitalize font-medium text-[#141918]">{order.status}</span>
                        {' · '}Payment: <span className="capitalize font-medium text-[#0F4C46]">{(order.paymentStatus || 'unpaid').replace('_', ' ')}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <button
                        type="button"
                        onClick={() => onViewInvoice(order)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F4C46] hover:underline"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Invoice
                      </button>
                      {(order.status === 'reserved' || order.status === 'ready') && (
                        <button
                          type="button"
                          onClick={() => cancelOrder(order)}
                          className="text-xs font-medium text-[#B42318] hover:underline"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#141918] mb-4">Appointments</h2>
            {loading ? (
              <div className="h-24 bg-[#F1F3F2] rounded-lg animate-pulse" />
            ) : appointments.length === 0 ? (
              <p className="text-sm text-[#525D59] py-6 border-y border-[#E7ECEA]">
                No appointments booked yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E7ECEA] border-y border-[#E7ECEA]">
                {appointments.map((appt) => (
                  <div key={appt.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#141918]">{appt.serviceTitle}</p>
                      <p className="text-xs text-[#525D59] mt-0.5 tabular-nums">
                        {appt.preferredDate} · {appt.preferredSlot} · Status: <span className="capitalize font-medium text-[#141918]">{appt.status}</span>
                        {appt.feeInr ? ` · ${formatInr(appt.feeInr)} (${(appt.paymentStatus || 'unpaid').replace('_', ' ')})` : ''}
                      </p>
                      {appt.notes && <p className="text-xs text-[#6B7672] mt-1">{appt.notes}</p>}
                    </div>
                    {(appt.status === 'pending' || appt.status === 'confirmed') && (
                      <button
                        type="button"
                        onClick={() => cancelAppointment(appt)}
                        className="text-xs font-medium text-[#B42318] hover:underline self-start sm:self-center"
                      >
                        Cancel booking
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#141918] mb-4">Payment History</h2>
            {payments.length === 0 ? (
              <p className="text-sm text-[#525D59] py-6 border-y border-[#E7ECEA]">
                No online UPI payments submitted yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E7ECEA] border-y border-[#E7ECEA]">
                {payments.map((p) => (
                  <div key={p.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-[#141918]">
                        {p.invoiceNumber} · <span className="uppercase">{p.method}</span>
                        {p.utrRef ? ` · UTR ${p.utrRef}` : ''}
                      </p>
                      <p className="text-xs text-[#525D59] mt-0.5">{p.notes}</p>
                    </div>
                    <div className="sm:text-right">
                      <p className="text-sm font-mono font-semibold text-[#141918] tabular-nums">
                        {formatInr(p.amountInr)}
                      </p>
                      <p className="text-xs capitalize text-[#0F4C46]">{p.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#141918] mb-4">Contact Inquiries</h2>
            {inquiries.length === 0 ? (
              <p className="text-sm text-[#525D59] py-6 border-y border-[#E7ECEA]">
                No inquiries sent yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E7ECEA] border-y border-[#E7ECEA]">
                {inquiries.map((inq) => (
                  <div key={inq.id} className="py-4">
                    <div className="flex items-center justify-between text-xs text-[#525D59] mb-1">
                      <span className="capitalize">{inq.topic.replace('-', ' ')}</span>
                      <span className="capitalize font-medium text-[#141918]">{inq.status}</span>
                    </div>
                    <p className="text-sm text-[#141918]">{inq.message}</p>
                    {inq.adminNote && (
                      <p className="text-xs text-[#0F4C46] mt-2">
                        Store response: {inq.adminNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#141918] mb-4">Your reviews</h2>
            {reviews.length === 0 ? (
              <p className="text-sm text-[#525D59] py-6 border-y border-[#E7ECEA]">
                You have not submitted any reviews yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E7ECEA] border-y border-[#E7ECEA]">
                {reviews.map((rev) => (
                  <div key={rev.id} className="py-4">
                    <div className="flex items-center gap-2 text-xs text-[#525D59] mb-1">
                      <span className="font-mono tabular-nums text-[#9A6B22]">{rev.rating.toFixed(1)} / 5.0</span>
                      <span>·</span>
                      <span>{rev.approved ? 'Published' : 'Pending approval'}</span>
                    </div>
                    <p className="text-sm text-[#141918]">{rev.comment}</p>
                    {rev.adminReply && (
                      <p className="text-xs text-[#0F4C46] mt-2">
                        Sunayana Optics reply: {rev.adminReply}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
