import { Timestamp } from 'firebase/firestore';

export type CatalogCategory = 'eyeglasses' | 'sunglasses' | 'contact-lenses' | 'reading';
export type ServiceCategory = 'prescriptions' | 'fitting' | 'repair' | 'medical';
export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';
export type OrderStatus = 'reserved' | 'ready' | 'completed' | 'cancelled';
export type PaymentMethod = 'upi' | 'pay_at_store';
export type LedgerPaymentMethod = 'upi' | 'cash' | 'card' | 'netbanking';
export type PaymentState = 'unpaid' | 'verification_pending' | 'paid' | 'refunded';
export type LedgerStatus = 'pending' | 'verified' | 'failed' | 'refunded';
export type InquiryTopic = 'eye-exam' | 'eyewear' | 'contact-lenses' | 'repair' | 'billing' | 'general';
export type InquiryStatus = 'new' | 'contacted' | 'resolved';
export type AdminRole = 'super_admin' | 'staff';

export interface StoreInfo {
  name: string;
  rating: number;
  reviewCount: number;
  address: string;
  hoursLabel: string;
  phone: string;
  email: string;
  directionsUrl: string;
  isOpenNow: boolean;
  heroTagline: string;
  heroSubtitle: string;
  upiId?: string;
  gstin?: string;
  weekdayHours?: string;
  sundayHours?: string;
  updatedAt?: Timestamp;
}

export interface CatalogItem {
  id: string;
  name: string;
  brand: string;
  category: CatalogCategory;
  frameMaterial: string;
  priceInr: number;
  stock: number;
  imageUrl: string;
  description: string;
  featured: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OpticalService {
  id: string;
  title: string;
  category: ServiceCategory;
  durationMins: number;
  feeInr: number;
  summary: string;
  displayOrder: number;
  active: boolean;
  updatedAt?: Timestamp;
}

export interface ReviewItem {
  id: string;
  authorUid: string;
  authorName: string;
  rating: number;
  serviceUsed: string;
  comment: string;
  approved: boolean;
  adminReply: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Appointment {
  id: string;
  customerUid: string;
  customerName: string;
  phone: string;
  email: string;
  serviceId: string;
  serviceTitle: string;
  preferredDate: string;
  preferredSlot: string;
  notes: string;
  status: AppointmentStatus;
  feeInr?: number;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentState;
  paymentRef?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OrderReservation {
  id: string;
  customerUid: string;
  customerName: string;
  phone: string;
  itemsSummary: string;
  totalInr: number;
  itemCount: number;
  status: OrderStatus;
  notes: string;
  subtotalInr?: number;
  gstInr?: number;
  lensPackage?: string;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentState;
  paymentRef?: string;
  invoiceNumber?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PaymentRecord {
  id: string;
  referenceType: 'order' | 'appointment' | 'walk_in';
  referenceId: string;
  customerUid: string;
  customerName: string;
  phone: string;
  amountInr: number;
  method: LedgerPaymentMethod;
  utrRef: string;
  status: LedgerStatus;
  invoiceNumber: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Inquiry {
  id: string;
  customerUid: string;
  name: string;
  phone: string;
  email: string;
  topic: InquiryTopic;
  message: string;
  status: InquiryStatus;
  adminNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PrescriptionRecord {
  id: string;
  patientName: string;
  phone: string;
  odSphere: string;
  odCylinder: string;
  odAxis: string;
  osSphere: string;
  osCylinder: string;
  osAxis: string;
  pdMm: string;
  lensType: string;
  notes: string;
  examDate: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  addedAt?: Timestamp;
}

export interface BagLine {
  item: CatalogItem;
  qty: number;
}

export type AppView = 'home' | 'account' | 'admin';
