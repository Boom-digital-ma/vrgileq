import Image from "next/image";
import Link from "next/link";
import type { SVGProps } from "react";
import { Phone, Mail, Instagram, Facebook, Twitter, ArrowRight, ShieldCheck, Heart } from "lucide-react";

function PinterestIcon({ size = 18, ...props }: SVGProps<SVGSVGElement> & { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
            <text x="12" y="17" textAnchor="middle" fill="currentColor" stroke="none" fontSize="18" fontWeight="700">P</text>
        </svg>
    );
}

const socialLinks = [
    { Icon: Instagram, href: "https://www.instagram.com/cannellapan/", label: "Instagram" },
    { Icon: Facebook, href: "https://www.facebook.com/cannella.pan/", label: "Facebook" },
    { Icon: Twitter, href: "https://x.com/LlcPan", label: "X" },
    { Icon: PinterestIcon, href: "https://fr.pinterest.com/amandamcgraw125/", label: "Pinterest" },
];

interface FooterProps {
  hideBanner?: boolean;
  minimal?: boolean;
}

export default function Footer({ hideBanner = false, minimal = false }: FooterProps) {
  if (minimal) {
    return (
      <footer className="border-t border-zinc-100 bg-white py-6 print:hidden">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-6 text-center md:flex-row md:text-left">
          <p className="text-[9px] font-bold uppercase tracking-widest text-zinc-400">
            © 2026 Virginia Liquidation
          </p>
          <nav className="flex items-center gap-4 text-[9px] font-bold uppercase tracking-widest">
            <Link href="/privacy" className="text-zinc-400 transition-colors hover:text-primary">Privacy</Link>
            <Link href="/terms" className="text-zinc-400 transition-colors hover:text-primary">Terms</Link>
            <Link href="/bid-terms" className="text-zinc-400 transition-colors hover:text-primary">Bid Terms</Link>
          </nav>
        </div>
      </footer>
    );
  }

  return (
    <footer className="print:hidden">
      {!hideBanner && (
        <>
      {/* SaaS Premium High-Contrast Banner */}
      <div className="bg-secondary text-white overflow-hidden relative">
        <div className="relative z-10 mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-6 py-8 md:flex-row md:py-9">
            <div className="flex flex-col items-center gap-4 text-center md:flex-row md:text-left">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10" suppressHydrationWarning>
                    <ShieldCheck size={28} className="text-primary" suppressHydrationWarning />
                </div>
                <div>
                    <h3 className="text-xl md:text-2xl font-bold font-display leading-snug tracking-tight">
                        Maryland&apos;s trusted <br className="hidden md:block"/> liquidation auction <span className="text-primary">partner.</span>
                    </h3>
                </div>
            </div>
            <Link 
                href="/how-it-works" 
                className="group flex items-center gap-3 rounded-2xl bg-white px-6 py-3 text-xs font-bold uppercase tracking-widest text-secondary shadow-xl shadow-black/20 transition-all hover:bg-primary hover:text-white"
                suppressHydrationWarning
            >
                How It Works <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" suppressHydrationWarning />
            </Link>
        </div>
        {/* Background Decoration */}
        <div className="absolute top-0 right-0 w-1/3 h-full bg-gradient-to-l from-primary/10 to-transparent pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 h-64 w-64 bg-primary/10 blur-[100px] rounded-full pointer-events-none" />
      </div>
        </>
      )}

      {/* Main Footer Links */}
      <div className="border-t border-zinc-200 bg-white py-12">
        <div className="mx-auto max-w-7xl px-6">
            <div className="grid grid-cols-1 gap-10 md:grid-cols-[1.5fr_1fr_1fr_1.2fr]">
                {/* Brand */}
                <div className="space-y-5">
                    <div className="relative h-10 w-48">
                        <Image
                            src="/images/logo-virginia-transparent.png"
                            alt="Virginia Liquidation"
                            fill
                            className="object-contain object-left opacity-95"
                            suppressHydrationWarning
                        />
                    </div>
                    <p className="text-sm font-normal leading-relaxed text-zinc-500 max-w-xs">
                        Maryland&apos;s premier marketplace for inspected Home Depot returns, appliances, and overstock liquidation.
                    </p>
                    <div className="flex gap-2.5">
                        {socialLinks.map(({ Icon, href, label }) => (
                            <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} className="p-2.5 bg-zinc-50 rounded-xl text-zinc-400 hover:text-primary hover:bg-primary/10 transition-all border border-zinc-200/70" suppressHydrationWarning>
                                <Icon size={17} suppressHydrationWarning />
                            </a>
                        ))}
                    </div>
                </div>

                {/* Navigation */}
                <div>
                    <h4 className="mb-4 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-900">Auction Guide</h4>
                    <nav className="flex flex-col gap-2.5 text-sm font-medium">
                        <Link href="/how-it-works" className="text-zinc-500 hover:text-primary transition-colors">How it works</Link>
                        <Link href="/pickup-information" className="text-zinc-500 hover:text-primary transition-colors">Local Pickup</Link>
                        <Link href="/blog" className="text-zinc-500 hover:text-primary transition-colors">Blog</Link>
                        <Link href="/contact" className="text-zinc-500 hover:text-primary transition-colors">Contact Us</Link>
                    </nav>
                </div>

                {/* Support */}
                <div>
                    <h4 className="mb-4 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-900">Company &amp; Legal</h4>
                    <nav className="flex flex-col gap-2.5 text-sm font-medium">
                        <Link href="/about" className="text-zinc-500 hover:text-primary transition-colors">Our Mission</Link>
                        <Link href="/engage" className="text-zinc-500 hover:text-primary transition-colors">Business Services</Link>
                        <Link href="/terms" className="text-zinc-500 hover:text-primary transition-colors">General Terms</Link>
                        <Link href="/bid-terms" className="text-zinc-500 hover:text-primary transition-colors">Bid Terms</Link>
                        <Link href="/privacy" className="text-zinc-500 hover:text-primary transition-colors">Privacy Policy</Link>
                    </nav>
                </div>

                {/* Contact */}
                <div>
                    <h4 className="mb-4 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-900">Customer Support</h4>
                    <div className="space-y-3.5">
                        <a href="tel:+17038691965" className="flex items-center gap-3.5 group">
                            <div className="bg-zinc-50 p-2.5 rounded-xl border border-zinc-200/70 group-hover:bg-primary/10 transition-all">
                                <Phone className="w-4 h-4 text-zinc-400 group-hover:text-primary transition-colors" />
                            </div>
                            <span className="text-sm font-semibold text-zinc-600 group-hover:text-primary transition-colors">+1 (703) 869-1965</span>
                        </a>
                        <a href="mailto:support@virginialiquidation.com" className="flex items-center gap-3.5 group">
                            <div className="bg-zinc-50 p-2.5 rounded-xl border border-zinc-200/70 group-hover:bg-primary/10 transition-all">
                                <Mail className="w-4 h-4 text-zinc-400 group-hover:text-primary transition-colors" />
                            </div>
                            <span className="text-sm font-semibold text-zinc-600 group-hover:text-primary transition-colors">support@virginialiquidation.com</span>
                        </a>
                    </div>
                </div>
            </div>

            {/* Bottom Bar */}
            <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-zinc-100 pt-5 md:flex-row">
                <div className="flex flex-col items-center gap-1.5 text-center md:flex-row md:gap-2.5 md:text-left">
                    <p className="text-xs font-medium text-zinc-400">
                        © 2026 Virginia Liquidation. Serving Maryland, DC &amp; Northern Virginia.
                    </p>
                    <span className="hidden text-zinc-200 md:inline">•</span>
                    <p className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400">
                        Made with <Heart size={12} className="fill-rose-500 text-rose-500 inline-block" aria-hidden="true" /> by{" "}
                        <a
                            href="https://boomstudio.ma/?utm_source=virginialiquidation&utm_medium=referral&utm_campaign=footer_credit"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-zinc-600 hover:text-primary transition-colors"
                        >
                            Boom Studio
                        </a>
                    </p>
                </div>
                <div className="flex items-center gap-2 bg-emerald-50 px-3.5 py-1.5 rounded-full border border-emerald-100">
                    <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                    <span className="text-[10px] font-bold uppercase text-emerald-700 tracking-wider">Live</span>
                </div>
            </div>
        </div>
      </div>
    </footer>
  );
}
