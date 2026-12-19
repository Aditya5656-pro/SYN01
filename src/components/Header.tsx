import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AppView } from '../types';

interface HeaderProps {
  view: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
  onBookExam: () => void;
  isAdmin: boolean;
}

export function Header({ view, onNavigate, onBookExam }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems: { label: string; view: AppView; sectionId?: string }[] = [
    { label: 'Overview', view: 'home', sectionId: 'overview' },
    { label: 'Eyewear', view: 'home', sectionId: 'eyewear' },
    { label: 'Services', view: 'home', sectionId: 'services' },
    { label: 'Reviews', view: 'home', sectionId: 'reviews' },
    { label: 'Admin', view: 'admin' },
  ];

  const handleLink = (item: { view: AppView; sectionId?: string }) => {
    setMenuOpen(false);
    onNavigate(item.view, item.sectionId);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAFBF9]/95 backdrop-blur-sm border-b border-[#DCE2DF]">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => handleLink({ view: 'home', sectionId: 'overview' })}
          className="font-display text-xl font-semibold tracking-tight text-[#141918] whitespace-nowrap shrink-0 hover:text-[#0F4C46] transition-colors"
        >
          Sunayana Optics
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#525D59]" aria-label="Primary">
          {navItems.map((item) => {
            const isActive = item.view === 'admin' && view === 'admin';
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleLink(item)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  isActive
                    ? 'border-[#0F4C46] text-[#141918]'
                    : 'border-transparent hover:text-[#141918] hover:border-[#C2CBC7]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onBookExam}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-white bg-[#0F4C46] rounded-lg hover:bg-[#0B3934] transition-colors whitespace-nowrap shrink-0"
          >
            Book Exam
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#DCE2DF] text-[#141918] hover:bg-[#F1F3F2] transition-colors"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="md:hidden border-t border-[#DCE2DF] bg-white px-5 py-4">
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleLink(item)}
                className="text-left px-3 py-3 text-sm font-medium text-[#141918] rounded-lg hover:bg-[#F1F3F2] transition-colors"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onBookExam();
              }}
              className="mt-2 px-4 py-3 text-sm font-medium text-white bg-[#0F4C46] rounded-lg hover:bg-[#0B3934] transition-colors"
            >
              Book Exam
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
