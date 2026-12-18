import { ShieldCheck, Users, Globe2, Building2, Zap, ArrowRight } from "lucide-react";
import Link from "next/link";

export default function AboutPage() {
  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary">
      {/* Page Header (White) */}
      <section className="relative overflow-hidden border-b border-zinc-200/70 bg-white py-12 md:py-14">
        <div className="relative z-10 mx-auto max-w-7xl px-6 text-center">
            <div className="mb-3 flex items-center justify-center gap-2.5">
                <div className="h-[1px] w-7 bg-primary" />
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Trusted Local Partner</span>
                <div className="h-[1px] w-7 bg-primary" />
            </div>
            <h1 className="mb-3 text-4xl font-bold leading-tight tracking-tight text-secondary font-display md:text-5xl">
                Serving the <span className="text-primary">DMV.</span>
            </h1>
            <p className="max-w-xl mx-auto text-zinc-500 text-base md:text-lg leading-relaxed">
                Virginia Liquidation was built to give Maryland, DC, and Northern Virginia buyers a simpler, more transparent liquidation experience.
            </p>
        </div>
        <div className="absolute -bottom-24 -left-24 h-64 w-64 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
      </section>

      {/* Main Content (Soft Gray) */}
      <section className="bg-zinc-50 py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-6 space-y-6">
            {/* Our Mission */}
            <div className="flex flex-col items-start gap-8 rounded-3xl border border-zinc-200/80 bg-white p-7 shadow-sm md:p-10 lg:flex-row lg:items-center">
                <div className="lg:w-1/3">
                    <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-white shadow-md shadow-primary/15">
                        <ShieldCheck size={24} />
                    </div>
                    <h2 className="text-3xl md:text-4xl font-bold text-secondary font-display leading-tight tracking-tight">
                        Our <span className="text-primary">Mission.</span>
                    </h2>
                </div>
                <div className="space-y-4 lg:w-2/3 text-sm md:text-base leading-relaxed text-zinc-600">
                    <p className="text-base md:text-lg font-semibold text-secondary">
                        Our mission is simple: make liquidation buying easier, more transparent, and more affordable for everyone.
                    </p>
                    <p>
                        We help homeowners, resellers, and contractors save significantly compared to retail prices while giving quality products a second life — reducing waste and supporting a more sustainable marketplace.
                    </p>
                    <p>
                        Transparency is the backbone of everything we do. Every item is clearly listed, accurately described, and photographed before you bid, with organized local pickup in Beltsville, MD.
                    </p>
                    <div className="border-t border-zinc-100 pt-4">
                        <Link href="/#events" className="inline-flex items-center gap-2 text-sm font-bold text-primary transition-colors hover:text-secondary">
                            Browse active auctions and bid with zero surprises <ArrowRight size={15} />
                        </Link>
                    </div>
                </div>
            </div>

            {/* Advantage & Team Split Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* The Advantage */}
                <div className="group relative flex h-full flex-col justify-between overflow-hidden rounded-3xl bg-secondary p-7 text-white md:p-9">
                    <div className="relative z-10">
                        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/10 text-primary">
                            <Zap size={22} />
                        </div>
                        <h3 className="mb-3 text-2xl font-bold tracking-tight font-display">The Technology Advantage</h3>
                        <p className="mb-6 text-sm md:text-base leading-relaxed text-white/75">
                            Our platform provides instant real-time bidding, automatic proxy max-bids, consolidated event invoicing, QR-verified pickup passes, and secure Stripe-backed payments.
                        </p>
                    </div>
                    <div className="relative z-10 flex items-center gap-3 text-primary text-[10px] font-bold uppercase tracking-[0.25em]">
                        <div className="h-[1px] w-6 bg-primary rounded-full" />
                        <span>Real-Time Auction Engine</span>
                    </div>
                    <div className="absolute -bottom-24 -right-24 h-48 w-48 bg-primary/10 blur-[80px] rounded-full pointer-events-none" />
                </div>

                {/* Dedicated Team */}
                <div className="flex h-full flex-col rounded-3xl border border-zinc-200/80 bg-white p-7 shadow-sm md:p-9">
                    <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
                        <Users size={22} />
                    </div>
                    <h3 className="mb-2 text-2xl font-bold leading-snug tracking-tight text-secondary font-display">
                        Supporting You Every Step
                    </h3>
                    <p className="text-sm text-zinc-500 mb-5">
                        Our team is here before, during, and after every auction event.
                    </p>

                    <div className="space-y-2.5 mb-auto">
                        {[
                            { label: "Before", desc: "We inspect, photograph, and list every lot with clear details." },
                            { label: "During", desc: "Real-time bidding with responsive support whenever you need help." },
                            { label: "After", desc: "Consolidated billing and fast, scheduled pickup in Beltsville." },
                            { label: "Post-Pickup", desc: "48-hour fair resolution policy if an item is misdescribed." },
                        ].map((item, idx) => (
                            <div key={idx} className="flex items-start gap-3 rounded-xl border border-zinc-200/70 bg-zinc-50/70 px-3.5 py-2.5 text-sm">
                                <span className="text-xs font-bold uppercase tracking-wider text-primary min-w-[88px] pt-0.5">{item.label}</span>
                                <span className="text-zinc-600 leading-relaxed">{item.desc}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Location Strip */}
            <div className="flex flex-col items-center justify-center gap-6 rounded-2xl border border-zinc-200/80 bg-white px-6 py-5 shadow-sm md:flex-row md:gap-12">
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 bg-zinc-50 rounded-xl border border-zinc-200/70 flex items-center justify-center text-primary">
                        <Globe2 size={18} />
                    </div>
                    <div>
                        <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Warehouse</div>
                        <div className="text-sm font-bold text-secondary">Beltsville, MD</div>
                    </div>
                </div>
                <div className="h-[1px] w-16 bg-zinc-200 hidden md:block" />
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 bg-zinc-50 rounded-xl border border-zinc-200/70 flex items-center justify-center text-primary">
                        <Building2 size={18} />
                    </div>
                    <div>
                        <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Service Area</div>
                        <div className="text-sm font-bold text-secondary">Maryland, DC &amp; Northern Virginia</div>
                    </div>
                </div>
            </div>
        </div>
      </section>
    </div>
  );
}
