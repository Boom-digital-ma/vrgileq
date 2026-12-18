import { Building2, ShieldCheck, Zap, BarChart3, Globe2, ChevronRight, ArrowRight } from "lucide-react";
import Link from "next/link";

export default function EngagePage() {
  const services = [
    { title: "Corporate Decommissioning", icon: Building2, desc: "End-to-end management of facility closures and commercial equipment liquidation." },
    { title: "Inventory Recovery", icon: BarChart3, desc: "Maximizing residual value from surplus retail overstock, returns, and commercial hardware." },
    { title: "Asset Appraisal", icon: ShieldCheck, desc: "Clear market valuations for business equipment, commercial inventory, and institutional lots." },
    { title: "Logistics & Removal", icon: Globe2, desc: "Organized cataloging, buyer pickup scheduling, and supervised warehouse removal." }
  ];

  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary">
      {/* Page Header (White) */}
      <section className="relative overflow-hidden border-b border-zinc-200/70 bg-white py-12 md:py-14">
        <div className="relative z-10 mx-auto max-w-7xl px-6 text-center">
            <div className="mb-3 flex items-center justify-center gap-2.5">
                <div className="h-[1px] w-7 bg-primary" />
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Business Services</span>
                <div className="h-[1px] w-7 bg-primary" />
            </div>
            <h1 className="mb-3 text-4xl font-bold leading-tight tracking-tight text-secondary font-display md:text-5xl">
                Turn Extra Inventory &amp; Equipment <span className="text-primary">Into Cash.</span>
            </h1>
            <p className="mx-auto max-w-2xl text-base leading-relaxed text-zinc-500 md:text-lg">
                We help businesses, retailers, and organizations liquidate surplus inventory and equipment through a fast, transparent online auction process.
            </p>
        </div>
        <div className="absolute -bottom-24 -right-24 h-72 w-72 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
      </section>

      {/* Services Grid (Soft Gray) */}
      <section className="bg-zinc-50 py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-6 space-y-10">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {services.map((service, i) => (
                    <div key={i} className="group flex h-full flex-col items-start rounded-3xl border border-zinc-200/80 bg-white p-7 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/25 hover:shadow-lg hover:shadow-secondary/5">
                        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200/70 bg-zinc-50 text-zinc-500 transition-all group-hover:border-primary/20 group-hover:bg-primary/10 group-hover:text-primary">
                            <service.icon size={24} strokeWidth={1.75} />
                        </div>
                        <h2 className="mb-2 text-xl font-bold leading-snug text-secondary font-display">{service.title}</h2>
                        <p className="mb-5 flex-1 text-sm leading-relaxed text-zinc-500">
                            {service.desc}
                        </p>
                        <Link href="/contact" className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary group-hover:text-secondary transition-colors">
                            Request a Consultation <ChevronRight size={14} />
                        </Link>
                    </div>
                ))}
            </div>

            {/* High-Contrast CTA Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-secondary p-8 text-white shadow-xl shadow-secondary/15 md:p-10">
                <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.5fr_1fr]">
                    <div>
                        <h2 className="mb-3 text-3xl font-bold leading-tight tracking-tight font-display md:text-4xl">
                            Ready to Recover Value From <span className="text-primary">Surplus Inventory?</span>
                        </h2>
                        <p className="mb-6 max-w-xl text-sm md:text-base text-white/70 leading-relaxed">
                            Speak directly with our Beltsville team to evaluate your inventory and launch a dedicated auction event.
                        </p>
                        <div className="flex flex-wrap gap-3">
                            <Link href="/contact" className="group inline-flex items-center gap-2 rounded-xl bg-primary px-7 py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-primary/20 transition-all hover:bg-white hover:text-secondary">
                                Contact Business Team <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
                            </Link>
                            <Link href="/sellers" className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-white transition-all hover:bg-white/20">
                                View 12-Step Process
                            </Link>
                        </div>
                    </div>
                    <div className="hidden lg:flex justify-center">
                        <div className="h-44 w-44 rounded-full border border-white/10 flex items-center justify-center p-4 relative">
                            <div className="absolute inset-0 border-2 border-dashed border-primary/30 rounded-full animate-[spin_30s_linear_infinite]" />
                            <div className="h-32 w-32 bg-primary/10 rounded-full flex items-center justify-center backdrop-blur-md border border-white/5">
                                <Zap size={48} className="text-primary" />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="absolute top-0 right-0 w-1/3 h-full bg-gradient-to-l from-primary/10 to-transparent pointer-events-none" />
            </div>
        </div>
      </section>
    </div>
  );
}
