import { MapPin, Clock, FileText, UserCheck, Phone, Mail, ExternalLink, Calendar, Truck, ArrowRight } from "lucide-react";
import Link from "next/link";

export default function PickupInformationPage() {
  const pickupSteps = [
    {
      title: "Win & Pay",
      desc: "Ensure your invoice is paid in full. Payments are processed automatically for winning bidders after the event closes.",
      icon: Calendar
    },
    {
      title: "Schedule a Window",
      desc: "From your invoice page, book a convenient 15-minute pickup slot to avoid waiting at the warehouse.",
      icon: Clock
    },
    {
      title: "Bring Your Gate Pass",
      desc: "Open or print your QR-coded Gate Pass from your invoice page. Our staff will scan it on arrival.",
      icon: FileText
    },
    {
      title: "Load Your Items",
      desc: "Our warehouse team in Beltsville will help locate your lots. Please bring assistance for heavy or oversized items.",
      icon: Truck
    }
  ];

  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary">
      {/* Page Header (White) */}
      <section className="relative overflow-hidden border-b border-zinc-200/70 bg-white py-12 md:py-14">
        <div className="relative z-10 mx-auto max-w-7xl px-6 text-center">
            <div className="mb-3 flex items-center justify-center gap-2.5">
                <div className="h-[1px] w-7 bg-primary" />
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Warehouse Pickup</span>
                <div className="h-[1px] w-7 bg-primary" />
            </div>
            <h1 className="mb-3 text-4xl font-bold leading-tight tracking-tight text-secondary font-display md:text-5xl">
                Local <span className="text-primary">Pickup.</span>
            </h1>
            <p className="max-w-xl mx-auto text-zinc-500 text-base md:text-lg leading-relaxed">
                Fast, scheduled order collection at our centralized Beltsville, Maryland warehouse.
            </p>
        </div>
        <div className="absolute top-0 right-0 h-full w-1/3 bg-primary/5 blur-[100px] rounded-full translate-x-1/2 pointer-events-none" />
      </section>

      {/* Location & Contact Section (Soft Gray) */}
      <section className="bg-zinc-50 py-12 md:py-14">
        <div className="mx-auto max-w-7xl px-6">
            <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[1.4fr_1fr]">
                {/* Address Card */}
                <div className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-7 shadow-sm md:p-9">
                    <div>
                        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
                            <MapPin size={24} />
                        </div>
                        <h2 className="mb-3 text-3xl font-bold leading-tight text-secondary font-display">
                            Beltsville Facility.
                        </h2>
                        <div className="mb-6 space-y-1.5 text-base text-zinc-600">
                            <p className="font-bold text-secondary">Virginia Liquidation Warehouse</p>
                            <p>6415 Virginia Manor Rd</p>
                            <p>Beltsville, MD 20705</p>
                            <p className="text-sm text-zinc-400 pt-1">
                              Conveniently located off I-95 serving Maryland, DC &amp; Northern Virginia.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-3 border-t border-zinc-100 pt-5">
                        <a href="https://maps.app.goo.gl/aQMddztNZFg9tPwC8" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-secondary px-5 py-3 text-xs font-bold uppercase tracking-wider text-white transition-all hover:bg-primary">
                            Open in Google Maps <ExternalLink size={14} />
                        </a>
                        <Link href="/contact" className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-5 py-3 text-xs font-bold uppercase tracking-wider text-zinc-600 transition-all hover:bg-zinc-100 hover:text-secondary">
                            Contact Warehouse
                        </Link>
                    </div>
                </div>

                {/* Support & Hours Card */}
                <div className="relative flex flex-col justify-between overflow-hidden rounded-3xl bg-secondary p-7 text-white shadow-xl shadow-secondary/15 md:p-9">
                    <div className="relative z-10">
                        <h3 className="mb-5 text-xl font-bold text-primary font-display">Pickup Support &amp; Hours</h3>
                        <div className="space-y-4">
                            <div>
                                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Email</div>
                                <a href="mailto:support@virginialiquidation.com" className="flex items-center gap-3.5 group">
                                    <div className="h-9 w-9 bg-white/10 rounded-xl flex items-center justify-center border border-white/10 group-hover:bg-primary group-hover:border-primary transition-all shrink-0">
                                        <Mail size={16} />
                                    </div>
                                    <span className="text-sm font-semibold text-white/90 group-hover:text-white">support@virginialiquidation.com</span>
                                </a>
                            </div>

                            <div>
                                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Phone</div>
                                <a href="tel:+17038691965" className="flex items-center gap-3.5 group">
                                    <div className="h-9 w-9 bg-white/10 rounded-xl flex items-center justify-center border border-white/10 group-hover:bg-primary group-hover:border-primary transition-all shrink-0">
                                        <Phone size={16} />
                                    </div>
                                    <span className="text-sm font-semibold text-white/90 group-hover:text-white">+1 (703) 869-1965</span>
                                </a>
                            </div>

                            <div>
                                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Pickup Hours</div>
                                <div className="flex items-center gap-3.5">
                                    <div className="h-9 w-9 bg-white/10 rounded-xl flex items-center justify-center border border-white/10 shrink-0">
                                        <Clock size={16} />
                                    </div>
                                    <span className="text-sm font-semibold text-white/90">Tue – Sat, 11:00 AM – 5:00 PM EST</span>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="absolute -bottom-6 -right-6 opacity-5 pointer-events-none">
                        <Clock size={180} />
                    </div>
                </div>
            </div>
        </div>
      </section>

      {/* Pickup Process Steps (White) */}
      <section className="border-y border-zinc-200/70 bg-white py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-6">
            <div className="mb-10 text-center">
                <div className="mb-2.5 flex items-center justify-center gap-2.5">
                    <div className="h-1 w-7 bg-primary rounded-full" />
                    <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Step by Step</span>
                    <div className="h-1 w-7 bg-primary rounded-full" />
                </div>
                <h2 className="text-3xl font-bold text-secondary font-display">Pickup Process.</h2>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
                {pickupSteps.map((step, i) => (
                    <div key={i} className="group flex flex-col rounded-2xl border border-zinc-200/70 bg-zinc-50/70 p-6 transition-all hover:bg-white hover:border-primary/25 hover:shadow-md">
                        <div className="mb-4 flex items-center justify-between">
                            <div className="h-10 w-10 bg-white rounded-xl flex items-center justify-center text-zinc-500 group-hover:bg-primary/10 group-hover:text-primary transition-all border border-zinc-200/70">
                                <step.icon size={20} />
                            </div>
                            <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-secondary text-[10px] font-bold font-mono text-white">
                                0{i + 1}
                            </span>
                        </div>
                        <h3 className="mb-2 text-lg font-bold leading-snug text-secondary font-display">{step.title}</h3>
                        <p className="text-sm leading-relaxed text-zinc-500">
                            {step.desc}
                        </p>
                    </div>
                ))}
            </div>
        </div>
      </section>

      {/* Critical Requirements Section (Soft Gray) */}
      <section className="bg-zinc-50 py-12 md:py-14">
        <div className="mx-auto max-w-7xl px-6">
            <div className="relative overflow-hidden rounded-3xl border border-primary/15 bg-primary/5 p-7 md:p-9">
                <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-2">
                    <div>
                        <h2 className="mb-5 text-2xl font-bold leading-tight text-secondary font-display md:text-3xl">
                            What to Bring <span className="text-primary">at Pickup.</span>
                        </h2>
                        <ul className="space-y-3">
                            {[
                                "Valid government-issued photo ID",
                                "Digital or printed Gate Pass (QR Code)",
                                "Credit card used for the auction payment",
                                "Appropriate vehicle and help for heavy items"
                            ].map((item, i) => (
                                <li key={i} className="flex items-center gap-3 text-zinc-700 font-medium text-sm">
                                    <UserCheck className="text-primary shrink-0" size={18} />
                                    {item}
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-sm">
                        <h3 className="mb-2.5 text-lg font-bold text-secondary font-display">Loading Policy</h3>
                        <p className="mb-4 text-sm leading-relaxed text-zinc-500">
                            Virginia Liquidation does not provide tie-downs, blankets, or packing materials. Buyers are responsible for loading and securing their items safely.
                        </p>
                        <div className="flex items-center justify-between border-t border-zinc-100 pt-4">
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Facility Code</span>
                            <span className="text-xs font-mono font-bold text-secondary">MD-BLTS-01</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="mt-10 text-center">
                <p className="text-sm font-medium text-zinc-500 mb-4">Planning a large or multi-lot pickup?</p>
                <Link href="/contact" className="inline-flex items-center gap-2 rounded-xl bg-primary px-7 py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-primary/20 transition-all hover:bg-secondary">
                    Contact Our Team <ArrowRight size={15} />
                </Link>
            </div>
        </div>
      </section>
    </div>
  );
}
