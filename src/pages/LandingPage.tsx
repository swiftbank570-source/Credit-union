import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, Menu, X } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  DEFAULT_LANDING_CONTENT,
  sanitizeImageUrl,
} from '../lib/constants';
import type { LandingContent } from '../lib/types';
import { BrandLogo } from '../components/BrandLogo';

export function LandingPage() {
  const [content, setContent] = useState<LandingContent>(DEFAULT_LANDING_CONTENT);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenu, setMobileMenu] = useState(false);

  useEffect(() => {
    let active = true;
    getDoc(doc(db, 'settings', 'landing'))
      .then((snap) => {
        if (active && snap.exists()) {
          setContent({
            ...DEFAULT_LANDING_CONTENT,
            ...(snap.data() as Partial<LandingContent>),
          });
        }
      })
      .catch(() => {
        // use default landing copy silently
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (content.faviconUrl) {
      const link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
      const safe = sanitizeImageUrl(content.faviconUrl);
      if (link && safe) link.href = safe;
    }
  }, [content.faviconUrl]);

  const heroSrc = sanitizeImageUrl(content.heroImageUrl) || DEFAULT_LANDING_CONTENT.heroImageUrl;
  const aboutSrc = sanitizeImageUrl(content.aboutImageUrl) || DEFAULT_LANDING_CONTENT.aboutImageUrl;
  const cardsSrc = sanitizeImageUrl(content.cardsImageUrl) || DEFAULT_LANDING_CONTENT.cardsImageUrl;

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#171A18] overflow-x-clip">
      {/* Strict 3-zone Top Bar */}
      <header className="sticky top-0 z-40 bg-[#F7F5F0]/95 backdrop-blur border-b border-[#E3DFD6]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 h-16 sm:h-20 flex items-center justify-between gap-4 sm:gap-8">
          <Link to="/" className="shrink-0">
            <BrandLogo logoUrl={content.logoUrl} brandName={content.brandName} />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#3E4540]">
            <a href="#services" className="hover:text-[#102C20] transition-colors whitespace-nowrap shrink-0">Services</a>
            <a href="#about" className="hover:text-[#102C20] transition-colors whitespace-nowrap shrink-0">About</a>
            <a href="#cards" className="hover:text-[#102C20] transition-colors whitespace-nowrap shrink-0">Cards</a>
            <a href="#faq" className="hover:text-[#102C20] transition-colors whitespace-nowrap shrink-0">FAQs</a>
            <a href="#contact" className="hover:text-[#102C20] transition-colors whitespace-nowrap shrink-0">Contact</a>
          </nav>

          <div className="hidden md:flex items-center shrink-0">
            <Link
              to="/login"
              className="px-5 py-2.5 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#163C2C] transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenu((v) => !v)}
            aria-label="Toggle navigation"
            className="md:hidden p-2 rounded-lg text-[#102C20] hover:bg-[#ECE8DF]"
          >
            {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenu && (
          <div className="md:hidden border-t border-[#E3DFD6] bg-[#FCFBF8] px-5 py-4 space-y-3">
            <a href="#services" onClick={() => setMobileMenu(false)} className="block text-sm font-medium text-[#171A18]">Services</a>
            <a href="#about" onClick={() => setMobileMenu(false)} className="block text-sm font-medium text-[#171A18]">About</a>
            <a href="#cards" onClick={() => setMobileMenu(false)} className="block text-sm font-medium text-[#171A18]">Cards</a>
            <a href="#faq" onClick={() => setMobileMenu(false)} className="block text-sm font-medium text-[#171A18]">FAQs</a>
            <a href="#contact" onClick={() => setMobileMenu(false)} className="block text-sm font-medium text-[#171A18]">Contact</a>
            <div className="pt-2 flex gap-3">
              <Link to="/login" className="flex-1 text-center py-2.5 text-sm font-medium border border-[#102C20] text-[#102C20] rounded-lg">
                Sign In
              </Link>
              <Link to="/signup" className="flex-1 text-center py-2.5 text-sm font-medium bg-[#102C20] text-[#FCFBF8] rounded-lg">
                Open Account
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Hero Split */}
      <section className="max-w-[1280px] mx-auto px-5 sm:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#666E68] mb-5">
              Zurich · Frankfurt · 23 Supported Countries
            </p>
            <h1 className="font-editorial text-[clamp(2.5rem,4.6vw,4.1rem)] leading-[1.06] text-[#102C20] tracking-[-0.01em]">
              {content.heroHeading}
            </h1>
            <p className="mt-6 text-base text-[#3E4540] leading-[1.7] max-w-[54ch]">
              {content.heroDescription}
            </p>
            <div className="mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4">
              <Link
                to="/signup"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] transition-colors whitespace-nowrap"
              >
                Open an Account
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center px-5 py-3 text-sm font-medium text-[#102C20] border border-[#CEC8BC] rounded-lg hover:bg-[#ECE8DF] transition-colors whitespace-nowrap"
              >
                Member Login
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[320px] lg:min-h-[460px] rounded-2xl overflow-hidden bg-[#102C20]">
              <img
                src={heroSrc}
                alt="CREDIT UNION Zurich banking salon"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width factual strip */}
        <div className="mt-12 sm:mt-14 pt-8 border-t border-[#DED9CE] grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
          <div className="min-w-0">
            <p className="text-xs text-[#666E68]">Primary Jurisdictions</p>
            <p className="mt-1 font-editorial text-lg sm:text-2xl text-[#102C20]">CH &amp; DE</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-[#666E68]">Account Currencies</p>
            <p className="mt-1 font-editorial text-lg sm:text-2xl text-[#102C20] break-words">CHF · EUR · USD · GBP</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-[#666E68]">Supported Countries</p>
            <p className="mt-1 font-editorial text-lg sm:text-2xl tabular-nums text-[#102C20]">23 Markets</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-[#666E68]">Card Networks</p>
            <p className="mt-1 font-editorial text-lg sm:text-2xl text-[#102C20] break-words">Visa · MC · Amex</p>
          </div>
        </div>
      </section>

      {/* Services Section */}
      <section id="services" className="bg-[#FCFBF8] border-y border-[#E3DFD6] py-20 lg:py-24">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8">
          <div className="max-w-2xl mb-14">
            <p className="text-xs font-medium text-[#177B57] mb-3">Banking Services</p>
            <h2 className="font-editorial text-[clamp(2rem,3.4vw,3rem)] leading-[1.12] text-[#102C20]">
              Structured accounts, disciplined settlement, and transparent verification
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-10">
            {content.services.map((service, idx) => (
              <div
                key={`${service.title}-${idx}`}
                className="pt-6 border-t border-[#DED9CE]"
              >
                <h3 className="text-lg font-semibold text-[#102C20]">{service.title}</h3>
                <p className="mt-2.5 text-sm text-[#3E4540] leading-[1.7] max-w-[58ch]">
                  {service.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="max-w-[1280px] mx-auto px-5 sm:px-8 py-20 lg:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 order-2 lg:order-1">
            <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#102C20]">
              <img
                src={aboutSrc}
                alt="European financial district architecture"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-6 order-1 lg:order-2">
            <p className="text-xs font-medium text-[#177B57] mb-3">About CREDIT UNION</p>
            <h2 className="font-editorial text-[clamp(2rem,3.2vw,2.85rem)] leading-[1.12] text-[#102C20]">
              {content.aboutHeading}
            </h2>
            <p className="mt-5 text-[15px] text-[#3E4540] leading-[1.75]">
              {content.aboutBody}
            </p>
            <p className="mt-4 text-sm text-[#666E68] leading-[1.7]">
              Switzerland accounts initialize in CHF and Germany accounts initialize in EUR by default, with full support for Austria, France, Italy, Netherlands, Belgium, Luxembourg, Ireland, Spain, Portugal, United Kingdom, Denmark, Sweden, Norway, Finland, Poland, Czech Republic, Greece, Nigeria, USA, Canada, and Australia.
            </p>
          </div>
        </div>
      </section>

      {/* Cards Showcase */}
      <section id="cards" className="bg-[#102C20] text-[#FCFBF8] py-20 lg:py-24">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5">
            <p className="text-xs font-medium text-[#DFC996] mb-3">Virtual Cards</p>
            <h2 className="font-editorial text-[clamp(2rem,3.2vw,2.9rem)] leading-[1.1] text-[#FCFBF8]">
              Standard, Gold, and Platinum cards tailored to your currency
            </h2>
            <p className="mt-5 text-sm text-[#C8D3CC] leading-[1.75]">
              Apply directly from your account dashboard for Visa, Mastercard, or American Express virtual cards. Set custom daily spending limits and billing addresses, inspect approved cards with a smooth 3D flip, and monitor status changes in real time.
            </p>
            <div className="mt-8">
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C6A664] text-[#111412] text-sm font-medium rounded-lg hover:bg-[#DFC996] transition-colors"
              >
                Apply After Registration
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
          <div className="lg:col-span-7">
            <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#0B1F17]">
              <img
                src={cardsSrc}
                alt="CREDIT UNION metal card tiers in forest green, gold, and charcoal"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="max-w-[920px] mx-auto px-5 sm:px-8 py-20 lg:py-24">
        <div className="mb-12">
          <p className="text-xs font-medium text-[#177B57] mb-3">Frequently Asked Questions</p>
          <h2 className="font-editorial text-[clamp(1.9rem,3vw,2.6rem)] text-[#102C20]">
            Clear answers before you open an account
          </h2>
        </div>

        <div className="divide-y divide-[#DED9CE] border-y border-[#DED9CE]">
          {content.faqs.map((faq, idx) => {
            const open = openFaq === idx;
            return (
              <div key={idx}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? null : idx)}
                  className="w-full py-5 flex items-center justify-between gap-6 text-left"
                >
                  <span className="text-[15px] font-medium text-[#102C20]">{faq.question}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#666E68] shrink-0 transition-transform duration-200 ${
                      open ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {open && (
                  <p className="pb-5 text-sm text-[#3E4540] leading-[1.7] max-w-[68ch]">
                    {faq.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Contact & Privacy */}
      <section id="contact" className="bg-[#FCFBF8] border-t border-[#E3DFD6] py-16">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 grid grid-cols-1 md:grid-cols-3 gap-10">
          <div>
            <h3 className="text-sm font-semibold text-[#102C20] mb-3">Contact Desk</h3>
            <p className="text-sm text-[#3E4540]">{content.contactEmail}</p>
            <p className="text-sm text-[#3E4540] mt-1 tabular-nums">{content.contactPhone}</p>
            <p className="text-xs text-[#666E68] mt-2 leading-relaxed">{content.contactAddress}</p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#102C20] mb-3">Privacy &amp; Controls</h3>
            <p className="text-xs text-[#3E4540] leading-[1.7]">{content.privacyPolicy}</p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#102C20] mb-3">Portal Access</h3>
            <div className="space-y-2 text-sm">
              <Link to="/signup" className="block text-[#177B57] hover:underline">Register Account</Link>
              <Link to="/login" className="block text-[#102C20] hover:underline">Member Sign In</Link>
              <Link to="/admin/login" className="block text-[#666E68] hover:text-[#102C20]">Administrator Login</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-[#111412] text-[#A8B0AA] py-8">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <BrandLogo logoUrl={content.logoUrl} brandName={content.brandName} tone="light" size="sm" />
          <p className="text-xs leading-relaxed max-w-xl">{content.footerText}</p>
        </div>
      </footer>
    </div>
  );
}
