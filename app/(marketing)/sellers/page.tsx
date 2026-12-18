import { ClipboardCheck, FileSignature, Tags, Globe, MousePointer2, Megaphone, Search, Timer, CreditCard, Truck, FileSpreadsheet, DollarSign, ArrowRight, BarChart3, ShieldCheck } from "lucide-react";
import Link from "next/link";

export default function SellersPage() {
  const steps = [
    { title: "Evaluation", icon: ClipboardCheck, desc: "Review of your inventory or equipment to prepare a tailored liquidation plan." },
    { title: "Engagement", icon: FileSignature, desc: "Clear agreement outlining the sale timeline, commission structure, and scope." },
    { title: "Identification", icon: Tags, desc: "Item-by-item inventory intake, sorting, and condition documentation." },
    { title: "Web Posting", icon: Globe, desc: "Lots are photographed, cataloged, and published online within 1–3 days." },
    { title: "Online Preview", icon: MousePointer2, desc: "Searchable public catalog ready for buyer preview and watchlist saves." },
    { title: "Marketing", icon: Megaphone, desc: "Targeted outreach via email campaigns, social media, and local DMV buyers." },
    { title: "Catalog Support", icon: Search, desc: "Detailed descriptions and responsive buyer Q&A before closing." },
    { title: "Event Closing", icon: Timer, desc: "Staggered lot closing with automatic anti-sniping time extensions." },
    { title: "Processing", icon: CreditCard, desc: "Automated consolidated invoicing and Stripe payment settlement." },
    { title: "Removal", icon: Truck, desc: "Scheduled QR-verified buyer pickup windows at our Beltsville facility." },
    { title: "Reconciliation", icon: FileSpreadsheet, desc: "Complete post-event report covering hammer volume, sales, and payout." },
    { title: "Settlement", icon: DollarSign, desc: "Fast net proceeds disbursement once the event closes and settles." }
  ];

  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary">
      {/* Page Header (White) */}
      <section className="relative overflow-hidden border-b border-zinc-200/70 bg-white py-12 md:py-14">
        <div className="mx-auto max-w-7xl px-6 relative z-10 text-center">
            <div className="mb-3 flex items-center justify-center gap-2.5">
                <div className="h-[1px] w-7 bg-primary" />
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Seller Services</span>
                <div className="h-[1px] w-7 bg-primary" />
            </div>
            <h1 className="mb-3 text-4xl font-bold leading-tight tracking-tight text-secondary font-display md:text-5xl">
                Sell Surplus <span className="text-primary">With Us.</span>
            </h1>
            <p className="max-w-2xl mx-auto text-zinc-500 text-base md:text-lg leading-relaxed">
                A structured 12-step liquidation workflow designed to maximize recovery on your surplus inventory and equipment.
            </p>
        </div>
        <div className="absolute -top-24 -right-24 h-72 w-72 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
      </section>

      {/* The 12-Step Process Grid (Soft Gray) */}
      <section className="bg-zinc-50 py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-6 space-y-10">
            <div className="flex items-center gap-4 border-b border-zinc-200/80 pb-5">
                <div className="bg-primary/10 p-2.5 rounded-xl text-primary">
                    <BarChart3 size={22} />
                </div>
                <div>
                    <h2 className="text-2xl md:text-3xl font-bold leading-tight tracking-tight text-secondary font-display">The 12-Step Process</h2>
                    <p className="text-xs font-medium text-zinc-500">End-to-end liquidation management from intake to payout</p>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {steps.map((step, i) => (
                    <div key={i} className="group flex h-full flex-col rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm transition-all duration-300 hover:border-primary/25 hover:shadow-md">
                        <div className="mb-4 flex items-center justify-between">
                            <div className="h-10 w-10 bg-zinc-50 rounded-xl flex items-center justify-center text-zinc-500 group-hover:bg-primary/10 group-hover:text-primary transition-all border border-zinc-200/70">
                                <step.icon size={20} strokeWidth={1.75} />
                            </div>
                            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-secondary text-[10px] font-bold font-mono text-white tabular-nums">
                              {String(i + 1).padStart(2, '0')}
                            </span>
                        </div>
                        <h3 className="text-base font-bold text-secondary font-display mb-1.5 leading-snug">{step.title}</h3>
                        <p className="text-zinc-500 text-xs sm:text-sm leading-relaxed">
                            {step.desc}
                        </p>
                    </div>
                ))}
            </div>

            {/* Partner CTA Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-secondary p-8 text-white shadow-xl shadow-secondary/15 md:p-10">
                <div className="relative z-10 flex flex-col items-center justify-between gap-8 lg:flex-row">
                    <div className="max-w-xl">
                        <div className="mb-3 flex items-center gap-2.5">
                            <span className="h-[1px] w-7 bg-primary" />
                            <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Partner With Us</span>
                        </div>
                        <h2 className="mb-3 text-3xl font-bold leading-tight tracking-tight font-display md:text-4xl">
                            Ready to <span className="text-primary">Liquidate?</span>
                        </h2>
                        <p className="mb-6 text-sm md:text-base text-white/70 leading-relaxed">
                            Leverage our active DMV buyer base and cataloging workflow to turn surplus stock into fast cash.
                        </p>
                        <Link href="/contact" className="group inline-flex items-center gap-2.5 rounded-xl bg-primary px-7 py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-primary/20 transition-all hover:bg-white hover:text-secondary">
                            Start Assessment <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
                        </Link>
                    </div>

                    <div className="grid w-full grid-cols-2 gap-3 lg:w-[340px]">
                        {[
                            { label: "Buyer Reach", val: "DMV + National", icon: Globe },
                            { label: "Payments", val: "Stripe Verified", icon: ShieldCheck },
                            { label: "Cataloging", val: "Itemized Lots", icon: BarChart3 },
                            { label: "Payouts", val: "Fast Settlement", icon: DollarSign },
                        ].map((item, i) => (
                            <div key={i} className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
                                <item.icon className="mb-2 text-primary" size={20} />
                                <div className="text-[10px] font-bold text-white/50 uppercase tracking-wider mb-0.5">{item.label}</div>
                                <div className="text-sm font-bold text-white">{item.val}</div>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="absolute top-0 right-0 w-1/2 h-full bg-gradient-to-l from-primary/10 to-transparent pointer-events-none" />
            </div>
        </div>
      </section>
    </div>
  );
}
