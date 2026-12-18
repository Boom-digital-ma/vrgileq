import { UserPlus, LayoutGrid, Gavel, MapPin, ShieldCheck, Zap, Home, ShoppingBag, Package, CheckCircle2, ArrowRight } from "lucide-react";
import Link from "next/link";

export default function HowItWorksPage() {
  const steps = [
    {
      title: "Create an Account",
      desc: "Register free to access active auctions and verify your bidding profile.",
      icon: UserPlus,
      details: "Quick signup with secure Stripe card verification."
    },
    {
      title: "Browse Categories",
      desc: "Shop inspected Home Depot returns, appliances, and Target overstock.",
      icon: LayoutGrid,
      details: "Detailed listings with clear photos and condition notes."
    },
    {
      title: "Place Your Bid",
      desc: "Bid online during live auction windows with real-time price updates.",
      icon: Gavel,
      details: "Bid manually or set a Max Bid and let proxy bidding work for you."
    },
    {
      title: "Pick Up in Beltsville",
      desc: "Schedule your pickup window directly from your invoice at our warehouse.",
      icon: MapPin,
      details: "Fast, organized collection with QR-code Gate Pass verification."
    }
  ];

  const sources = [
    {
      title: "Home Depot Returns",
      desc: "Quality tools, home improvement items, and seasonal products sourced directly from major national retailers.",
      icon: Home,
      tags: ["Power Tools", "Hardware", "Outdoor Living"]
    },
    {
      title: "Appliances",
      desc: "Refrigerators, washers, dryers, and small kitchen appliances inspected and ready for home or resale.",
      icon: Zap,
      tags: ["Kitchen", "Laundry", "Compact Units"]
    },
    {
      title: "Target Overstock",
      desc: "Home goods, furniture, electronics, and decor from shelf-pulls and surplus retail inventory.",
      icon: ShoppingBag,
      tags: ["Furniture", "Electronics", "Decor"]
    }
  ];

  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary">
      {/* Page Header (White) */}
      <section className="relative overflow-hidden border-b border-zinc-200/70 bg-white py-12 md:py-14">
        <div className="relative z-10 mx-auto max-w-7xl px-6 text-center">
            <div className="mb-3 flex items-center justify-center gap-2.5">
                <div className="h-[1px] w-7 bg-primary" />
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Simple Process</span>
                <div className="h-[1px] w-7 bg-primary" />
            </div>
            <h1 className="mb-3 text-4xl font-bold leading-tight tracking-tight text-secondary font-display md:text-5xl">
                How It <span className="text-primary">Works.</span>
            </h1>
            <p className="max-w-xl mx-auto text-zinc-500 text-base md:text-lg leading-relaxed">
                A simple 4-step process to bid on and collect inspected liquidation inventory in Beltsville, Maryland.
            </p>
        </div>
        <div className="absolute -bottom-24 -left-24 h-64 w-64 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
      </section>

      {/* Steps Section (Soft Gray) */}
      <section className="bg-zinc-50 py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {steps.map((step, i) => (
                    <div key={i} className="group flex flex-col rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-sm transition-all duration-300 hover:border-primary/30 hover:shadow-lg hover:shadow-secondary/5">
                        <div className="mb-5 flex items-center justify-between">
                            <div className="h-12 w-12 bg-zinc-50 rounded-xl flex items-center justify-center text-zinc-500 group-hover:bg-primary group-hover:text-white transition-all border border-zinc-200/70 group-hover:border-primary">
                                <step.icon size={22} strokeWidth={1.75} />
                            </div>
                            <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-secondary text-[10px] font-bold font-mono text-white tracking-wider">
                                0{i + 1}
                            </span>
                        </div>

                        <h2 className="mb-2 text-lg font-bold leading-snug text-secondary font-display group-hover:text-primary transition-colors">
                            {step.title}
                        </h2>
                        <p className="mb-5 flex-1 text-sm leading-relaxed text-zinc-500">
                            {step.desc}
                        </p>

                        <div className="border-t border-zinc-100 pt-4">
                            <p className="text-xs font-medium leading-relaxed text-zinc-400">
                                {step.details}
                            </p>
                        </div>
                    </div>
                ))}
            </div>
        </div>
      </section>

      {/* Inventory Sources Section (White) */}
      <section className="border-y border-zinc-200/70 bg-white py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-6">
            <div className="mb-10 text-center">
                <div className="mb-3 flex items-center justify-center gap-2.5">
                    <div className="h-1 w-7 bg-primary rounded-full" />
                    <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Sourcing &amp; Supply</span>
                    <div className="h-1 w-7 bg-primary rounded-full" />
                </div>
                <h2 className="text-3xl font-bold tracking-tight text-secondary font-display md:text-4xl">
                    Inventory <span className="text-primary">Sources.</span>
                </h2>
                <p className="mx-auto mt-2.5 max-w-xl text-sm md:text-base text-zinc-500">
                    Direct from major national retailers — inspected, photographed, and sold individually.
                </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {sources.map((source, i) => (
                    <div key={i} className="group flex flex-col rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-6 transition-all duration-300 hover:bg-white hover:border-primary/25 hover:shadow-lg hover:shadow-secondary/5">
                        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200/70 bg-white text-zinc-500 transition-all group-hover:border-primary/20 group-hover:bg-primary/10 group-hover:text-primary">
                            <source.icon size={24} strokeWidth={1.75} />
                        </div>
                        <h3 className="mb-2 text-xl font-bold leading-snug text-secondary font-display">{source.title}</h3>
                        <p className="mb-5 flex-1 text-sm leading-relaxed text-zinc-500">
                            {source.desc}
                        </p>
                        <div className="flex flex-wrap gap-2 border-t border-zinc-200/60 pt-4">
                            {source.tags.map((tag, tIdx) => (
                                <span key={tIdx} className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 bg-white text-zinc-500 rounded-full border border-zinc-200/70">
                                    {tag}
                                </span>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </div>
      </section>

      {/* Why Individual Section (Dark Navy) */}
      <section className="relative overflow-hidden bg-secondary py-12 text-white md:py-16">
        <div className="mx-auto max-w-7xl px-6 relative z-10">
            <div className="flex flex-col items-center justify-between gap-10 lg:flex-row">
                <div className="max-w-xl">
                    <h2 className="mb-4 text-3xl font-bold leading-tight tracking-tight font-display md:text-4xl">
                        Maryland&apos;s No-Pallet <span className="text-primary">Promise.</span>
                    </h2>
                    <p className="mb-6 text-base leading-relaxed text-white/75">
                        We break everything down, inspect each item, and list lots individually. No mystery pallets and no hidden junk.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {[
                            "Transparent condition notes",
                            "Clear item photography",
                            "Verified retail inventory",
                            "No mystery pallets"
                        ].map((item, i) => (
                            <div key={i} className="flex items-center gap-2.5">
                                <CheckCircle2 className="text-primary shrink-0" size={18} />
                                <span className="text-sm font-medium text-white/90">{item}</span>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="relative hidden md:block">
                    <div className="flex h-52 w-52 items-center justify-center rounded-3xl border border-white/10 bg-white/5 p-8">
                        <Package size={96} className="text-primary opacity-40" />
                    </div>
                    <div className="absolute -right-3 -top-3 rounded-2xl border border-white/15 bg-secondary p-3.5 shadow-xl">
                        <ShieldCheck className="text-primary" size={22} />
                    </div>
                </div>
            </div>
        </div>
        <div className="absolute top-0 right-0 w-1/3 h-full bg-gradient-to-l from-primary/10 to-transparent pointer-events-none" />
      </section>

      {/* CTA Section (Soft Gray into White Footer) */}
      <section className="bg-zinc-100/70 py-12 md:py-14">
        <div className="mx-auto max-w-7xl px-6 text-center">
            <h2 className="mb-3 text-2xl md:text-3xl font-bold text-secondary font-display">
                Ready to start <span className="text-primary">bidding?</span>
            </h2>
            <p className="mb-6 text-sm text-zinc-500 max-w-md mx-auto">
                Create a free bidder account in under a minute and browse upcoming Beltsville liquidation auctions.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
                <Link href="/auth/signup" className="inline-flex items-center gap-2 rounded-xl bg-primary px-7 py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-primary/20 transition-all hover:bg-secondary">
                    Create Free Account <ArrowRight size={15} />
                </Link>
                <Link href="/#events" className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-7 py-3.5 text-xs font-bold uppercase tracking-wider text-secondary transition-all hover:border-primary/40 hover:text-primary">
                    Browse Auctions
                </Link>
            </div>
        </div>
      </section>
    </div>
  );
}
