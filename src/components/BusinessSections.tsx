import { FormEvent, useState } from 'react';
import { User } from 'firebase/auth';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  Check,
  ChevronDown,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
} from 'lucide-react';
import { InquiryTopic, StoreInfo } from '../types';
import { BUSINESS_FAQS } from '../data/defaults';
import {
  buildWhatsAppUrl,
  db,
  handleFirestoreError,
  OperationType,
  PHONE_REGEX,
  sanitizeText,
} from '../lib/firebase';

interface BusinessSectionsProps {
  storeInfo: StoreInfo;
  user: User | null;
  onSignIn: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function BusinessSections({
  storeInfo,
  user,
  onSignIn,
  onToast,
}: BusinessSectionsProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [name, setName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState<InquiryTopic>('eye-exam');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const whatsappUrl = storeInfo.phone
    ? buildWhatsAppUrl(
        storeInfo.phone,
        `Hello ${storeInfo.name}, I would like help with eyewear or an eye exam.`
      )
    : '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!user) {
      await onSignIn();
      return;
    }

    const cleanName = sanitizeText(name || user.displayName || '', 100);
    const cleanPhone = sanitizeText(phone, 25);
    const cleanMessage = sanitizeText(message, 1000);

    if (cleanName.length < 2) {
      setError('Please enter your name.');
      return;
    }
    if (!PHONE_REGEX.test(cleanPhone)) {
      setError('Please enter a valid mobile number.');
      return;
    }
    if (cleanMessage.length < 5) {
      setError('Please enter a short message.');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'inquiries'), {
        customerUid: user.uid,
        name: cleanName,
        phone: cleanPhone,
        email: sanitizeText(user.email || '', 120),
        topic,
        message: cleanMessage,
        status: 'new',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setMessage('');
      setSubmitted(true);
      onToast('Inquiry received — our team will reply soon.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'inquiries');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* FAQ & POLICIES */}
      <section id="faq" className="bg-[#FAFBF9] border-t border-[#DCE2DF]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 lg:py-20">
          <div className="grid lg:grid-cols-[0.8fr_1.2fr] gap-10 lg:gap-14 items-start">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141918] mb-3">
                Frequently asked questions
              </h2>
              <p className="text-sm text-[#525D59] leading-relaxed max-w-[42ch]">
                Clear answers about UPI & store payments, GST invoices, lens preparation timelines, outside prescriptions, and frame warranty.
              </p>
            </div>

            <div className="divide-y divide-[#DCE2DF] border-y border-[#DCE2DF]">
              {BUSINESS_FAQS.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={faq.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left"
                    >
                      <span className="text-sm sm:text-base font-medium text-[#141918]">
                        {faq.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#525D59] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-5 text-sm text-[#525D59] leading-relaxed max-w-[65ch]">
                        {faq.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* CONTACT, HOURS & CALLBACK FORM */}
      <section id="contact" className="bg-white border-t border-[#DCE2DF]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 lg:py-20">
          <div className="grid lg:grid-cols-[0.95fr_1.05fr] gap-10 lg:gap-14 items-start">
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141918] mb-3">
                  Visit or contact our store
                </h2>
                <p className="text-sm text-[#525D59] leading-relaxed max-w-[46ch]">
                  Need a prescription check, frame recommendation, or urgent glasses repair? Send a message or visit us near Daruwala Bridge.
                </p>
              </div>

              <div className="space-y-4 text-sm text-[#141918] pt-2 border-t border-[#E7ECEA]">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#0F4C46] mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium">Store address</p>
                    <p className="text-[#525D59] mt-0.5 leading-relaxed">{storeInfo.address}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#0F4C46] mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium">Opening hours</p>
                    <p className="text-[#525D59] mt-0.5">
                      {storeInfo.weekdayHours || 'Mon – Sat · 10:00 AM – 8:30 PM'}
                    </p>
                    <p className="text-[#6B7672]">
                      {storeInfo.sundayHours || 'Sunday · By appointment / Closed'}
                    </p>
                  </div>
                </div>
                {storeInfo.phone && (
                  <div className="flex items-start gap-3">
                    <Phone className="w-4 h-4 text-[#0F4C46] mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium">Phone & WhatsApp</p>
                      <p className="font-mono text-[#525D59] tabular-nums mt-0.5">
                        {storeInfo.phone}
                      </p>
                    </div>
                  </div>
                )}
                {storeInfo.email && (
                  <div className="flex items-start gap-3">
                    <Mail className="w-4 h-4 text-[#0F4C46] mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium">Email</p>
                      <p className="text-[#525D59] mt-0.5">{storeInfo.email}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href={storeInfo.directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#C9D2CE] text-[#141918] rounded-lg hover:bg-[#F1F3F2] transition-colors"
                >
                  <Navigation className="w-4 h-4 text-[#0F4C46]" />
                  <span>Open in Maps</span>
                </a>
                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp store</span>
                  </a>
                )}
              </div>
            </div>

            {/* Callback / Inquiry Form */}
            <form
              onSubmit={handleSubmit}
              className="bg-[#FAFBF9] border border-[#DCE2DF] rounded-2xl p-6 sm:p-8 space-y-4"
            >
              <div>
                <h3 className="text-lg font-semibold text-[#141918]">Send an inquiry</h3>
                <p className="text-xs text-[#525D59] mt-0.5">
                  Ask about frame availability, lens quotes, prescriptions, or callbacks.
                </p>
              </div>

              {submitted ? (
                <div className="py-8 text-center space-y-3">
                  <div className="w-10 h-10 rounded-full bg-[#E6F2F0] text-[#0F4C46] inline-flex items-center justify-center">
                    <Check className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-medium text-[#141918]">
                    Your message has been sent to Sunayana Optics.
                  </p>
                  <p className="text-xs text-[#525D59]">
                    You can track our response inside your account.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="text-xs font-medium text-[#0F4C46] hover:underline"
                  >
                    Send another message
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="inq-name" className="block text-xs font-medium text-[#141918] mb-1">
                        Your name
                      </label>
                      <input
                        id="inq-name"
                        type="text"
                        required
                        maxLength={100}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={user?.displayName || 'Full name'}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C9D2CE] rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="inq-phone" className="block text-xs font-medium text-[#141918] mb-1">
                        Mobile number
                      </label>
                      <input
                        id="inq-phone"
                        type="tel"
                        required
                        maxLength={25}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98220 00000"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C9D2CE] rounded-lg font-mono tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="inq-topic" className="block text-xs font-medium text-[#141918] mb-1">
                      Topic
                    </label>
                    <select
                      id="inq-topic"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value as InquiryTopic)}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C9D2CE] rounded-lg"
                    >
                      <option value="eye-exam">Eye exam / Prescription</option>
                      <option value="eyewear">Eyewear & frame stock</option>
                      <option value="contact-lenses">Contact lenses</option>
                      <option value="repair">Glasses repair / fitting</option>
                      <option value="billing">Payment / GST invoice</option>
                      <option value="general">General inquiry</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="inq-message" className="block text-xs font-medium text-[#141918] mb-1">
                      Message
                    </label>
                    <textarea
                      id="inq-message"
                      rows={3}
                      required
                      minLength={5}
                      maxLength={1000}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="How can our optician team help you?"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C9D2CE] rounded-lg resize-none"
                    />
                  </div>

                  {error && (
                    <p className="text-xs text-[#B42318]">{error}</p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto px-6 py-2.5 text-sm font-medium bg-[#0F4C46] text-white rounded-lg hover:bg-[#0B3934] disabled:opacity-60 transition-colors"
                  >
                    {user
                      ? submitting
                        ? 'Sending...'
                        : 'Send inquiry'
                      : 'Sign in with Google & send'}
                  </button>
                </>
              )}
            </form>
          </div>
        </div>
      </section>
    </>
  );
}
