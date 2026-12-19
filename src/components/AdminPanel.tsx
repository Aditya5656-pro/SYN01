import { FormEvent, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Calendar,
  Check,
  ClipboardList,
  CreditCard,
  Database,
  FileText,
  Glasses,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  Plus,
  Printer,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  AdminRole,
  AdminUser,
  Appointment,
  AppointmentStatus,
  CatalogCategory,
  CatalogItem,
  Inquiry,
  InquiryStatus,
  LedgerPaymentMethod,
  LedgerStatus,
  OpticalService,
  OrderReservation,
  OrderStatus,
  PaymentRecord,
  PrescriptionRecord,
  ReviewItem,
  ServiceCategory,
  StoreInfo,
} from '../types';
import {
  BLACK_SUN_IMAGE,
  CONTACT_LENS_IMAGE,
  DEFAULT_CATALOG,
  DEFAULT_SERVICES,
  DEFAULT_STORE_INFO,
  EYE_EXAM_IMAGE,
  HERO_IMAGE,
  SHOP_FITTING_TALL,
  SHOP_INTERIOR_WIDE,
  SHOP_SUNWEAR_TALL,
  SHOP_SUNWEAR_WIDE,
  TITANIUM_FRAME_IMAGE,
  TORTOISE_FRAME_IMAGE,
} from '../data/defaults';
import {
  DATE_REGEX,
  db,
  formatInr,
  generateInvoiceNumber,
  handleFirestoreError,
  OperationType,
  PHONE_REGEX,
  PRIMARY_ADMIN_EMAIL,
  sanitizeText,
  UPI_REGEX,
} from '../lib/firebase';
import { SafeImage } from './SafeImage';

type AdminTab =
  | 'overview'
  | 'appointments'
  | 'orders'
  | 'payments'
  | 'inquiries'
  | 'catalog'
  | 'services'
  | 'reviews'
  | 'prescriptions'
  | 'settings'
  | 'access';

const IMAGE_PRESETS = [
  { label: 'Titanium Round', url: TITANIUM_FRAME_IMAGE },
  { label: 'Tortoise Acetate', url: TORTOISE_FRAME_IMAGE },
  { label: 'Black Navigator Sun', url: BLACK_SUN_IMAGE },
  { label: 'Contact Lens Bench', url: CONTACT_LENS_IMAGE },
  { label: 'Refraction Suite', url: EYE_EXAM_IMAGE },
  { label: 'Showroom Interior', url: HERO_IMAGE },
  { label: 'Shop Photo — Sunwear Wall', url: SHOP_SUNWEAR_TALL },
  { label: 'Shop Photo — Main Display', url: SHOP_INTERIOR_WIDE },
  { label: 'Shop Photo — Sunglasses Shelf', url: SHOP_SUNWEAR_WIDE },
  { label: 'Shop Photo — Fitting Area', url: SHOP_FITTING_TALL },
];

interface AdminPanelProps {
  user: User | null;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBack: () => void;
  storeInfo: StoreInfo;
  catalog: CatalogItem[];
  services: OpticalService[];
  catalogIsSeeded: boolean;
  onViewInvoice: (order: OrderReservation) => void;
}

export function AdminPanel({
  user,
  isAdmin,
  isPrimaryAdmin,
  authReady,
  onSignIn,
  onSignOut,
  onBack,
  storeInfo,
  catalog,
  services,
  catalogIsSeeded,
  onViewInvoice,
}: AdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [notice, setNotice] = useState('');
  const [seeding, setSeeding] = useState(false);

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [orders, setOrders] = useState<OrderReservation[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);

  // Manual walk-in payment form
  const [payForm, setPayForm] = useState({
    customerName: '',
    phone: '',
    amountInr: '',
    method: 'cash' as LedgerPaymentMethod,
    utrRef: '',
    notes: '',
  });
  const [inquiryNotes, setInquiryNotes] = useState<Record<string, string>>({});

  // Store settings draft
  const [infoDraft, setInfoDraft] = useState<StoreInfo>(storeInfo);
  useEffect(() => {
    setInfoDraft(storeInfo);
  }, [storeInfo]);

  // Catalog form
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState({
    name: '',
    brand: 'Sunayana Signature',
    category: 'eyeglasses' as CatalogCategory,
    frameMaterial: '',
    priceInr: '3500',
    stock: '5',
    imageUrl: TITANIUM_FRAME_IMAGE,
    description: '',
    featured: true,
  });

  // Service form
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [serviceForm, setServiceForm] = useState({
    title: '',
    category: 'prescriptions' as ServiceCategory,
    durationMins: '25',
    feeInr: '300',
    summary: '',
    displayOrder: '1',
    active: true,
  });

  // Prescription form
  const [editingRxId, setEditingRxId] = useState<string | null>(null);
  const [rxForm, setRxForm] = useState({
    patientName: '',
    phone: '',
    odSphere: '',
    odCylinder: '',
    odAxis: '',
    osSphere: '',
    osCylinder: '',
    osAxis: '',
    pdMm: '',
    lensType: 'Single Vision Anti-Glare',
    notes: '',
    examDate: new Date().toISOString().slice(0, 10),
  });

  // Review reply drafts
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Admin staff form
  const [staffForm, setStaffForm] = useState({
    uid: '',
    email: '',
    name: '',
    role: 'staff' as AdminRole,
  });

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3500);
  };

  useEffect(() => {
    if (!authReady || !isAdmin) return;

    const unsubAppts = onSnapshot(
      query(collection(db, 'appointments'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Appointment, 'id'>) }));
        list.sort((a, b) => (b.preferredDate || '').localeCompare(a.preferredDate || ''));
        setAppointments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'appointments')
    );

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderReservation, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReviewItem, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setReviews(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
    );

    const unsubRx = onSnapshot(
      query(collection(db, 'prescriptions'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PrescriptionRecord, 'id'>) }));
        list.sort((a, b) => (b.examDate || '').localeCompare(a.examDate || ''));
        setPrescriptions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'prescriptions')
    );

    const unsubPayments = onSnapshot(
      query(collection(db, 'payments'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setPayments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
    );

    const unsubInquiries = onSnapshot(
      query(collection(db, 'inquiries'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Inquiry, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setInquiries(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'inquiries')
    );

    return () => {
      unsubAppts();
      unsubOrders();
      unsubReviews();
      unsubRx();
      unsubPayments();
      unsubInquiries();
    };
  }, [authReady, isAdmin]);

  useEffect(() => {
    if (!authReady || !isPrimaryAdmin) return;
    const unsubAdmins = onSnapshot(
      query(collection(db, 'admins'), limit(50)),
      (snap) => {
        setAdmins(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminUser, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
    );
    return () => unsubAdmins();
  }, [authReady, isPrimaryAdmin]);

  // Seed initial 10 docs (1 storeInfo + 5 services + 4 catalog frames) on explicit admin action
  const handleSeedDatabase = async () => {
    if (!isAdmin || seeding) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'storeInfo', 'main'), {
        ...DEFAULT_STORE_INFO,
        updatedAt: serverTimestamp(),
      });
      DEFAULT_SERVICES.forEach((svc) => {
        const { id, ...rest } = svc;
        batch.set(doc(db, 'services', id), {
          ...rest,
          updatedAt: serverTimestamp(),
        });
      });
      DEFAULT_CATALOG.forEach((item) => {
        const { id, ...rest } = item;
        batch.set(doc(db, 'catalog', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      showNotice('Database initialized with store info, 5 services, and 4 eyewear frames.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'storeInfo/services/catalog');
    } finally {
      setSeeding(false);
    }
  };

  // Filtered appointments
  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      const matchesStatus = statusFilter === 'all' || a.status === statusFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        a.customerName.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q) ||
        a.serviceTitle.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [appointments, statusFilter, searchQuery]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        o.customerName.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q) ||
        o.itemsSummary.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [orders, statusFilter, searchQuery]);

  const filteredRx = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return prescriptions.filter(
      (r) =>
        !q ||
        r.patientName.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.lensType.toLowerCase().includes(q)
    );
  }, [prescriptions, searchQuery]);

  // Handlers
  const updateAppointmentStatus = async (id: string, status: AppointmentStatus) => {
    try {
      await updateDoc(doc(db, 'appointments', id), { status, updatedAt: serverTimestamp() });
      showNotice(`Appointment marked as ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `appointments/${id}`);
    }
  };

  const deleteAppointment = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'appointments', id));
      showNotice('Appointment removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `appointments/${id}`);
    }
  };

  const updateOrderStatus = async (id: string, status: OrderStatus) => {
    try {
      await updateDoc(doc(db, 'orders', id), { status, updatedAt: serverTimestamp() });
      showNotice(`Reservation updated to ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${id}`);
    }
  };

  const deleteOrder = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'orders', id));
      showNotice('Reservation deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `orders/${id}`);
    }
  };

  const saveCatalogItem = async (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      name: sanitizeText(itemForm.name, 100),
      brand: sanitizeText(itemForm.brand || 'Sunayana Signature', 60),
      category: itemForm.category,
      frameMaterial: sanitizeText(itemForm.frameMaterial, 60),
      priceInr: Math.max(0, Math.min(500000, Number(itemForm.priceInr) || 0)),
      stock: Math.max(0, Math.min(10000, Math.floor(Number(itemForm.stock) || 0))),
      imageUrl: sanitizeText(itemForm.imageUrl, 500),
      description: sanitizeText(itemForm.description, 500),
      featured: itemForm.featured,
    };
    if (payload.name.length < 2) return;

    try {
      if (editingItemId) {
        await updateDoc(doc(db, 'catalog', editingItemId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        showNotice('Frame updated.');
      } else {
        await addDoc(collection(db, 'catalog'), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showNotice('Frame added to catalog.');
      }
      setEditingItemId(null);
      setItemForm({
        name: '',
        brand: 'Sunayana Signature',
        category: 'eyeglasses',
        frameMaterial: '',
        priceInr: '3500',
        stock: '5',
        imageUrl: TITANIUM_FRAME_IMAGE,
        description: '',
        featured: true,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'catalog');
    }
  };

  const deleteCatalogItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'catalog', id));
      showNotice('Frame deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `catalog/${id}`);
    }
  };

  const saveService = async (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      title: sanitizeText(serviceForm.title, 100),
      category: serviceForm.category,
      durationMins: Math.max(5, Math.min(240, Math.floor(Number(serviceForm.durationMins) || 25))),
      feeInr: Math.max(0, Math.min(100000, Number(serviceForm.feeInr) || 0)),
      summary: sanitizeText(serviceForm.summary, 500),
      displayOrder: Math.max(0, Math.min(100, Math.floor(Number(serviceForm.displayOrder) || 1))),
      active: serviceForm.active,
      updatedAt: serverTimestamp(),
    };
    if (payload.title.length < 2) return;

    try {
      if (editingServiceId) {
        await updateDoc(doc(db, 'services', editingServiceId), payload);
        showNotice('Service updated.');
      } else {
        await addDoc(collection(db, 'services'), payload);
        showNotice('Service created.');
      }
      setEditingServiceId(null);
      setServiceForm({
        title: '',
        category: 'prescriptions',
        durationMins: '25',
        feeInr: '300',
        summary: '',
        displayOrder: String(services.length + 1),
        active: true,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'services');
    }
  };

  const deleteService = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'services', id));
      showNotice('Service deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `services/${id}`);
    }
  };

  const toggleReviewApproval = async (rev: ReviewItem) => {
    try {
      await updateDoc(doc(db, 'reviews', rev.id), {
        approved: !rev.approved,
        updatedAt: serverTimestamp(),
      });
      showNotice(rev.approved ? 'Review hidden from public.' : 'Review approved and published.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reviews/${rev.id}`);
    }
  };

  const saveReviewReply = async (rev: ReviewItem) => {
    const reply = sanitizeText(replyDrafts[rev.id] ?? rev.adminReply, 500);
    try {
      await updateDoc(doc(db, 'reviews', rev.id), {
        adminReply: reply,
        updatedAt: serverTimestamp(),
      });
      showNotice('Reply saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reviews/${rev.id}`);
    }
  };

  const deleteReview = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'reviews', id));
      showNotice('Review deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reviews/${id}`);
    }
  };

  const savePrescription = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanPhone = sanitizeText(rxForm.phone, 25);
    if (!PHONE_REGEX.test(cleanPhone)) {
      showNotice('Enter a valid patient phone number.');
      return;
    }
    if (!DATE_REGEX.test(rxForm.examDate)) {
      showNotice('Enter a valid exam date.');
      return;
    }

    const payload = {
      patientName: sanitizeText(rxForm.patientName, 100),
      phone: cleanPhone,
      odSphere: sanitizeText(rxForm.odSphere, 16),
      odCylinder: sanitizeText(rxForm.odCylinder, 16),
      odAxis: sanitizeText(rxForm.odAxis, 16),
      osSphere: sanitizeText(rxForm.osSphere, 16),
      osCylinder: sanitizeText(rxForm.osCylinder, 16),
      osAxis: sanitizeText(rxForm.osAxis, 16),
      pdMm: sanitizeText(rxForm.pdMm, 16),
      lensType: sanitizeText(rxForm.lensType, 80),
      notes: sanitizeText(rxForm.notes, 500),
      examDate: rxForm.examDate,
    };

    try {
      if (editingRxId) {
        await updateDoc(doc(db, 'prescriptions', editingRxId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        showNotice('Prescription record updated.');
      } else {
        await addDoc(collection(db, 'prescriptions'), {
          ...payload,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showNotice('Prescription record saved.');
      }
      setEditingRxId(null);
      setRxForm({
        patientName: '',
        phone: '',
        odSphere: '',
        odCylinder: '',
        odAxis: '',
        osSphere: '',
        osCylinder: '',
        osAxis: '',
        pdMm: '',
        lensType: 'Single Vision Anti-Glare',
        notes: '',
        examDate: new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'prescriptions');
    }
  };

  const deletePrescription = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'prescriptions', id));
      showNotice('Prescription removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `prescriptions/${id}`);
    }
  };

  const updatePaymentStatus = async (payment: PaymentRecord, status: LedgerStatus) => {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'payments', payment.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      if (payment.referenceId && (payment.referenceType === 'order' || payment.referenceType === 'appointment')) {
        const targetCol = payment.referenceType === 'order' ? 'orders' : 'appointments';
        const mapped =
          status === 'verified'
            ? 'paid'
            : status === 'refunded'
            ? 'refunded'
            : status === 'failed'
            ? 'unpaid'
            : 'verification_pending';
        batch.update(doc(db, targetCol, payment.referenceId), {
          paymentStatus: mapped,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showNotice(`Payment marked as ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `payments/${payment.id}`);
    }
  };

  const recordWalkInPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanPhone = sanitizeText(payForm.phone, 25);
    if (!PHONE_REGEX.test(cleanPhone)) {
      showNotice('Enter a valid customer phone number.');
      return;
    }
    const amt = Math.max(0, Math.min(5000000, Number(payForm.amountInr) || 0));
    if (amt <= 0) {
      showNotice('Enter a payment amount greater than zero.');
      return;
    }
    try {
      await addDoc(collection(db, 'payments'), {
        referenceType: 'walk_in',
        referenceId: '',
        customerUid: user.uid,
        customerName: sanitizeText(payForm.customerName, 100),
        phone: cleanPhone,
        amountInr: amt,
        method: payForm.method,
        utrRef: sanitizeText(payForm.utrRef, 60),
        status: 'verified',
        invoiceNumber: generateInvoiceNumber('WI'),
        notes: sanitizeText(payForm.notes || 'In-store sale', 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPayForm({ customerName: '', phone: '', amountInr: '', method: 'cash', utrRef: '', notes: '' });
      showNotice('Walk-in payment recorded.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'payments');
    }
  };

  const deletePayment = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'payments', id));
      showNotice('Payment entry deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `payments/${id}`);
    }
  };

  const updateInquiry = async (inq: Inquiry, status: InquiryStatus) => {
    try {
      await updateDoc(doc(db, 'inquiries', inq.id), {
        status,
        adminNote: sanitizeText(inquiryNotes[inq.id] ?? inq.adminNote, 500),
        updatedAt: serverTimestamp(),
      });
      showNotice(`Inquiry marked as ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `inquiries/${inq.id}`);
    }
  };

  const deleteInquiry = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'inquiries', id));
      showNotice('Inquiry deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `inquiries/${id}`);
    }
  };

  const saveStoreSettings = async (e: FormEvent) => {
    e.preventDefault();
    const cleanUpi = sanitizeText(infoDraft.upiId || '', 100);
    if (cleanUpi && !UPI_REGEX.test(cleanUpi)) {
      showNotice('Enter a valid UPI ID (example: shopname@upi) or leave blank.');
      return;
    }
    try {
      await setDoc(doc(db, 'storeInfo', 'main'), {
        name: sanitizeText(infoDraft.name, 100),
        rating: Math.max(0, Math.min(5, Number(infoDraft.rating) || 5)),
        reviewCount: Math.max(0, Math.min(100000, Math.floor(Number(infoDraft.reviewCount) || 0))),
        address: sanitizeText(infoDraft.address, 250),
        hoursLabel: sanitizeText(infoDraft.hoursLabel, 120),
        phone: sanitizeText(infoDraft.phone, 30),
        email: sanitizeText(infoDraft.email, 120),
        directionsUrl: sanitizeText(infoDraft.directionsUrl, 300),
        isOpenNow: Boolean(infoDraft.isOpenNow),
        heroTagline: sanitizeText(infoDraft.heroTagline, 180),
        heroSubtitle: sanitizeText(infoDraft.heroSubtitle, 400),
        upiId: cleanUpi,
        gstin: sanitizeText(infoDraft.gstin || '', 20),
        weekdayHours: sanitizeText(infoDraft.weekdayHours || '', 80),
        sundayHours: sanitizeText(infoDraft.sundayHours || '', 80),
        updatedAt: serverTimestamp(),
      });
      showNotice('Store settings published to live storefront.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'storeInfo/main');
    }
  };

  const addStaffAdmin = async (e: FormEvent) => {
    e.preventDefault();
    const uid = sanitizeText(staffForm.uid, 128);
    if (!/^[a-zA-Z0-9_\-]+$/.test(uid)) {
      showNotice('Enter a valid Firebase User UID.');
      return;
    }
    try {
      await setDoc(doc(db, 'admins', uid), {
        email: sanitizeText(staffForm.email, 120),
        name: sanitizeText(staffForm.name, 100),
        role: staffForm.role,
        addedAt: serverTimestamp(),
      });
      setStaffForm({ uid: '', email: '', name: '', role: 'staff' });
      showNotice('Staff admin access granted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
    }
  };

  const removeStaffAdmin = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'admins', id));
      showNotice('Staff access revoked.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admins/${id}`);
    }
  };

  // Gate 1: Auth loading
  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-sm text-[#525D59]">Checking admin access...</div>
      </div>
    );
  }

  // Gate 2: Not signed in
  if (!user) {
    return (
      <main className="max-w-lg mx-auto px-5 py-20">
        <div className="bg-white border border-[#DCE2DF] rounded-xl p-8 text-center">
          <div className="w-11 h-11 rounded-lg bg-[#F1F3F2] text-[#0F4C46] inline-flex items-center justify-center mb-4">
            <Shield className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-semibold text-[#141918] mb-2">Admin access required</h1>
          <p className="text-sm text-[#525D59] leading-relaxed mb-6">
            Sign in with your authorized Google account to manage appointments, frame reservations, catalog inventory, prescriptions, and store settings for Sunayana Optics.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={onSignIn}
              className="px-6 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] transition-colors"
            >
              Sign in with Google
            </button>
            <button
              type="button"
              onClick={onBack}
              className="px-5 py-2.5 text-sm font-medium border border-[#C9D2CE] text-[#141918] rounded-lg hover:bg-[#F1F3F2]"
            >
              Return to site
            </button>
          </div>
        </div>
      </main>
    );
  }

  // Gate 3: Signed in but not authorized admin
  if (!isAdmin) {
    return (
      <main className="max-w-lg mx-auto px-5 py-20">
        <div className="bg-white border border-[#DCE2DF] rounded-xl p-8">
          <h1 className="text-2xl font-semibold text-[#141918] mb-2">Restricted area</h1>
          <p className="text-sm text-[#525D59] leading-relaxed mb-4">
            Your account <span className="font-medium text-[#141918]">{user.email}</span> does not have staff or admin access for Sunayana Optics.
          </p>
          <div className="bg-[#F1F3F2] rounded-lg p-3.5 mb-6 text-xs text-[#525D59]">
            <p className="font-medium text-[#141918] mb-1">Requesting staff access?</p>
            <p className="font-mono break-all">UID: {user.uid}</p>
            <p className="mt-1">Share this UID with the primary store administrator ({PRIMARY_ADMIN_EMAIL}).</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="px-5 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934]"
            >
              Return to storefront
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2.5 text-sm font-medium border border-[#C9D2CE] text-[#141918] rounded-lg hover:bg-[#F1F3F2]"
            >
              Switch account
            </button>
          </div>
        </div>
      </main>
    );
  }

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'appointments', label: 'Appointments', icon: Calendar },
    { id: 'orders', label: 'Orders & Invoices', icon: ShoppingBag },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'inquiries', label: 'Inquiries', icon: Inbox },
    { id: 'catalog', label: 'Eyewear Catalog', icon: Glasses },
    { id: 'services', label: 'Services', icon: ClipboardList },
    { id: 'reviews', label: 'Reviews', icon: MessageSquare },
    { id: 'prescriptions', label: 'Rx Records', icon: FileText },
    { id: 'settings', label: 'Store Settings', icon: Settings },
    { id: 'access', label: 'Admin Access', icon: Shield },
  ];

  const pendingApptsCount = appointments.filter((a) => a.status === 'pending').length;
  const activeOrdersCount = orders.filter((o) => o.status === 'reserved' || o.status === 'ready').length;
  const pendingPaymentsCount = payments.filter((p) => p.status === 'pending').length;
  const collectedInr = payments
    .filter((p) => p.status === 'verified')
    .reduce((sum, p) => sum + p.amountInr, 0);
  const newInquiriesCount = inquiries.filter((i) => i.status === 'new').length;
  const currentTabLabel = navItems.find((n) => n.id === tab)?.label || 'Overview';

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col lg:flex-row bg-[#F4F6F5]">
      {/* Sidebar */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-[#DCE2DF] shrink-0">
        <div className="p-4 lg:p-5 border-b border-[#E7ECEA] flex items-center justify-between lg:block">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#525D59] hover:text-[#141918] mb-0 lg:mb-3"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Storefront
          </button>
          <div className="hidden lg:block">
            <p className="text-sm font-semibold text-[#141918]">Admin Console</p>
            <p className="text-xs text-[#525D59] truncate mt-0.5">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="lg:hidden text-xs font-medium text-[#525D59] hover:text-[#141918]"
          >
            Sign out
          </button>
        </div>

        <nav className="flex lg:flex-col gap-1 p-2 lg:p-3 overflow-x-auto" aria-label="Admin sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className={`flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0F4C46] text-white font-medium'
                    : 'text-[#525D59] hover:bg-[#F1F3F2] hover:text-[#141918]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block p-4 mt-auto border-t border-[#E7ECEA]">
          <button
            type="button"
            onClick={onSignOut}
            className="w-full px-3 py-2 text-xs font-medium border border-[#C9D2CE] text-[#141918] rounded-lg hover:bg-[#F1F3F2]"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        <div className="bg-white border-b border-[#DCE2DF] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#6B7672]">Admin / {currentTabLabel}</p>
            <h1 className="text-xl font-semibold text-[#141918] mt-0.5">{currentTabLabel}</h1>
          </div>
          {!catalogIsSeeded && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDatabase}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] disabled:opacity-60 whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              {seeding ? 'Initializing...' : 'Initialize store data'}
            </button>
          )}
        </div>

        {notice && (
          <div className="mx-6 mt-5 px-4 py-3 bg-[#E6F2F0] border border-[#BFDAD5] text-[#0F4C46] text-sm rounded-lg flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div className="p-6 max-w-[1160px]">
          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-8">
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Verified revenue', value: formatInr(collectedInr), sub: `${pendingPaymentsCount} pending UPI` },
                  { label: 'Pending appointments', value: String(pendingApptsCount), sub: `${appointments.length} total` },
                  { label: 'Active orders', value: String(activeOrdersCount), sub: `${orders.length} total` },
                  { label: 'New inquiries', value: String(newInquiriesCount), sub: `${inquiries.length} total` },
                ].map((stat) => (
                  <div key={stat.label} className="bg-white border border-[#DCE2DF] rounded-xl p-5">
                    <p className="text-xs text-[#525D59]">{stat.label}</p>
                    <p className="text-2xl sm:text-3xl font-mono font-semibold text-[#141918] tabular-nums mt-2">
                      {stat.value}
                    </p>
                    <p className="text-xs text-[#6B7672] mt-1 tabular-nums">{stat.sub}</p>
                  </div>
                ))}
              </div>

              {!catalogIsSeeded && (
                <div className="bg-white border border-[#DCE2DF] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-[#141918]">First-time database setup</h2>
                    <p className="text-sm text-[#525D59] mt-1">
                      Populate Firestore with Sunayana Optics store details, the 5 optical services, and 4 starter eyewear frames so you can edit them live.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleSeedDatabase}
                    className="px-5 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] whitespace-nowrap shrink-0"
                  >
                    {seeding ? 'Seeding...' : 'Initialize database'}
                  </button>
                </div>
              )}

              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#DCE2DF] rounded-xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base font-semibold text-[#141918]">Recent appointments</h2>
                    <button
                      type="button"
                      onClick={() => setTab('appointments')}
                      className="text-xs font-medium text-[#0F4C46] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  {appointments.length === 0 ? (
                    <p className="text-sm text-[#525D59] py-4">No appointments booked yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E7ECEA]">
                      {appointments.slice(0, 5).map((a) => (
                        <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#141918] truncate">{a.customerName}</p>
                            <p className="text-xs text-[#525D59] truncate tabular-nums">
                              {a.serviceTitle} · {a.preferredDate} · {a.preferredSlot}
                            </p>
                          </div>
                          <span className="text-xs font-medium capitalize text-[#141918] shrink-0">
                            {a.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-[#DCE2DF] rounded-xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base font-semibold text-[#141918]">Recent reservations</h2>
                    <button
                      type="button"
                      onClick={() => setTab('orders')}
                      className="text-xs font-medium text-[#0F4C46] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  {orders.length === 0 ? (
                    <p className="text-sm text-[#525D59] py-4">No frame reservations yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E7ECEA]">
                      {orders.slice(0, 5).map((o) => (
                        <div key={o.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#141918] truncate">{o.customerName}</p>
                            <p className="text-xs text-[#525D59] truncate">{o.itemsSummary}</p>
                          </div>
                          <span className="text-xs font-mono tabular-nums text-[#141918] shrink-0">
                            {formatInr(o.totalInr)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* APPOINTMENTS */}
          {tab === 'appointments' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3 justify-between">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-[#6B7672] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search customer, phone, or service"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#DCE2DF] rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-[#E7ECEA] rounded-lg overflow-x-auto">
                  {['all', 'pending', 'confirmed', 'completed', 'cancelled'].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatusFilter(s)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize whitespace-nowrap ${
                        statusFilter === s ? 'bg-white text-[#141918]' : 'text-[#525D59] hover:text-[#141918]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#DCE2DF] rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left min-w-[720px]">
                  <thead className="border-b border-[#DCE2DF] text-xs text-[#525D59] bg-[#FAFBF9]">
                    <tr>
                      <th className="py-3 px-4 font-medium">Patient</th>
                      <th className="py-3 px-4 font-medium">Service</th>
                      <th className="py-3 px-4 font-medium">Schedule</th>
                      <th className="py-3 px-4 font-medium">Phone</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECEA]">
                    {filteredAppointments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#525D59]">
                          No appointments match your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredAppointments.map((a) => (
                        <tr key={a.id} className="hover:bg-[#FAFBF9]">
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#141918]">{a.customerName}</p>
                            {a.notes && <p className="text-xs text-[#6B7672] max-w-[220px] truncate">{a.notes}</p>}
                          </td>
                          <td className="py-3 px-4 text-[#141918]">{a.serviceTitle}</td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#525D59]">
                            {a.preferredDate} · {a.preferredSlot}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#141918]">{a.phone}</td>
                          <td className="py-3 px-4">
                            <select
                              value={a.status}
                              onChange={(e) => updateAppointmentStatus(a.id, e.target.value as AppointmentStatus)}
                              aria-label={`Status for ${a.customerName}`}
                              className="px-2.5 py-1.5 text-xs border border-[#C9D2CE] rounded-md bg-white capitalize"
                            >
                              <option value="pending">Pending</option>
                              <option value="confirmed">Confirmed</option>
                              <option value="completed">Completed</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => deleteAppointment(a.id)}
                              className="p-1.5 text-[#6B7672] hover:text-[#B42318]"
                              aria-label={`Delete appointment for ${a.customerName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3 justify-between">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-[#6B7672] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search customer or frame"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#DCE2DF] rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-[#E7ECEA] rounded-lg overflow-x-auto">
                  {['all', 'reserved', 'ready', 'completed', 'cancelled'].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatusFilter(s)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize whitespace-nowrap ${
                        statusFilter === s ? 'bg-white text-[#141918]' : 'text-[#525D59] hover:text-[#141918]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#DCE2DF] rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left min-w-[700px]">
                  <thead className="border-b border-[#DCE2DF] text-xs text-[#525D59] bg-[#FAFBF9]">
                    <tr>
                      <th className="py-3 px-4 font-medium">Customer</th>
                      <th className="py-3 px-4 font-medium">Reserved items</th>
                      <th className="py-3 px-4 font-medium">Phone</th>
                      <th className="py-3 px-4 font-medium text-right">Total</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECEA]">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#525D59]">
                          No reservations found.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((o) => (
                        <tr key={o.id} className="hover:bg-[#FAFBF9]">
                          <td className="py-3 px-4 font-medium text-[#141918]">{o.customerName}</td>
                          <td className="py-3 px-4 text-[#525D59] max-w-[260px]">
                            <p className="truncate text-[#141918]">{o.itemsSummary}</p>
                            {o.notes && <p className="text-xs text-[#6B7672] truncate">{o.notes}</p>}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums">{o.phone}</td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums text-right">
                            {formatInr(o.totalInr)}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={o.status}
                              onChange={(e) => updateOrderStatus(o.id, e.target.value as OrderStatus)}
                              aria-label={`Status for ${o.customerName}`}
                              className="px-2.5 py-1.5 text-xs border border-[#C9D2CE] rounded-md bg-white capitalize"
                            >
                              <option value="reserved">Reserved</option>
                              <option value="ready">Ready for pickup</option>
                              <option value="completed">Completed</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onViewInvoice(o)}
                              className="p-1.5 text-[#0F4C46] hover:bg-[#E6F2F0] rounded mr-1"
                              aria-label={`View invoice for ${o.customerName}`}
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteOrder(o.id)}
                              className="p-1.5 text-[#6B7672] hover:text-[#B42318]"
                              aria-label={`Delete reservation for ${o.customerName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PAYMENTS LEDGER */}
          {tab === 'payments' && (
            <div className="space-y-6">
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="bg-white border border-[#DCE2DF] rounded-xl p-5">
                  <p className="text-xs text-[#525D59]">Verified collected</p>
                  <p className="text-2xl font-mono font-semibold text-[#0F4C46] tabular-nums mt-1">
                    {formatInr(collectedInr)}
                  </p>
                </div>
                <div className="bg-white border border-[#DCE2DF] rounded-xl p-5">
                  <p className="text-xs text-[#525D59]">Pending verification</p>
                  <p className="text-2xl font-mono font-semibold text-[#9A6B22] tabular-nums mt-1">
                    {pendingPaymentsCount}
                  </p>
                </div>
                <div className="bg-white border border-[#DCE2DF] rounded-xl p-5">
                  <p className="text-xs text-[#525D59]">Total transactions</p>
                  <p className="text-2xl font-mono font-semibold text-[#141918] tabular-nums mt-1">
                    {payments.length}
                  </p>
                </div>
              </div>

              <div className="grid lg:grid-cols-[340px_1fr] gap-6 items-start">
                <form onSubmit={recordWalkInPayment} className="bg-white border border-[#DCE2DF] rounded-xl p-5 space-y-3">
                  <h2 className="text-base font-semibold text-[#141918]">Record walk-in payment</h2>
                  <input required maxLength={100} placeholder="Customer name" value={payForm.customerName} onChange={(e) => setPayForm({ ...payForm, customerName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg" />
                  <input required maxLength={25} placeholder="Mobile number" value={payForm.phone} onChange={(e) => setPayForm({ ...payForm, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                  <div className="grid grid-cols-2 gap-2">
                    <input type="number" min={1} max={5000000} required placeholder="Amount (₹)" value={payForm.amountInr} onChange={(e) => setPayForm({ ...payForm, amountInr: e.target.value })} className="px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                    <select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value as LedgerPaymentMethod })} className="px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg bg-white">
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                      <option value="netbanking">Netbanking</option>
                    </select>
                  </div>
                  <input maxLength={60} placeholder="UTR / Receipt ref (optional)" value={payForm.utrRef} onChange={(e) => setPayForm({ ...payForm, utrRef: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono" />
                  <input maxLength={400} placeholder="Item / service note" value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg" />
                  <button type="submit" className="w-full py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934]">
                    Log payment
                  </button>
                </form>

                <div className="bg-white border border-[#DCE2DF] rounded-xl overflow-x-auto">
                  <table className="w-full text-sm text-left min-w-[640px]">
                    <thead className="border-b border-[#DCE2DF] text-xs text-[#525D59] bg-[#FAFBF9]">
                      <tr>
                        <th className="py-3 px-4 font-medium">Invoice / Customer</th>
                        <th className="py-3 px-4 font-medium">Method / UTR</th>
                        <th className="py-3 px-4 font-medium text-right">Amount</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7ECEA]">
                      {payments.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-[#525D59]">
                            No payments logged yet.
                          </td>
                        </tr>
                      ) : (
                        payments.map((p) => (
                          <tr key={p.id}>
                            <td className="py-3 px-4">
                              <p className="font-medium text-[#141918]">{p.customerName}</p>
                              <p className="text-xs font-mono text-[#6B7672] tabular-nums">{p.invoiceNumber} · {p.phone}</p>
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <p className="uppercase font-medium text-[#141918]">{p.method}</p>
                              <p className="font-mono text-[#6B7672] tabular-nums">{p.utrRef || '—'}</p>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs tabular-nums text-right font-semibold">
                              {formatInr(p.amountInr)}
                            </td>
                            <td className="py-3 px-4">
                              <select
                                value={p.status}
                                onChange={(e) => updatePaymentStatus(p, e.target.value as LedgerStatus)}
                                className="px-2 py-1 text-xs border border-[#C9D2CE] rounded-md bg-white capitalize"
                              >
                                <option value="pending">Pending</option>
                                <option value="verified">Verified</option>
                                <option value="failed">Failed</option>
                                <option value="refunded">Refunded</option>
                              </select>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button type="button" onClick={() => deletePayment(p.id)} className="p-1.5 text-[#6B7672] hover:text-[#B42318]" aria-label="Delete payment">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* CUSTOMER INQUIRIES */}
          {tab === 'inquiries' && (
            <div className="bg-white border border-[#DCE2DF] rounded-xl divide-y divide-[#E7ECEA]">
              {inquiries.length === 0 ? (
                <p className="p-10 text-sm text-[#525D59] text-center">No customer inquiries yet.</p>
              ) : (
                inquiries.map((inq) => (
                  <div key={inq.id} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#141918]">{inq.name}</p>
                        <p className="text-xs text-[#525D59] font-mono tabular-nums">
                          {inq.phone} · {inq.topic.replace('-', ' ')} · <span className="capitalize font-sans font-medium text-[#141918]">{inq.status}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={inq.status}
                          onChange={(e) => updateInquiry(inq, e.target.value as InquiryStatus)}
                          className="px-2.5 py-1.5 text-xs border border-[#C9D2CE] rounded-md bg-white capitalize"
                        >
                          <option value="new">New</option>
                          <option value="contacted">Contacted</option>
                          <option value="resolved">Resolved</option>
                        </select>
                        <button type="button" onClick={() => deleteInquiry(inq.id)} className="p-1.5 text-[#6B7672] hover:text-[#B42318]" aria-label="Delete inquiry">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-sm text-[#141918] leading-relaxed">{inq.message}</p>
                    <div className="flex gap-2">
                      <input
                        maxLength={500}
                        placeholder="Store reply / follow-up note..."
                        value={inquiryNotes[inq.id] ?? inq.adminNote}
                        onChange={(e) => setInquiryNotes({ ...inquiryNotes, [inq.id]: e.target.value })}
                        className="flex-1 px-3 py-1.5 text-xs border border-[#C9D2CE] rounded-md"
                      />
                      <button
                        type="button"
                        onClick={() => updateInquiry(inq, inq.status)}
                        className="px-3 py-1.5 text-xs font-medium border border-[#C9D2CE] rounded-md hover:bg-[#F1F3F2]"
                      >
                        Save note
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* CATALOG */}
          {tab === 'catalog' && (
            <div className="grid lg:grid-cols-[360px_1fr] gap-6 items-start">
              <form onSubmit={saveCatalogItem} className="bg-white border border-[#DCE2DF] rounded-xl p-5 space-y-3.5">
                <h2 className="text-base font-semibold text-[#141918]">
                  {editingItemId ? 'Edit eyewear item' : 'Add eyewear item'}
                </h2>
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Frame / product name</label>
                  <input
                    required
                    maxLength={100}
                    value={itemForm.name}
                    onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#141918] mb-1">Brand</label>
                    <input
                      required
                      maxLength={60}
                      value={itemForm.brand}
                      onChange={(e) => setItemForm({ ...itemForm, brand: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141918] mb-1">Category</label>
                    <select
                      value={itemForm.category}
                      onChange={(e) => setItemForm({ ...itemForm, category: e.target.value as CatalogCategory })}
                      className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg bg-white"
                    >
                      <option value="eyeglasses">Eyeglasses</option>
                      <option value="sunglasses">Sunglasses</option>
                      <option value="contact-lenses">Contact lenses</option>
                      <option value="reading">Reading</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#141918] mb-1">Price (INR)</label>
                    <input
                      type="number"
                      min={0}
                      max={500000}
                      required
                      value={itemForm.priceInr}
                      onChange={(e) => setItemForm({ ...itemForm, priceInr: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141918] mb-1">Stock</label>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      required
                      value={itemForm.stock}
                      onChange={(e) => setItemForm({ ...itemForm, stock: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Material</label>
                  <input
                    maxLength={60}
                    value={itemForm.frameMaterial}
                    onChange={(e) => setItemForm({ ...itemForm, frameMaterial: e.target.value })}
                    placeholder="e.g. Titanium / Cellulose Acetate"
                    className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Photo preset</label>
                  <select
                    value={IMAGE_PRESETS.some((p) => p.url === itemForm.imageUrl) ? itemForm.imageUrl : ''}
                    onChange={(e) => {
                      if (e.target.value) setItemForm({ ...itemForm, imageUrl: e.target.value });
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg bg-white mb-2"
                  >
                    <option value="">Custom image URL</option>
                    {IMAGE_PRESETS.map((p) => (
                      <option key={p.url} value={p.url}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <input
                    maxLength={500}
                    value={itemForm.imageUrl}
                    onChange={(e) => setItemForm({ ...itemForm, imageUrl: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-[#C9D2CE] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Description</label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={itemForm.description}
                    onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg resize-none"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[#141918]">
                  <input
                    type="checkbox"
                    checked={itemForm.featured}
                    onChange={(e) => setItemForm({ ...itemForm, featured: e.target.checked })}
                  />
                  Featured on homepage
                </label>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934]"
                  >
                    <Plus className="w-4 h-4" />
                    {editingItemId ? 'Update item' : 'Add item'}
                  </button>
                  {editingItemId && (
                    <button
                      type="button"
                      onClick={() => setEditingItemId(null)}
                      className="px-3 py-2.5 text-sm border border-[#C9D2CE] rounded-lg"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="bg-white border border-[#DCE2DF] rounded-xl divide-y divide-[#E7ECEA]">
                {catalog.length === 0 ? (
                  <p className="p-8 text-sm text-[#525D59] text-center">No catalog items yet.</p>
                ) : (
                  catalog.map((item) => (
                    <div key={item.id} className="p-4 flex items-center gap-4">
                      <SafeImage
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-20 h-16 rounded-lg object-cover shrink-0 bg-[#F1F3F2]"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#141918] truncate">{item.name}</p>
                        <p className="text-xs text-[#525D59] tabular-nums">
                          {item.brand} · {item.category} · {formatInr(item.priceInr)} · Stock {item.stock}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItemId(item.id);
                            setItemForm({
                              name: item.name,
                              brand: item.brand,
                              category: item.category,
                              frameMaterial: item.frameMaterial,
                              priceInr: String(item.priceInr),
                              stock: String(item.stock),
                              imageUrl: item.imageUrl,
                              description: item.description,
                              featured: item.featured,
                            });
                          }}
                          className="px-3 py-1.5 text-xs font-medium border border-[#C9D2CE] rounded-md hover:bg-[#F1F3F2]"
                        >
                          Edit
                        </button>
                        {catalogIsSeeded && (
                          <button
                            type="button"
                            onClick={() => deleteCatalogItem(item.id)}
                            className="p-1.5 text-[#6B7672] hover:text-[#B42318]"
                            aria-label={`Delete ${item.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* SERVICES */}
          {tab === 'services' && (
            <div className="grid lg:grid-cols-[360px_1fr] gap-6 items-start">
              <form onSubmit={saveService} className="bg-white border border-[#DCE2DF] rounded-xl p-5 space-y-3.5">
                <h2 className="text-base font-semibold text-[#141918]">
                  {editingServiceId ? 'Edit service' : 'Add optical service'}
                </h2>
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Service title</label>
                  <input
                    required
                    maxLength={100}
                    value={serviceForm.title}
                    onChange={(e) => setServiceForm({ ...serviceForm, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#141918] mb-1">Category</label>
                    <select
                      value={serviceForm.category}
                      onChange={(e) => setServiceForm({ ...serviceForm, category: e.target.value as ServiceCategory })}
                      className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg bg-white"
                    >
                      <option value="prescriptions">Prescriptions</option>
                      <option value="fitting">Fitting</option>
                      <option value="repair">Repair</option>
                      <option value="medical">Medical eye care</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141918] mb-1">Order</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={serviceForm.displayOrder}
                      onChange={(e) => setServiceForm({ ...serviceForm, displayOrder: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#141918] mb-1">Duration (mins)</label>
                    <input
                      type="number"
                      min={5}
                      max={240}
                      required
                      value={serviceForm.durationMins}
                      onChange={(e) => setServiceForm({ ...serviceForm, durationMins: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141918] mb-1">Fee (INR)</label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      required
                      value={serviceForm.feeInr}
                      onChange={(e) => setServiceForm({ ...serviceForm, feeInr: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Summary</label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={serviceForm.summary}
                    onChange={(e) => setServiceForm({ ...serviceForm, summary: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg resize-none"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[#141918]">
                  <input
                    type="checkbox"
                    checked={serviceForm.active}
                    onChange={(e) => setServiceForm({ ...serviceForm, active: e.target.checked })}
                  />
                  Visible & bookable online
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934]"
                  >
                    {editingServiceId ? 'Update service' : 'Add service'}
                  </button>
                  {editingServiceId && (
                    <button
                      type="button"
                      onClick={() => setEditingServiceId(null)}
                      className="px-3 py-2.5 text-sm border border-[#C9D2CE] rounded-lg"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="bg-white border border-[#DCE2DF] rounded-xl divide-y divide-[#E7ECEA]">
                {services.map((svc) => (
                  <div key={svc.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#141918]">{svc.title}</p>
                      <p className="text-xs text-[#525D59] tabular-nums mt-0.5">
                        {svc.durationMins} mins · {svc.feeInr === 0 ? 'Complimentary' : formatInr(svc.feeInr)} · {svc.active ? 'Active' : 'Hidden'}
                      </p>
                      <p className="text-xs text-[#6B7672] mt-1">{svc.summary}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingServiceId(svc.id);
                          setServiceForm({
                            title: svc.title,
                            category: svc.category,
                            durationMins: String(svc.durationMins),
                            feeInr: String(svc.feeInr),
                            summary: svc.summary,
                            displayOrder: String(svc.displayOrder),
                            active: svc.active,
                          });
                        }}
                        className="px-3 py-1.5 text-xs font-medium border border-[#C9D2CE] rounded-md hover:bg-[#F1F3F2]"
                      >
                        Edit
                      </button>
                      {catalogIsSeeded && (
                        <button
                          type="button"
                          onClick={() => deleteService(svc.id)}
                          className="p-1.5 text-[#6B7672] hover:text-[#B42318]"
                          aria-label={`Delete ${svc.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* REVIEWS */}
          {tab === 'reviews' && (
            <div className="bg-white border border-[#DCE2DF] rounded-xl divide-y divide-[#E7ECEA]">
              {reviews.length === 0 ? (
                <p className="p-10 text-sm text-[#525D59] text-center">
                  No customer reviews submitted yet. Approved reviews appear live on the storefront.
                </p>
              ) : (
                reviews.map((rev) => (
                  <div key={rev.id} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#141918]">{rev.authorName}</p>
                        <p className="text-xs text-[#525D59] tabular-nums">
                          <span className="font-mono text-[#9A6B22]">{rev.rating.toFixed(1)} / 5.0</span> · {rev.serviceUsed || 'Optical visit'} ·{' '}
                          {rev.approved ? 'Published' : 'Pending approval'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleReviewApproval(rev)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                            rev.approved
                              ? 'border border-[#C9D2CE] text-[#141918]'
                              : 'bg-[#0F4C46] text-white'
                          }`}
                        >
                          {rev.approved ? 'Hide' : 'Approve & publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteReview(rev.id)}
                          className="p-1.5 text-[#6B7672] hover:text-[#B42318]"
                          aria-label="Delete review"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-sm text-[#141918] leading-relaxed">{rev.comment}</p>
                    <div className="flex gap-2">
                      <input
                        maxLength={500}
                        placeholder="Write official store reply..."
                        value={replyDrafts[rev.id] ?? rev.adminReply}
                        onChange={(e) => setReplyDrafts({ ...replyDrafts, [rev.id]: e.target.value })}
                        className="flex-1 px-3 py-1.5 text-xs border border-[#C9D2CE] rounded-md"
                      />
                      <button
                        type="button"
                        onClick={() => saveReviewReply(rev)}
                        className="px-3 py-1.5 text-xs font-medium border border-[#C9D2CE] rounded-md hover:bg-[#F1F3F2]"
                      >
                        Save reply
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* PRESCRIPTIONS */}
          {tab === 'prescriptions' && (
            <div className="grid lg:grid-cols-[380px_1fr] gap-6 items-start">
              <form onSubmit={savePrescription} className="bg-white border border-[#DCE2DF] rounded-xl p-5 space-y-3">
                <h2 className="text-base font-semibold text-[#141918]">
                  {editingRxId ? 'Edit Rx record' : 'New prescription record'}
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    required
                    maxLength={100}
                    placeholder="Patient name"
                    value={rxForm.patientName}
                    onChange={(e) => setRxForm({ ...rxForm, patientName: e.target.value })}
                    className="px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg"
                  />
                  <input
                    required
                    maxLength={25}
                    placeholder="Phone"
                    value={rxForm.phone}
                    onChange={(e) => setRxForm({ ...rxForm, phone: e.target.value })}
                    className="px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div className="text-xs font-medium text-[#525D59] pt-1">Right Eye (OD)</div>
                <div className="grid grid-cols-3 gap-2">
                  <input maxLength={16} placeholder="SPH" value={rxForm.odSphere} onChange={(e) => setRxForm({ ...rxForm, odSphere: e.target.value })} className="px-2.5 py-2 text-xs border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                  <input maxLength={16} placeholder="CYL" value={rxForm.odCylinder} onChange={(e) => setRxForm({ ...rxForm, odCylinder: e.target.value })} className="px-2.5 py-2 text-xs border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                  <input maxLength={16} placeholder="AXIS" value={rxForm.odAxis} onChange={(e) => setRxForm({ ...rxForm, odAxis: e.target.value })} className="px-2.5 py-2 text-xs border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                </div>
                <div className="text-xs font-medium text-[#525D59] pt-1">Left Eye (OS)</div>
                <div className="grid grid-cols-3 gap-2">
                  <input maxLength={16} placeholder="SPH" value={rxForm.osSphere} onChange={(e) => setRxForm({ ...rxForm, osSphere: e.target.value })} className="px-2.5 py-2 text-xs border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                  <input maxLength={16} placeholder="CYL" value={rxForm.osCylinder} onChange={(e) => setRxForm({ ...rxForm, osCylinder: e.target.value })} className="px-2.5 py-2 text-xs border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                  <input maxLength={16} placeholder="AXIS" value={rxForm.osAxis} onChange={(e) => setRxForm({ ...rxForm, osAxis: e.target.value })} className="px-2.5 py-2 text-xs border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input maxLength={16} placeholder="PD (mm)" value={rxForm.pdMm} onChange={(e) => setRxForm({ ...rxForm, pdMm: e.target.value })} className="px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                  <input type="date" required value={rxForm.examDate} onChange={(e) => setRxForm({ ...rxForm, examDate: e.target.value })} className="px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                </div>
                <input maxLength={80} placeholder="Lens recommendation" value={rxForm.lensType} onChange={(e) => setRxForm({ ...rxForm, lensType: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg" />
                <textarea rows={2} maxLength={500} placeholder="Clinical notes" value={rxForm.notes} onChange={(e) => setRxForm({ ...rxForm, notes: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg resize-none" />
                <div className="flex gap-2">
                  <button type="submit" className="flex-1 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934]">
                    {editingRxId ? 'Update Rx' : 'Save Rx'}
                  </button>
                  {editingRxId && (
                    <button type="button" onClick={() => setEditingRxId(null)} className="px-3 py-2.5 text-sm border border-[#C9D2CE] rounded-lg">
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="space-y-4">
                <div className="relative max-w-sm">
                  <Search className="w-4 h-4 text-[#6B7672] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search patient name or phone"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#DCE2DF] rounded-lg"
                  />
                </div>
                <div className="bg-white border border-[#DCE2DF] rounded-xl overflow-x-auto">
                  <table className="w-full text-sm text-left min-w-[620px]">
                    <thead className="border-b border-[#DCE2DF] text-xs text-[#525D59] bg-[#FAFBF9]">
                      <tr>
                        <th className="py-3 px-4 font-medium">Patient</th>
                        <th className="py-3 px-4 font-medium">OD (Right)</th>
                        <th className="py-3 px-4 font-medium">OS (Left)</th>
                        <th className="py-3 px-4 font-medium">PD</th>
                        <th className="py-3 px-4 font-medium">Date</th>
                        <th className="py-3 px-4 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7ECEA]">
                      {filteredRx.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-[#525D59]">
                            No prescription records saved yet.
                          </td>
                        </tr>
                      ) : (
                        filteredRx.map((r) => (
                          <tr key={r.id}>
                            <td className="py-3 px-4">
                              <p className="font-medium text-[#141918]">{r.patientName}</p>
                              <p className="text-xs font-mono text-[#6B7672] tabular-nums">{r.phone}</p>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs tabular-nums">
                              {r.odSphere || '—'} / {r.odCylinder || '—'} × {r.odAxis || '—'}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs tabular-nums">
                              {r.osSphere || '—'} / {r.osCylinder || '—'} × {r.osAxis || '—'}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs tabular-nums">{r.pdMm || '—'}</td>
                            <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#525D59]">{r.examDate}</td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRxId(r.id);
                                  setRxForm({
                                    patientName: r.patientName,
                                    phone: r.phone,
                                    odSphere: r.odSphere,
                                    odCylinder: r.odCylinder,
                                    odAxis: r.odAxis,
                                    osSphere: r.osSphere,
                                    osCylinder: r.osCylinder,
                                    osAxis: r.osAxis,
                                    pdMm: r.pdMm,
                                    lensType: r.lensType,
                                    notes: r.notes,
                                    examDate: r.examDate,
                                  });
                                }}
                                className="text-xs text-[#0F4C46] hover:underline mr-3"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => deletePrescription(r.id)}
                                className="text-[#6B7672] hover:text-[#B42318] align-middle"
                                aria-label={`Delete Rx for ${r.patientName}`}
                              >
                                <Trash2 className="w-4 h-4 inline" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* STORE SETTINGS */}
          {tab === 'settings' && (
            <form onSubmit={saveStoreSettings} className="bg-white border border-[#DCE2DF] rounded-xl p-6 max-w-2xl space-y-4">
              <h2 className="text-base font-semibold text-[#141918]">Storefront information</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Business name</label>
                  <input required maxLength={100} value={infoDraft.name} onChange={(e) => setInfoDraft({ ...infoDraft, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Hours display</label>
                  <input required maxLength={120} value={infoDraft.hoursLabel} onChange={(e) => setInfoDraft({ ...infoDraft, hoursLabel: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg" />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Phone (for Call button)</label>
                  <input maxLength={30} placeholder="+91 20 0000 0000" value={infoDraft.phone} onChange={(e) => setInfoDraft({ ...infoDraft, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Email</label>
                  <input type="email" maxLength={120} value={infoDraft.email} onChange={(e) => setInfoDraft({ ...infoDraft, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg" />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Merchant UPI ID (enables QR pay)</label>
                  <input maxLength={100} placeholder="e.g. sunayanaoptics@upi" value={infoDraft.upiId || ''} onChange={(e) => setInfoDraft({ ...infoDraft, upiId: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">GSTIN (printed on invoices)</label>
                  <input maxLength={20} placeholder="Optional GST number" value={infoDraft.gstin || ''} onChange={(e) => setInfoDraft({ ...infoDraft, gstin: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono" />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Weekday hours</label>
                  <input maxLength={80} placeholder="Mon – Sat · 10:00 AM – 8:30 PM" value={infoDraft.weekdayHours || ''} onChange={(e) => setInfoDraft({ ...infoDraft, weekdayHours: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Sunday hours</label>
                  <input maxLength={80} placeholder="Sunday · Closed" value={infoDraft.sundayHours || ''} onChange={(e) => setInfoDraft({ ...infoDraft, sundayHours: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg" />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Rating (0–5)</label>
                  <input type="number" step="0.1" min={0} max={5} value={infoDraft.rating} onChange={(e) => setInfoDraft({ ...infoDraft, rating: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141918] mb-1">Review count</label>
                  <input type="number" min={0} max={100000} value={infoDraft.reviewCount} onChange={(e) => setInfoDraft({ ...infoDraft, reviewCount: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono tabular-nums" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#141918] mb-1">Address</label>
                <input required maxLength={250} value={infoDraft.address} onChange={(e) => setInfoDraft({ ...infoDraft, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#141918] mb-1">Google Maps directions URL</label>
                <input maxLength={300} value={infoDraft.directionsUrl} onChange={(e) => setInfoDraft({ ...infoDraft, directionsUrl: e.target.value })} className="w-full px-3 py-2 text-xs border border-[#C9D2CE] rounded-lg font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#141918] mb-1">Hero headline</label>
                <input maxLength={180} value={infoDraft.heroTagline} onChange={(e) => setInfoDraft({ ...infoDraft, heroTagline: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#141918] mb-1">Hero subtitle</label>
                <textarea rows={2} maxLength={400} value={infoDraft.heroSubtitle} onChange={(e) => setInfoDraft({ ...infoDraft, heroSubtitle: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg resize-none" />
              </div>
              <label className="flex items-center gap-2 text-sm text-[#141918]">
                <input type="checkbox" checked={infoDraft.isOpenNow} onChange={(e) => setInfoDraft({ ...infoDraft, isOpenNow: e.target.checked })} />
                Show store as currently open
              </label>
              <button type="submit" className="px-6 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934]">
                Publish settings
              </button>
            </form>
          )}

          {/* ADMIN ACCESS */}
          {tab === 'access' && (
            <div className="max-w-2xl space-y-6">
              <div className="bg-white border border-[#DCE2DF] rounded-xl p-6">
                <h2 className="text-base font-semibold text-[#141918] mb-1">Primary Super Admin</h2>
                <p className="text-sm text-[#525D59]">{PRIMARY_ADMIN_EMAIL}</p>
                <p className="text-xs font-mono text-[#6B7672] mt-2 break-all">Your active UID: {user.uid}</p>
              </div>

              {isPrimaryAdmin ? (
                <>
                  <form onSubmit={addStaffAdmin} className="bg-white border border-[#DCE2DF] rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-semibold text-[#141918]">Grant staff access</h2>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <input
                        required
                        maxLength={128}
                        placeholder="Firebase User UID"
                        value={staffForm.uid}
                        onChange={(e) => setStaffForm({ ...staffForm, uid: e.target.value })}
                        className="px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg font-mono"
                      />
                      <input
                        required
                        type="email"
                        maxLength={120}
                        placeholder="Staff email"
                        value={staffForm.email}
                        onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                        className="px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg"
                      />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <input
                        required
                        maxLength={100}
                        placeholder="Staff full name"
                        value={staffForm.name}
                        onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                        className="px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg"
                      />
                      <select
                        value={staffForm.role}
                        onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as AdminRole })}
                        className="px-3 py-2 text-sm border border-[#C9D2CE] rounded-lg bg-white"
                      >
                        <option value="staff">Staff</option>
                        <option value="super_admin">Super Admin</option>
                      </select>
                    </div>
                    <button type="submit" className="px-5 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934]">
                      Add authorized user
                    </button>
                  </form>

                  <div className="bg-white border border-[#DCE2DF] rounded-xl divide-y divide-[#E7ECEA]">
                    {admins.length === 0 ? (
                      <p className="p-6 text-sm text-[#525D59]">No additional staff admins added yet.</p>
                    ) : (
                      admins.map((adm) => (
                        <div key={adm.id} className="p-4 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#141918]">{adm.name}</p>
                            <p className="text-xs text-[#525D59] truncate">
                              {adm.email} · {adm.role} · <span className="font-mono">{adm.id}</span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeStaffAdmin(adm.id)}
                            className="text-xs font-medium text-[#B42318] hover:underline shrink-0"
                          >
                            Revoke
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </>
              ) : (
                <div className="bg-white border border-[#DCE2DF] rounded-xl p-6 text-sm text-[#525D59]">
                  Only the primary super admin ({PRIMARY_ADMIN_EMAIL}) can add or revoke staff accounts.
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
