import { ArrowRight, Calendar, User } from "lucide-react";
import Link from "next/link";

export default function BlogPage() {
  const posts = [
    {
      title: "Liquidation Auctions in Maryland: The Complete Guide",
      slug: "liquidation-auctions-maryland",
      date: "Feb 25, 2026",
      category: "Guides",
      excerpt: "Everything you need to know about buying Home Depot returns and overstock inventory in the DMV region.",
      image: "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&q=80&w=800"
    }
  ];

  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary">
      {/* Page Header (White) */}
      <section className="relative overflow-hidden border-b border-zinc-200/70 bg-white py-12 md:py-14">
        <div className="relative z-10 mx-auto max-w-7xl px-6 text-center">
            <div className="mb-3 flex items-center justify-center gap-2.5">
                <div className="h-[1px] w-7 bg-primary" />
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Auction Tips</span>
                <div className="h-[1px] w-7 bg-primary" />
            </div>
            <h1 className="mb-3 text-4xl font-bold leading-tight tracking-tight text-secondary font-display md:text-5xl">
                Auction <span className="text-primary">Guides.</span>
            </h1>
            <p className="max-w-xl mx-auto text-zinc-500 text-base md:text-lg leading-relaxed">
                Practical guides to help you get the most out of online bidding and local pickup.
            </p>
        </div>
        <div className="absolute top-0 right-0 h-full w-1/3 bg-primary/5 blur-[100px] rounded-full translate-x-1/2 pointer-events-none" />
      </section>

      {/* Blog Feed (Soft Gray) */}
      <section className="bg-zinc-50 py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {posts.map((post, i) => (
                    <Link key={i} href={`/blog/${post.slug}`} className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lg hover:shadow-secondary/10">
                        <div className="relative aspect-[16/10] overflow-hidden border-b border-zinc-100 bg-zinc-100">
                            <img src={post.image} alt={post.title} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                            <div className="absolute left-3.5 top-3.5">
                                <span className="rounded-full border border-zinc-200/80 bg-white/95 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-secondary backdrop-blur-sm">
                                    {post.category}
                                </span>
                            </div>
                        </div>
                        <div className="flex flex-1 flex-col p-5 sm:p-6">
                            <div className="mb-3 flex items-center gap-3 text-xs font-medium text-zinc-400">
                                <div className="flex items-center gap-1.5"><Calendar size={13} /> {post.date}</div>
                                <div className="h-1 w-1 bg-zinc-300 rounded-full" />
                                <div className="flex items-center gap-1.5"><User size={13} /> Virginia Liquidation</div>
                            </div>
                            <h2 className="mb-2.5 text-xl font-bold leading-snug text-secondary font-display transition-colors group-hover:text-primary">
                                {post.title}
                            </h2>
                            <p className="mb-5 line-clamp-3 text-sm leading-relaxed text-zinc-500">
                                {post.excerpt}
                            </p>
                            <div className="mt-auto inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary group-hover:text-secondary transition-colors">
                                Read Article <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
                            </div>
                        </div>
                    </Link>
                ))}
            </div>
        </div>
      </section>
    </div>
  );
}
