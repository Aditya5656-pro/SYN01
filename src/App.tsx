import { FormEvent, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  Bookmark,
  Check,
  Clock,
  MapPin,
  Navigation,
  Phone,
  Share2,
  ShoppingBag,
  Star,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  AppView,
  BagLine,
  CatalogCategory,
  CatalogItem,
  OpticalService,
  OrderReservation,
  ReviewItem,
  StoreInfo,
} from './types';
import {
  DEFAULT_CATALOG,
  DEFAULT_SERVICES,
  DEFAULT_STORE_INFO,
  EYE_EXAM_IMAGE,
  FEATURED_BRANDS,
  HERO_IMAGE,
  REAL_SHOP_PHOTOS,
} from './data/defaults';
import {
  auth,
  db,
  formatInr,
  googleProvider,
  handleFirestoreError,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
  sanitizeText,
  testConnection,
} from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { SafeImage } from './components/SafeImage';
import { BookingModal } from './components/BookingModal';
import { BagDrawer } from './components/BagDrawer';
import { AccountView } from './components/AccountView';
import { AdminPanel } from './components/AdminPanel';
import { BusinessSections } from './components/BusinessSections';
import { InvoiceModal } from './components/InvoiceModal';

const SAVED_KEY = 'sunayana_saved_store';
const BAG_KEY = 'sunayana_bag_v1';

function SunayanaApp() {
  const [view, setView] = useState<AppView>('home');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isStaffDocAdmin, setIsStaffDocAdmin] = useState(false);

  const [storeInfo, setStoreInfo] = useState<StoreInfo>(DEFAULT_STORE_INFO);
  const [catalog, setCatalog] = useState<CatalogItem[]>(DEFAULT_CATALOG);
  const [services, setServices] = useState<OpticalService[]>(DEFAULT_SERVICES);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [catalogIsSeeded, setCatalogIsSeeded] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<'all' | CatalogCategory>('all');
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingServiceId, setBookingServiceId] = useState<string | undefined>(undefined);
  const [bagOpen, setBagOpen] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<OrderReservation | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<{
    src: string;
    caption: string;
    detail?: string;
    compact?: boolean;
  } | null>(null);

  const [savedStore, setSavedStore] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SAVED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [toast, setToast] = useState('');

  const [bag, setBag] = useState<BagLine[]>(() => {
    try {
      const raw = localStorage.getItem(BAG_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Review submission form
  const [reviewOpen, setReviewOpen] = useState(false);
  const [revRating, setRevRating] = useState(5);
  const [revService, setRevService] = useState(DEFAULT_SERVICES[0].title);
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revSuccess, setRevSuccess] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3000);
  };

  useEffect(() => {
    try {
      localStorage.setItem(BAG_KEY, JSON.stringify(bag));
    } catch {
      // ignore storage errors
    }
  }, [bag]);

  // Startup connection validation & Auth state
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && nextUser.emailVerified && nextUser.email !== PRIMARY_ADMIN_EMAIL) {
        try {
          const staffSnap = await getDoc(doc(db, 'admins', nextUser.uid));
          setIsStaffDocAdmin(staffSnap.exists());
        } catch {
          setIsStaffDocAdmin(false);
        }
      } else {
        setIsStaffDocAdmin(false);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Public live listeners (storeInfo, catalog, services, approved reviews)
  useEffect(() => {
    const unsubInfo = onSnapshot(
      doc(db, 'storeInfo', 'main'),
      (snap) => {
        if (snap.exists()) {
          setStoreInfo(snap.data() as StoreInfo);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'storeInfo/main')
    );

    const unsubCatalog = onSnapshot(
      query(collection(db, 'catalog'), limit(50)),
      (snap) => {
        if (!snap.empty) {
          setCatalogIsSeeded(true);
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CatalogItem, 'id'>) }));
          setCatalog(list);
        } else {
          setCatalogIsSeeded(false);
          setCatalog(DEFAULT_CATALOG);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'catalog')
    );

    const unsubServices = onSnapshot(
      query(collection(db, 'services'), limit(30)),
      (snap) => {
        if (!snap.empty) {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OpticalService, 'id'>) }));
          list.sort((a, b) => (a.displayOrder ?? 99) - (b.displayOrder ?? 99));
          setServices(list);
        } else {
          setServices(DEFAULT_SERVICES);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'services')
    );

    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), where('approved', '==', true), limit(30)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReviewItem, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setReviews(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
    );

    return () => {
      unsubInfo();
      unsubCatalog();
      unsubServices();
      unsubReviews();
    };
  }, []);

  const isPrimaryAdmin = Boolean(
    user && user.emailVerified && user.email === PRIMARY_ADMIN_EMAIL
  );
  const isAdmin = isPrimaryAdmin || isStaffDocAdmin;

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in successfully.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('Could not complete Google sign-in.');
      }
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast('Signed out.');
    if (view === 'account') setView('home');
  };

  const handleNavigate = (targetView: AppView, sectionId?: string) => {
    setView(targetView);
    if (targetView === 'home' && sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openBooking = (serviceId?: string) => {
    setBookingServiceId(serviceId);
    setBookingOpen(true);
  };

  const addToBag = (item: CatalogItem) => {
    setBag((prev) => {
      const existing = prev.find((l) => l.item.id === item.id);
      if (existing) {
        return prev.map((l) => (l.item.id === item.id ? { ...l, qty: Math.min(10, l.qty + 1) } : l));
      }
      return [...prev, { item, qty: 1 }];
    });
    setBagOpen(true);
  };

  const updateBagQty = (id: string, delta: number) => {
    setBag((prev) =>
      prev
        .map((line) => (line.item.id === id ? { ...line, qty: line.qty + delta } : line))
        .filter((line) => line.qty > 0)
    );
  };

  const removeFromBag = (id: string) => {
    setBag((prev) => prev.filter((line) => line.item.id !== id));
  };

  const handleSaveStore = () => {
    const next = !savedStore;
    setSavedStore(next);
    try {
      localStorage.setItem(SAVED_KEY, String(next));
    } catch {
      // ignore
    }
    showToast(next ? 'Saved Sunayana Optics to your list.' : 'Removed from saved list.');
  };

  const handleShare = async () => {
    const shareText = `${storeInfo.name} — ${storeInfo.rating.toFixed(1)}★ (${storeInfo.reviewCount}) · ${storeInfo.address}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: storeInfo.name, text: shareText, url: window.location.href });
      } else {
        await navigator.clipboard.writeText(`${shareText} — ${window.location.href}`);
        showToast('Store details copied to clipboard.');
      }
    } catch {
      showToast('Share link ready.');
    }
  };

  const handleCall = () => {
    if (storeInfo.phone) {
      window.location.href = `tel:${storeInfo.phone.replace(/[^0-9+]/g, '')}`;
    } else {
      showToast('Phone number not configured yet — update it in Admin → Store Settings.');
    }
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      await handleSignIn();
      return;
    }
    const comment = sanitizeText(revComment, 800);
    if (comment.length < 5) return;

    setRevSubmitting(true);
    try {
      await addDoc(collection(db, 'reviews'), {
        authorUid: user.uid,
        authorName: sanitizeText(user.displayName || 'Verified Visitor', 80),
        rating: Math.max(1, Math.min(5, revRating)),
        serviceUsed: sanitizeText(revService, 80),
        comment,
        approved: false,
        adminReply: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRevComment('');
      setRevSuccess(true);
      showToast('Review submitted for approval.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reviews');
    } finally {
      setRevSubmitting(false);
    }
  };

  const filteredCatalog = useMemo(() => {
    if (categoryFilter === 'all') return catalog;
    return catalog.filter((item) => item.category === categoryFilter);
  }, [catalog, categoryFilter]);

  const bagCount = bag.reduce((sum, l) => sum + l.qty, 0);
  const activeServices = services.filter((s) => s.active);

  const handleViewInvoice = (order: OrderReservation) => {
    setBagOpen(false);
    setInvoiceOrder(order);
  };

  return (
    <>
      <div className={`min-h-screen flex flex-col bg-[#FAFBF9] text-[#141918] ${invoiceOrder ? 'no-print' : ''}`}>
        <Header
          view={view}
          onNavigate={handleNavigate}
          onBookExam={() => openBooking()}
          isAdmin={isAdmin}
        />

        {view === 'admin' ? (
          <AdminPanel
            user={user}
            isAdmin={isAdmin}
            isPrimaryAdmin={isPrimaryAdmin}
            authReady={authReady}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onBack={() => handleNavigate('home', 'overview')}
            storeInfo={storeInfo}
            catalog={catalog}
            services={services}
            catalogIsSeeded={catalogIsSeeded}
            onViewInvoice={handleViewInvoice}
          />
        ) : view === 'account' ? (
          <AccountView
            user={user}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onBack={() => handleNavigate('home', 'overview')}
            onBookExam={() => openBooking()}
            onViewInvoice={handleViewInvoice}
          />
        ) : (
        <main className="flex-1">
          {/* HERO / OVERVIEW */}
          <section id="overview" className="border-b border-[#DCE2DF] bg-[#FAFBF9]">
            <div className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
              <div className="grid lg:grid-cols-[1.05fr_1fr] gap-8 lg:gap-12 items-stretch">
                <div className="flex flex-col justify-center">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#525D59] mb-4">
                    <span className="inline-flex items-center gap-1 text-[#9A6B22] font-mono tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-[#9A6B22]" />
                      {storeInfo.rating.toFixed(1)}
                    </span>
                    <span className="tabular-nums">({storeInfo.reviewCount} reviews)</span>
                    <span aria-hidden="true">·</span>
                    <span>Optician</span>
                    <span aria-hidden="true">·</span>
                    <span>Somwar Peth, Pune</span>
                  </div>

                  <h1 className="font-display text-[clamp(2.25rem,4vw,3.6rem)] font-semibold leading-[1.08] tracking-[-0.02em] text-[#141918] mb-5">
                    {storeInfo.heroTagline}
                  </h1>

                  <p className="text-base text-[#525D59] leading-[1.65] max-w-[54ch] mb-7">
                    {storeInfo.heroSubtitle}
                  </p>

                  <div className="space-y-2.5 text-sm text-[#141918] mb-8">
                    <p className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-[#0F4C46] mt-0.5 shrink-0" />
                      <span>{storeInfo.address}</span>
                    </p>
                    <p className="flex items-center gap-2.5">
                      <Clock className="w-4 h-4 text-[#0F4C46] shrink-0" />
                      <span>
                        {storeInfo.isOpenNow ? 'Open now · Visit us today' : storeInfo.hoursLabel}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openBooking()}
                      className="px-6 py-3 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] transition-colors whitespace-nowrap"
                    >
                      Book eye exam
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigate('home', 'eyewear')}
                      className="px-6 py-3 text-sm font-medium border border-[#C9D2CE] text-[#141918] rounded-lg hover:bg-[#F1F3F2] transition-colors whitespace-nowrap"
                    >
                      Browse frames
                    </button>
                    {bagCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setBagOpen(true)}
                        className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium text-[#0F4C46] hover:bg-[#E6F2F0] rounded-lg transition-colors whitespace-nowrap tabular-nums"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        Bag ({bagCount})
                      </button>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl overflow-hidden bg-[#EAEFED] min-h-[300px] lg:min-h-[440px]">
                  <SafeImage
                    src={HERO_IMAGE}
                    alt="Sunayana Optics showroom displaying titanium and tortoiseshell frames"
                    className="w-full h-full object-cover"
                    fallbackLabel="Sunayana Optics Showroom"
                  />
                </div>
              </div>

              {/* Google Business quick actions row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-10 pt-8 border-t border-[#E1E7E4]">
                <a
                  href={storeInfo.directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium bg-white border border-[#DCE2DF] rounded-xl text-[#141918] hover:bg-[#F1F3F2] transition-colors"
                >
                  <Navigation className="w-4 h-4 text-[#0F4C46]" />
                  <span>Directions</span>
                </a>
                <button
                  type="button"
                  onClick={handleSaveStore}
                  className="flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium bg-white border border-[#DCE2DF] rounded-xl text-[#141918] hover:bg-[#F1F3F2] transition-colors"
                >
                  <Bookmark
                    className={`w-4 h-4 ${savedStore ? 'fill-[#0F4C46] text-[#0F4C46]' : 'text-[#0F4C46]'}`}
                  />
                  <span>{savedStore ? 'Saved' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium bg-white border border-[#DCE2DF] rounded-xl text-[#141918] hover:bg-[#F1F3F2] transition-colors"
                >
                  <Share2 className="w-4 h-4 text-[#0F4C46]" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={handleCall}
                  className="flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium bg-white border border-[#DCE2DF] rounded-xl text-[#141918] hover:bg-[#F1F3F2] transition-colors"
                >
                  <Phone className="w-4 h-4 text-[#0F4C46]" />
                  <span>{storeInfo.phone ? 'Call store' : 'Call'}</span>
                </button>
              </div>

              {/* Verified in-store optical & eyewear brands strip */}
              <div className="mt-8 pt-6 border-t border-[#E1E7E4] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <span className="text-xs font-medium text-[#6B7672] whitespace-nowrap shrink-0">
                  Brands available in store
                </span>
                <div className="flex flex-wrap items-center gap-x-7 gap-y-2 text-sm font-display font-semibold tracking-tight text-[#2D3835]">
                  {FEATURED_BRANDS.map((brand) => (
                    <span key={brand} className="whitespace-nowrap">
                      {brand}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* EYEWEAR COLLECTION */}
          <section id="eyewear" className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 lg:py-20">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141918]">
                  Eyewear collection
                </h2>
                <p className="text-sm text-[#525D59] mt-2 max-w-[52ch]">
                  Reserve frames online to try them on in Somwar Peth with custom lens fitting and prescription verification.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#EEF1F0] rounded-lg overflow-x-auto self-start md:self-auto">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'eyeglasses', label: 'Eyeglasses' },
                    { id: 'sunglasses', label: 'Sunglasses' },
                    { id: 'contact-lenses', label: 'Contact lenses' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      categoryFilter === cat.id
                        ? 'bg-white text-[#141918] shadow-xs'
                        : 'text-[#525D59] hover:text-[#141918]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {filteredCatalog.map((item) => (
                <article
                  key={item.id}
                  className="bg-white border border-[#DCE2DF] rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="aspect-[4/3] bg-[#F1F3F2] overflow-hidden">
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-full object-cover"
                      fallbackLabel={item.name}
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col">
                    <p className="text-xs text-[#6B7672] mb-1">
                      {item.brand} · {item.frameMaterial || item.category}
                    </p>
                    <h3 className="text-base font-semibold text-[#141918] leading-snug">
                      {item.name}
                    </h3>
                    <p className="text-xs text-[#525D59] leading-relaxed mt-2 flex-1">
                      {item.description}
                    </p>
                    <div className="flex items-center justify-between gap-3 pt-4 mt-4 border-t border-[#EDF1EF]">
                      <span className="text-sm font-mono font-semibold text-[#141918] tabular-nums">
                        {formatInr(item.priceInr)}
                      </span>
                      <button
                        type="button"
                        disabled={item.stock <= 0}
                        onClick={() => addToBag(item)}
                        className="px-3.5 py-2 text-xs font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] disabled:opacity-40 transition-colors whitespace-nowrap"
                      >
                        {item.stock > 0 ? 'Reserve' : 'Out of stock'}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* SERVICES */}
          <section id="services" className="bg-white border-y border-[#DCE2DF]">
            <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 lg:py-20">
              <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-10 lg:gap-16 items-start">
                <div>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141918] mb-3">
                    Optical & medical eye care services
                  </h2>
                  <p className="text-sm text-[#525D59] leading-relaxed mb-7 max-w-[46ch]">
                    Every consultation is handled calmly in our Somwar Peth fitting suite — from precise contact lens prescriptions to quick frame repairs.
                  </p>
                  <div className="rounded-xl overflow-hidden aspect-[4/3] bg-[#F1F3F2]">
                    <SafeImage
                      src={EYE_EXAM_IMAGE}
                      alt="Modern optometry refraction suite inside Sunayana Optics"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>

                <div className="divide-y divide-[#E1E7E4] border-y border-[#E1E7E4]">
                  {activeServices.map((svc, idx) => (
                    <div
                      key={svc.id}
                      className="py-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                    >
                      <div className="space-y-1.5 max-w-lg">
                        <p className="text-xs font-mono text-[#6B7672] tabular-nums">
                          {String(idx + 1).padStart(2, '0')} · {svc.durationMins} mins ·{' '}
                          {svc.feeInr === 0 ? 'Complimentary' : formatInr(svc.feeInr)}
                        </p>
                        <h3 className="text-lg font-semibold text-[#141918]">{svc.title}</h3>
                        <p className="text-sm text-[#525D59] leading-relaxed">{svc.summary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openBooking(svc.id)}
                        className="px-4 py-2 text-xs font-medium border border-[#C9D2CE] text-[#141918] rounded-lg hover:bg-[#0F4C46] hover:text-white hover:border-[#0F4C46] transition-colors whitespace-nowrap shrink-0 self-start"
                      >
                        Book slot
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* REAL STORE PHOTOS GALLERY */}
          <section id="photos" className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 lg:py-20">
            <div className="grid lg:grid-cols-[0.85fr_1.15fr] gap-10 lg:gap-14 items-center">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141918] mb-3">
                  Inside Sunayana Optics
                </h2>
                <p className="text-sm text-[#525D59] leading-relaxed max-w-[44ch] mb-6">
                  Step into our bright, well-lit optical gallery near Daruwala Bridge in Somwar Peth — featuring illuminated frame walls, a dedicated fitting alcove, and prescription lens displays from Zeiss, Kodak, Ray-Ban, Oakley, Vogue Eyewear, and Scott.
                </p>

                <dl className="divide-y divide-[#E1E7E4] border-y border-[#E1E7E4] text-sm mb-6">
                  <div className="py-3 flex justify-between gap-4">
                    <dt className="text-[#525D59]">Showroom</dt>
                    <dd className="font-medium text-[#141918] text-right">Ground Floor, Vasanti Apartment</dd>
                  </div>
                  <div className="py-3 flex justify-between gap-4">
                    <dt className="text-[#525D59]">Landmark</dt>
                    <dd className="font-medium text-[#141918] text-right">Near Daruwala Bridge, 411011</dd>
                  </div>
                  <div className="py-3 flex justify-between gap-4">
                    <dt className="text-[#525D59]">In-store rating</dt>
                    <dd className="font-mono font-semibold text-[#9A6B22] tabular-nums">
                      {storeInfo.rating.toFixed(1)} ({storeInfo.reviewCount})
                    </dd>
                  </div>
                </dl>

                <a
                  href={storeInfo.directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#0F4C46] hover:underline"
                >
                  <Navigation className="w-4 h-4" />
                  <span>Get directions to the shop</span>
                </a>
              </div>

              {/* Balanced mat-framed mosaic proportioned cleanly to the real shop photos' native sizes */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-[680px] lg:ml-auto w-full items-stretch">
                {/* Portrait 1 */}
                <button
                  type="button"
                  onClick={() =>
                    setLightboxSrc({
                      src: REAL_SHOP_PHOTOS[0].src,
                      caption: REAL_SHOP_PHOTOS[0].caption,
                      detail: REAL_SHOP_PHOTOS[0].detail,
                      compact: true,
                    })
                  }
                  className="group bg-white p-2 border border-[#DCE2DF] rounded-xl text-left flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="flex-1 aspect-[229/383] sm:aspect-auto rounded-lg overflow-hidden bg-[#ECEFED]">
                    <SafeImage
                      src={REAL_SHOP_PHOTOS[0].src}
                      alt={REAL_SHOP_PHOTOS[0].caption}
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                  <div className="pt-2.5 px-1 pb-0.5">
                    <p className="text-xs font-semibold text-[#141918] truncate">
                      {REAL_SHOP_PHOTOS[0].caption}
                    </p>
                    <p className="text-[11px] text-[#6B7672] truncate">
                      {REAL_SHOP_PHOTOS[0].detail}
                    </p>
                  </div>
                </button>

                {/* Two stacked Landscape photos */}
                <div className="flex flex-col gap-4 justify-between">
                  {[REAL_SHOP_PHOTOS[1], REAL_SHOP_PHOTOS[2]].map((photo) => (
                    <button
                      key={photo.src}
                      type="button"
                      onClick={() =>
                        setLightboxSrc({
                          src: photo.src,
                          caption: photo.caption,
                          detail: photo.detail,
                          compact: true,
                        })
                      }
                      className="group bg-white p-2 border border-[#DCE2DF] rounded-xl text-left transition-transform duration-200 hover:-translate-y-0.5"
                    >
                      <div className="aspect-[229/164] rounded-lg overflow-hidden bg-[#ECEFED]">
                        <SafeImage
                          src={photo.src}
                          alt={photo.caption}
                          className="w-full h-full object-cover object-center"
                        />
                      </div>
                      <div className="pt-2.5 px-1 pb-0.5">
                        <p className="text-xs font-semibold text-[#141918] truncate">
                          {photo.caption}
                        </p>
                        <p className="text-[11px] text-[#6B7672] truncate">
                          {photo.detail}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Portrait 2 */}
                <button
                  type="button"
                  onClick={() =>
                    setLightboxSrc({
                      src: REAL_SHOP_PHOTOS[3].src,
                      caption: REAL_SHOP_PHOTOS[3].caption,
                      detail: REAL_SHOP_PHOTOS[3].detail,
                      compact: true,
                    })
                  }
                  className="group bg-white p-2 border border-[#DCE2DF] rounded-xl text-left flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="flex-1 aspect-[229/383] sm:aspect-auto rounded-lg overflow-hidden bg-[#ECEFED]">
                    <SafeImage
                      src={REAL_SHOP_PHOTOS[3].src}
                      alt={REAL_SHOP_PHOTOS[3].caption}
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                  <div className="pt-2.5 px-1 pb-0.5">
                    <p className="text-xs font-semibold text-[#141918] truncate">
                      {REAL_SHOP_PHOTOS[3].caption}
                    </p>
                    <p className="text-[11px] text-[#6B7672] truncate">
                      {REAL_SHOP_PHOTOS[3].detail}
                    </p>
                  </div>
                </button>
              </div>
            </div>
          </section>

          {/* REVIEWS */}
          <section id="reviews" className="bg-white border-t border-[#DCE2DF]">
            <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 lg:py-20">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E1E7E4]">
                <div>
                  <div className="flex items-center gap-2 text-sm text-[#9A6B22] mb-2">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} className="w-4 h-4 fill-[#9A6B22] text-[#9A6B22]" />
                      ))}
                    </div>
                    <span className="font-mono font-semibold tabular-nums">
                      {storeInfo.rating.toFixed(1)}
                    </span>
                    <span className="text-[#525D59] tabular-nums">
                      based on {storeInfo.reviewCount} reviews
                    </span>
                  </div>
                  <h2 className="font-display text-3xl font-semibold text-[#141918]">
                    Customer reviews
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRevSuccess(false);
                    setReviewOpen((p) => !p);
                  }}
                  className="px-5 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] whitespace-nowrap self-start sm:self-auto"
                >
                  Write a review
                </button>
              </div>

              {reviewOpen && (
                <form
                  onSubmit={handleReviewSubmit}
                  className="my-8 bg-[#FAFBF9] border border-[#DCE2DF] rounded-xl p-6 max-w-2xl space-y-4"
                >
                  {revSuccess ? (
                    <div className="flex items-center gap-2 text-sm text-[#0F4C46]">
                      <Check className="w-4 h-4" />
                      <span>Thank you! Your review has been sent for store approval.</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-[#141918]">Share your visit experience</p>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setRevRating(star)}
                              aria-label={`Rate ${star} stars`}
                              className="p-1"
                            >
                              <Star
                                className={`w-5 h-5 ${
                                  star <= revRating
                                    ? 'fill-[#9A6B22] text-[#9A6B22]'
                                    : 'text-[#C9D2CE]'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                      <select
                        value={revService}
                        onChange={(e) => setRevService(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C9D2CE] rounded-lg"
                      >
                        {activeServices.map((s) => (
                          <option key={s.id} value={s.title}>
                            {s.title}
                          </option>
                        ))}
                      </select>
                      <textarea
                        required
                        minLength={5}
                        maxLength={800}
                        rows={3}
                        value={revComment}
                        onChange={(e) => setRevComment(e.target.value)}
                        placeholder="Describe your eye checkup, frame fitting, or service..."
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C9D2CE] rounded-lg resize-none"
                      />
                      <div className="flex items-center gap-3">
                        <button
                          type="submit"
                          disabled={revSubmitting}
                          className="px-5 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] disabled:opacity-60"
                        >
                          {user
                            ? revSubmitting
                              ? 'Submitting...'
                              : 'Submit review'
                            : 'Sign in with Google & submit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setReviewOpen(false)}
                          className="text-sm text-[#525D59] hover:text-[#141918]"
                        >
                          Cancel
                        </button>
                      </div>
                    </>
                  )}
                </form>
              )}

              {reviews.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm text-[#525D59]">
                    Rated <span className="font-mono font-semibold text-[#141918] tabular-nums">{storeInfo.rating.toFixed(1)}</span> from{' '}
                    <span className="font-mono tabular-nums">{storeInfo.reviewCount}</span> verified visits. Be the first to post a review directly on our website.
                  </p>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 pt-8">
                  {reviews.map((rev) => (
                    <article
                      key={rev.id}
                      className="bg-[#FAFBF9] border border-[#DCE2DF] rounded-xl p-6 flex flex-col"
                    >
                      <div className="flex items-center justify-between text-xs text-[#525D59] mb-3">
                        <span className="font-mono text-[#9A6B22] tabular-nums">
                          {rev.rating.toFixed(1)} / 5.0
                        </span>
                        <span>{rev.serviceUsed}</span>
                      </div>
                      <p className="text-sm text-[#141918] leading-relaxed flex-1">
                        {rev.comment}
                      </p>
                      <p className="text-xs font-medium text-[#525D59] mt-4">{rev.authorName}</p>
                      {rev.adminReply && (
                        <p className="text-xs text-[#0F4C46] mt-3 pt-3 border-t border-[#E1E7E4]">
                          Sunayana Optics: {rev.adminReply}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>

          <BusinessSections
            storeInfo={storeInfo}
            user={user}
            onSignIn={handleSignIn}
            onToast={showToast}
          />
        </main>
      )}

      {/* Footer */}
      {view !== 'admin' && (
        <footer className="bg-[#141918] text-[#E5EAE8] border-t border-[#242C2A]">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-12 grid md:grid-cols-3 gap-8">
            <div>
              <p className="font-display text-xl font-semibold text-white">Sunayana Optics</p>
              <p className="text-sm text-[#B7C1BD] mt-2 leading-relaxed max-w-xs">
                {storeInfo.address}
              </p>
              <p className="text-xs text-[#98A49F] mt-2">{storeInfo.hoursLabel}</p>
            </div>
            <div className="space-y-2 text-sm">
              <p className="font-medium text-white mb-2">Services</p>
              {activeServices.slice(0, 5).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => openBooking(s.id)}
                  className="block text-[#B7C1BD] hover:text-white transition-colors text-left"
                >
                  {s.title}
                </button>
              ))}
            </div>
            <div className="space-y-2.5 text-sm">
              <p className="font-medium text-white mb-2">Account & Store</p>
              <button
                type="button"
                onClick={() => handleNavigate('account')}
                className="flex items-center gap-2 text-[#B7C1BD] hover:text-white"
              >
                <UserIcon className="w-4 h-4" />
                <span>{user ? 'My bookings & reservations' : 'Customer sign in'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('admin')}
                className="block text-[#B7C1BD] hover:text-white text-left"
              >
                Staff & Admin panel
              </button>
              <button
                type="button"
                onClick={() => setBagOpen(true)}
                className="block text-[#B7C1BD] hover:text-white text-left tabular-nums"
              >
                Reservation bag ({bagCount})
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('home', 'faq')}
                className="block text-[#B7C1BD] hover:text-white text-left"
              >
                FAQ & store policies
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('home', 'contact')}
                className="block text-[#B7C1BD] hover:text-white text-left"
              >
                Hours & inquiries
              </button>
              <a
                href={storeInfo.directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-[#B7C1BD] hover:text-white"
              >
                Get Google Maps directions
              </a>
            </div>
          </div>
          <div className="border-t border-[#242C2A]">
            <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-4 flex flex-col sm:flex-row justify-between gap-2 text-xs text-[#98A49F]">
              <span>© {new Date().getFullYear()} Sunayana Optics, Pune.</span>
              <span>Vasanti Apartment, 465 · Somwar Peth · 411011</span>
            </div>
          </div>
        </footer>
      )}

      {/* Lightbox */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxSrc(null)}
        >
          <div
            className={`${lightboxSrc.compact ? 'max-w-sm' : 'max-w-3xl'} w-full bg-white rounded-2xl p-3 border border-[#DCE2DF]`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1 pb-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#141918] truncate">{lightboxSrc.caption}</p>
                {lightboxSrc.detail && (
                  <p className="text-xs text-[#525D59] truncate">{lightboxSrc.detail}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxSrc(null)}
                className="w-8 h-8 rounded-lg text-[#525D59] inline-flex items-center justify-center hover:bg-[#F1F3F2] shrink-0"
                aria-label="Close photo preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-[#F1F3F2] flex items-center justify-center">
              <SafeImage
                src={lightboxSrc.src}
                alt={lightboxSrc.caption}
                className={`${lightboxSrc.compact ? 'w-full max-h-[60vh]' : 'w-full max-h-[75vh]'} object-contain`}
              />
            </div>
          </div>
        </div>
      )}

      <BookingModal
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
        services={services}
        storeInfo={storeInfo}
        initialServiceId={bookingServiceId}
        user={user}
        onSignIn={handleSignIn}
        onBooked={() => showToast('Appointment request saved.')}
      />

      <BagDrawer
        open={bagOpen}
        onClose={() => setBagOpen(false)}
        bag={bag}
        storeInfo={storeInfo}
        onUpdateQty={updateBagQty}
        onRemove={removeFromBag}
        onClear={() => setBag([])}
        user={user}
        onSignIn={handleSignIn}
        onViewInvoice={handleViewInvoice}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-[#141918] text-white text-sm rounded-lg shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}
      </div>

      <InvoiceModal
        order={invoiceOrder}
        storeInfo={storeInfo}
        onClose={() => setInvoiceOrder(null)}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SunayanaApp />
    </ErrorBoundary>
  );
}
