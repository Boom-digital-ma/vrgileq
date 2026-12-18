import { Gavel, CreditCard, Truck, Search, ShieldCheck, HelpCircle, ArrowRight, CheckCircle2, MessageSquare } from "lucide-react";
import Link from "next/link";

export default function BuyersPage() {
  const steps = [
    {
      title: "Inspection",
      icon: Search,
      desc: "Every item is photographed and described individually prior to auction close. Review all photos and notes carefully before placing your bid."
    },
    {
      title: "Registration",
      icon: CheckCircle2,
      desc: "Create a free account and save a payment card. A small refundable authorization hold may be required per auction event."
    },
    {
      title: "Bidding",
      icon: Gavel,
      desc: "Place bids in real time or set your Maximum Bid (Proxy). Our system automatically bids in minimum increments up to your limit."
    },
    {
      title: "Closing",
      icon: ShieldCheck,
      desc: "Lots close on a staggered schedule. Any last-minute bid automatically extends the timer so every bidder has a fair chance."
    },
    {
      title: "Payment",
      icon: CreditCard,
      desc: "Consolidated invoices are issued after the event closes. Payments are processed securely via Stripe using your saved card."
    },
    {
      title: "Local Pickup",
      icon: Truck,
      desc: "Schedule your pickup window online and bring your QR Gate Pass to our Beltsville, MD warehouse for fast loading."
    }
  ];

  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary">
      {/* Page Header */}
      <section className="relative overflow-hidden border-b border-zinc-200 bg-white py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-6 relative z-10 text-center">
          <div className="mb-4 flex items-center justify-center gap-3">
            <div className="h-[1px] w-10 bg-primary" />
            <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-primary">Rules &amp; Guidelines</span>
            <div className="h-[1px] w-10 bg-primary" />
          </div>
          <h1 className="mb-4 text-4xl font-bold leading-tight tracking-tight text-secondary font-display md:text-6xl">
            Buyer&apos;s <span className="text-primary">Guide.</span>
          </h1>
          <p className="mx-auto max-w-2xl text-zinc-500 text-base md:text-lg leading-relaxed">
            Everything you need to know about participating in Virginia Liquidation&apos;s online auctions — from registration to pickup.
          </p>
        </div>
        <div className="absolute -bottom-24 -left-24 h-96 w-96 bg-primary/5 blur-[120px] rounded-full pointer-events-none" />
      </section>

      {/* Steps Grid */}
      <section className="py-14">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {steps.map((step, i) => (
              <div
                key={i}
                className="group flex flex-col rounded-3xl border border-zinc-200/80 bg-white p-7 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg hover:shadow-secondary/5"
              >
                <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-100 bg-zinc-50 text-primary transition-all group-hover:border-primary/20 group-hover:bg-primary/10">
                  <step.icon size={22} strokeWidth={1.75} />
                </div>
                <div className="mb-2.5 flex items-center gap-2.5">
                  <span className="text-xs font-bold text-primary tabular-nums">0{i + 1}</span>
                  <h3 className="text-xl font-bold text-secondary font-display">{step.title}</h3>
                </div>
                <p className="text-zinc-600 text-sm leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Referral / Seller CTA Banner */}
      <section className="pb-14">
        <div className="mx-auto max-w-7xl px-6">
          <div className="relative overflow-hidden rounded-3xl bg-secondary p-8 text-white shadow-xl shadow-secondary/15 md:p-10">
            <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.5fr_1fr]">
              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.25em] text-primary">
                  Partner &amp; Referral Program
                </p>
                <h2 className="mb-4 text-3xl font-bold leading-tight tracking-tight font-display md:text-4xl">
                  Have surplus inventory or a <span className="text-primary">liquidation lead</span>?
                </h2>
                <p className="mb-6 max-w-xl text-sm md:text-base text-white/75 leading-relaxed">
                  Virginia Liquidation partners with retailers, distributors, and referral agents for streamlined auction placements and inventory recovery.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link
                    href="/contact"
                    className="group inline-flex items-center gap-2.5 rounded-xl bg-primary px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-primary/20 transition-all hover:bg-white hover:text-secondary"
                  >
                    Contact Our Team <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
                  </Link>
                  <Link
                    href="/sellers"
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-white transition-all hover:bg-white/20"
                  >
                    Business Services
                  </Link>
                </div>
              </div>
              <div className="hidden lg:flex justify-center">
                <div className="h-44 w-44 rounded-full border border-white/10 flex items-center justify-center p-4 relative">
                  <div className="absolute inset-0 border-2 border-dashed border-primary/35 rounded-full animate-[spin_20s_linear_infinite]" />
                  <MessageSquare size={52} className="text-primary" />
                </div>
              </div>
            </div>
            <div className="absolute top-0 right-0 w-1/3 h-full bg-gradient-to-l from-primary/10 to-transparent pointer-events-none" />
          </div>
        </div>
      </section>

      {/* Support Link Section */}
      <section className="border-t border-zinc-200 bg-white py-14">
        <div className="mx-auto max-w-3xl px-6 text-center">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-primary">
            <HelpCircle size={22} />
          </div>
          <h2 className="mb-3 text-3xl font-bold text-secondary font-display">Need Further Assistance?</h2>
          <p className="mb-6 text-sm md:text-base text-zinc-500 leading-relaxed">
            Our support team is available Monday through Friday to help with bidding registration, invoices, or pickup scheduling.
          </p>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary border-b-2 border-primary pb-1 hover:text-secondary hover:border-secondary transition-colors"
          >
            Contact Support →
          </Link>
        </div>
      </section>
    </div>
  );
}
