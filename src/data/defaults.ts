import { CatalogItem, OpticalService, StoreInfo } from '../types';

export const HERO_IMAGE = '/src/assets/images/hero_boutique_eyewear_1797617382026.jpg';
export const EYE_EXAM_IMAGE = '/src/assets/images/service_eye_exam_1797617383902.jpg';
export const CONTACT_LENS_IMAGE = '/src/assets/images/service_contact_lens_1797617381311.jpg';
export const TITANIUM_FRAME_IMAGE = '/src/assets/images/frame_titanium_round_1797617382053.jpg';
export const TORTOISE_FRAME_IMAGE = '/src/assets/images/frame_tortoise_acetate_1797617381636.jpg';
export const BLACK_SUN_IMAGE = '/src/assets/images/frame_matte_black_sun_1797617382447.jpg';

export const DEFAULT_STORE_INFO: StoreInfo = {
  name: 'Sunayana Optics',
  rating: 5.0,
  reviewCount: 26,
  address: 'Ground Floor, Vasanti Apartment, 465, near Daruwala Bridge, Somwar Peth, Pune, Maharashtra 411011',
  hoursLabel: 'Closed · Opens 10 AM Sat',
  phone: '',
  email: '',
  directionsUrl:
    'https://www.google.com/maps/search/?api=1&query=Sunayana+Optics+Ground+Floor+Vasanti+Apartment+465+near+Daruwala+Bridge+Somwar+Peth+Pune+Maharashtra+411011',
  isOpenNow: false,
  heroTagline: 'Precision vision care in the heart of Somwar Peth',
  heroSubtitle:
    'Personalised eyewear and contact lens prescriptions, custom frame fitting, repairs, and medical eye care under one roof near Daruwala Bridge.',
  upiId: '',
  gstin: '',
  weekdayHours: 'Mon – Sat · 10:00 AM – 8:30 PM',
  sundayHours: 'Sunday · By appointment / Closed',
};

export const DEFAULT_SERVICES: OpticalService[] = [
  {
    id: 'contact-lens-prescriptions',
    title: 'Contact lens prescriptions',
    category: 'prescriptions',
    durationMins: 30,
    feeInr: 400,
    summary:
      'Corneal measurement, trial lens fitting, and personalised care guidance for daily, monthly, and toric contact lenses.',
    displayOrder: 1,
    active: true,
  },
  {
    id: 'eyewear-prescriptions',
    title: 'Eyewear prescriptions',
    category: 'prescriptions',
    durationMins: 25,
    feeInr: 300,
    summary:
      'Comprehensive refraction testing for single-vision, bifocal, progressive, and computer-use prescription glasses.',
    displayOrder: 2,
    active: true,
  },
  {
    id: 'glasses-fitting',
    title: 'Glasses fitting',
    category: 'fitting',
    durationMins: 20,
    feeInr: 0,
    summary:
      'Precise pupillary distance alignment, bridge balance, and temple adjustment for effortless all-day comfort.',
    displayOrder: 3,
    active: true,
  },
  {
    id: 'glasses-repair',
    title: 'Glasses repair',
    category: 'repair',
    durationMins: 20,
    feeInr: 150,
    summary:
      'Nose pad replacement, screw tightening, hinge realignment, ultrasonic cleaning, and frame refurbishment.',
    displayOrder: 4,
    active: true,
  },
  {
    id: 'medical-eye-care',
    title: 'Medical eye care',
    category: 'medical',
    durationMins: 35,
    feeInr: 500,
    summary:
      'Thorough ocular health screening, eye strain evaluation, dry eye assessment, and timely specialist referral when needed.',
    displayOrder: 5,
    active: true,
  },
];

export const DEFAULT_CATALOG: CatalogItem[] = [
  {
    id: 'pune-titanium-round',
    name: 'Brushed Titanium Round',
    brand: 'Sunayana Signature',
    category: 'eyeglasses',
    frameMaterial: 'Japanese Titanium',
    priceInr: 4850,
    stock: 9,
    imageUrl: TITANIUM_FRAME_IMAGE,
    description:
      'Featherweight brushed gunmetal and muted gold titanium silhouette with silicone nose pads suited for full-day prescription wear.',
    featured: true,
  },
  {
    id: 'somwar-tortoise-acetate',
    name: 'Havana Rectangular Acetate',
    brand: 'Sunayana Signature',
    category: 'eyeglasses',
    frameMaterial: 'Cellulose Acetate',
    priceInr: 3600,
    stock: 12,
    imageUrl: TORTOISE_FRAME_IMAGE,
    description:
      'Beveled dark amber tortoiseshell frame with riveted five-barrel hinges, shaped to support high-index and progressive lenses.',
    featured: true,
  },
  {
    id: 'deccan-polarized-navigator',
    name: 'Matte Black Navigator',
    brand: 'Sunayana Sun',
    category: 'sunglasses',
    frameMaterial: 'Stainless Steel',
    priceInr: 3950,
    stock: 7,
    imageUrl: BLACK_SUN_IMAGE,
    description:
      'Double-bridge matte black steel sunglasses fitted with UV400 slate polarized lenses. Ready for prescription sun tinting.',
    featured: true,
  },
  {
    id: 'hydro-comfort-monthly',
    name: 'Silicone Hydrogel Monthly',
    brand: 'Clinical Care',
    category: 'contact-lenses',
    frameMaterial: 'Silicone Hydrogel (6 Pack)',
    priceInr: 1850,
    stock: 24,
    imageUrl: CONTACT_LENS_IMAGE,
    description:
      'High-oxygen monthly disposable contact lenses dispensed strictly against a verified contact lens prescription.',
    featured: false,
  },
];

export const TIME_SLOTS = [
  '10:00 AM',
  '11:00 AM',
  '12:00 PM',
  '02:30 PM',
  '04:00 PM',
  '05:30 PM',
  '07:00 PM',
];

export const SHOP_SUNWEAR_TALL = '/assets/aistudio/image_bb43ff41.png';
export const SHOP_SUNWEAR_WIDE = '/assets/aistudio/image_a6b05115.png';
export const SHOP_INTERIOR_WIDE = '/assets/aistudio/image_4084548d.png';
export const SHOP_FITTING_TALL = '/assets/aistudio/image_c9ede16c.png';

export const FEATURED_BRANDS = [
  'ZEISS',
  'Ray-Ban',
  'Oakley',
  'Vogue Eyewear',
  'Kodak Lens',
  'SCOTT',
];

export interface RealShopPhoto {
  src: string;
  caption: string;
  detail: string;
  orientation: 'portrait' | 'landscape';
}

export const REAL_SHOP_PHOTOS: RealShopPhoto[] = [
  {
    src: SHOP_SUNWEAR_TALL,
    caption: 'Sunwear & Brand Wall',
    detail: 'Ray-Ban, Kodak, SCOTT & Sunayana Optics box',
    orientation: 'portrait',
  },
  {
    src: SHOP_INTERIOR_WIDE,
    caption: 'Main Optical Gallery',
    detail: 'ZEISS, Vogue Eyewear & Oakley display bay',
    orientation: 'landscape',
  },
  {
    src: SHOP_SUNWEAR_WIDE,
    caption: 'Illuminated Sunglasses Shelf',
    detail: 'Polarized & tinted styles in store',
    orientation: 'landscape',
  },
  {
    src: SHOP_FITTING_TALL,
    caption: 'Fitting & Consultation Area',
    detail: 'Oakley alcove & prescription frame tray',
    orientation: 'portrait',
  },
];

export const GALLERY_ITEMS = [
  {
    src: HERO_IMAGE,
    caption: 'Sunayana Optics Showroom',
    detail: 'Vasanti Apartment, Somwar Peth',
  },
  {
    src: EYE_EXAM_IMAGE,
    caption: 'Digital Refraction Suite',
    detail: 'Eyewear & medical eye care',
  },
  {
    src: CONTACT_LENS_IMAGE,
    caption: 'Contact Lens & Fitting Bench',
    detail: 'Trial fitting & repairs',
  },
  {
    src: TITANIUM_FRAME_IMAGE,
    caption: 'Titanium Collection',
    detail: 'Precision lightweight frames',
  },
  {
    src: TORTOISE_FRAME_IMAGE,
    caption: 'Acetate Classics',
    detail: 'Hand-finished daily wear',
  },
  {
    src: BLACK_SUN_IMAGE,
    caption: 'Polarized Sunwear',
    detail: 'UV400 prescription-ready',
  },
];

export interface LensPackage {
  id: string;
  label: string;
  priceInr: number;
  detail: string;
}

export const LENS_PACKAGES: LensPackage[] = [
  {
    id: 'frames-only',
    label: 'Frames only',
    priceInr: 0,
    detail: 'Try in store or fit with your own lenses',
  },
  {
    id: 'single-vision-ar',
    label: 'Single Vision Anti-Glare',
    priceInr: 900,
    detail: 'Scratch-resistant UV400 everyday lenses',
  },
  {
    id: 'blue-cut',
    label: 'Blue-Cut Computer Lenses',
    priceInr: 1500,
    detail: 'Digital screen filter for office & study',
  },
  {
    id: 'progressive',
    label: 'Progressive Multifocal',
    priceInr: 3500,
    detail: 'Seamless distance, intermediate & reading',
  },
];

export const BUSINESS_FAQS = [
  {
    q: 'How do online payments work?',
    a: 'You can pay instantly via any UPI app (PhonePe, Google Pay, Paytm, BHIM) using our scannable QR code and enter your UTR reference for quick verification, or choose Pay at Store by cash, card, or UPI during pickup.',
  },
  {
    q: 'How long does it take to prepare prescription glasses?',
    a: 'Single-vision anti-glare and blue-cut glasses are typically ready within 24–48 hours. Custom progressive, high-index, or Zeiss/Kodak prescription orders take 3–5 working days.',
  },
  {
    q: 'Do you provide GST tax invoices?',
    a: 'Yes. Every order and confirmed consultation generates a GST-itemized printable tax invoice (12% eyewear GST) accessible anytime in your account and at the counter.',
  },
  {
    q: 'What is included with glasses fitting and repair?',
    a: 'In-store frame alignment, temple adjustments, and ultrasonic cleaning are complimentary for Sunayana Optics frames. Nose pad replacement, screws, and hinge repairs are completed promptly while you wait.',
  },
  {
    q: 'Can I bring an outside prescription?',
    a: 'Yes. Bring your valid eye prescription (recommended within the last 12 months), or book a fresh eyewear or contact lens prescription exam at our Somwar Peth clinic.',
  },
  {
    q: 'What is your return and warranty policy?',
    a: 'Branded frames and coated lenses carry their respective manufacturer warranty against peeling or manufacturing defects. Unused frames held under reservation can be exchanged during your in-store fitting.',
  },
];
