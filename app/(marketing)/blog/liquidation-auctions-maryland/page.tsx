import { ArrowLeft, Clock, Calendar, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import ShareButton from "@/components/blog/ShareButton";

export default function BlogPostPage() {
  return (
    <div className="bg-white font-sans antialiased text-secondary">
      {/* Article Header */}
      <section className="border-b border-zinc-200/70 bg-white pb-10 pt-10 md:pb-12 md:pt-14">
        <div className="mx-auto max-w-4xl px-6">
            <Link href="/blog" className="group mb-6 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-400 transition-all hover:text-primary">
                <ArrowLeft size={14} className="group-hover:-translate-x-1 transition-transform" />
                Back to Guides
            </Link>

            <div className="mb-4 flex flex-wrap items-center gap-3">
                <span className="px-3 py-1 bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-wider rounded-full border border-primary/15">
                    Auction Guide
                </span>
                <div className="flex items-center gap-3 text-xs font-medium text-zinc-400">
                    <div className="flex items-center gap-1.5"><Calendar size={13} /> February 25, 2026</div>
                    <div className="h-1 w-1 bg-zinc-300 rounded-full" />
                    <div className="flex items-center gap-1.5"><Clock size={13} /> 5 min read</div>
                </div>
            </div>

            <h1 className="mb-6 text-3xl font-bold leading-tight tracking-tight text-secondary font-display md:text-5xl">
                Buying at Liquidation Auctions in <span className="text-primary">Maryland.</span>
            </h1>

            <div className="flex items-center justify-between border-y border-zinc-100 py-4">
                <div className="flex items-center gap-3.5">
                    <div className="h-11 w-11 rounded-full bg-secondary flex items-center justify-center text-white font-bold text-xs shrink-0">
                        VL
                    </div>
                    <div>
                        <p className="text-sm font-bold text-secondary leading-tight">Virginia Liquidation</p>
                        <p className="text-xs text-zinc-400">Auction Team</p>
                    </div>
                </div>
                <ShareButton title="Buying at Liquidation Auctions in Maryland" />
            </div>
        </div>
      </section>

      {/* Article Content */}
      <section className="py-10 md:py-14 bg-white">
        <div className="mx-auto max-w-4xl px-6">
            <div className="mb-8 aspect-[16/9] overflow-hidden rounded-3xl border border-zinc-200/80 bg-zinc-100 shadow-sm">
                <img
                    src="https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&q=80&w=1200"
                    className="w-full h-full object-cover"
                    alt="Liquidation Warehouse"
                />
            </div>

            <div className="space-y-7 text-base leading-relaxed text-zinc-600">
                <p className="text-lg md:text-xl text-secondary font-medium leading-relaxed">
                    The liquidation market in the Maryland, DC, and Virginia (DMV) region has transformed. Gone are the days of mystery pallets and blind buying. Today, homeowners, contractors, and resellers turn to local individual-item auctions to buy quality products at a fraction of retail prices.
                </p>

                <h2 className="text-2xl md:text-3xl font-bold text-secondary font-display border-l-4 border-primary pl-4">
                    What are Liquidation Auctions?
                </h2>
                <p>
                    Liquidation auctions happen when major retailers like Home Depot, Target, or Amazon need to move surplus inventory, seasonal overstock, or customer returns quickly. Instead of selling these to brokers who hide junk in mystery pallets, Virginia Liquidation brings inspected items directly to you.
                </p>

                <div className="rounded-3xl border border-zinc-200/80 bg-zinc-50 p-6 md:p-7">
                    <h3 className="mb-4 text-lg font-bold text-secondary font-display">Why Maryland Buyers Choose Local Pickup</h3>
                    <ul className="space-y-2.5">
                        {[
                            "Zero shipping costs on heavy appliances and tools",
                            "Clear item photography and condition transparency",
                            "Fast, scheduled local pickup in Beltsville, MD",
                            "Supporting the local Maryland circular economy"
                        ].map((item, i) => (
                            <li key={i} className="flex items-center gap-3 text-sm font-medium text-zinc-700">
                                <CheckCircle2 className="text-primary shrink-0" size={18} />
                                {item}
                            </li>
                        ))}
                    </ul>
                </div>

                <h2 className="text-2xl md:text-3xl font-bold text-secondary font-display border-l-4 border-primary pl-4">
                    The Difference Between Pallets and Individual Items
                </h2>
                <p>
                    Most national competitors focus on &ldquo;pallet flipping&rdquo; — a gamble where you buy a wrapped pallet without knowing what is inside. At Virginia Liquidation, we break down every pallet at our Beltsville facility, inspect each item, photograph it individually, and list it with transparent details.
                </p>

                <div className="grid grid-cols-1 gap-4 py-2 md:grid-cols-2">
                    <div className="rounded-2xl border border-rose-200/70 bg-rose-50 p-6">
                        <h4 className="mb-2 text-sm font-bold uppercase tracking-wider text-rose-700">The Pallet Risk</h4>
                        <p className="text-sm text-rose-700/80 leading-relaxed">
                            Hidden damage, missing parts, and unwanted junk items that you still have to pay to dispose of.
                        </p>
                    </div>
                    <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50 p-6">
                        <h4 className="mb-2 text-sm font-bold uppercase tracking-wider text-emerald-700">The Individual Advantage</h4>
                        <p className="text-sm text-emerald-800/80 leading-relaxed">
                            Bid only on the exact items you want with clear condition details and real product photos.
                        </p>
                    </div>
                </div>

                <h2 className="text-2xl md:text-3xl font-bold text-secondary font-display border-l-4 border-primary pl-4">
                    Evaluating Returns Inventory
                </h2>
                <p>
                    When bidding on Home Depot or Target returns, pay close attention to the condition notes and photos. Items are clearly labeled so homeowners and contractors can evaluate open-box, inspected, or scratch-and-dent deals with confidence.
                </p>

                <blockquote className="rounded-3xl bg-secondary p-7 text-center text-lg md:text-xl font-bold leading-snug text-white font-display shadow-lg shadow-secondary/15">
                    &ldquo;Transparency is the only currency that matters in the liquidation industry.&rdquo;
                </blockquote>

                <h2 className="text-2xl md:text-3xl font-bold text-secondary font-display border-l-4 border-primary pl-4">
                    Conclusion
                </h2>
                <p>
                    Whether you are sourcing tools for a job in Bethesda, appliances for a renovation in DC, or home goods in Northern Virginia, local liquidation auctions give you real savings without the guesswork.
                </p>
            </div>
        </div>
      </section>
    </div>
  );
}
