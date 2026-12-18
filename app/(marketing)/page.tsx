import { createClient, createAdminClient } from '@/lib/supabase/server'
import Link from 'next/link'
import Image from 'next/image'
import { Calendar, Gavel, MapPin, ArrowRight, Package, Globe2, ShieldCheck, Zap, Truck, TrendingUp, Eye } from 'lucide-react'
import { cn, formatEventDate } from '@/lib/utils'
import SearchBar from '@/components/layout/SearchBar'
import EventStatusBadge from '@/components/auction/EventStatusBadge'
import EventCardStatus from '@/components/auction/EventCardStatus'
import EventReminderButton from '@/components/auction/EventReminderButton'
import HeroSlider from "@/components/layout/HeroSlider"
import FAQAccordion from "@/components/layout/FAQAccordion"
import { Metadata } from 'next'

export const metadata: Metadata = {
  title: "Maryland’s Trusted Online Liquidation Auction | Local Pickup in Beltsville",
  description: "Bid on inspected Home Depot returns, appliances, and overstock inventory. No pallets. No mystery. Serving Maryland, DC & Virginia with simple local pickup in Beltsville.",
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string, category?: string, page?: string, filter?: 'live' | 'upcoming' | 'past' | 'draft' }>
}) {
  const [supabase, params] = await Promise.all([createClient(), searchParams])
  const { q, page } = params
  let filter = params.filter
  const currentPage = parseInt(page || '1')
  const PAGE_SIZE_LOTS = 12
  const PAGE_SIZE_EVENTS = 9

  // Categories and the current session are independent requests.
  const [{ data: categories }, { data: { user } }] = await Promise.all([
    supabase.from('categories').select('*').order('name'),
    supabase.auth.getUser(),
  ])

  // Fetch user and profile for role check
  let userRole = 'client'
  let userProfile = null

  if (user) {
    const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).single()
    if (profile) {
        userRole = profile.role
        userProfile = profile
    }
  }

  const isAdmin = userRole === 'admin'
  const fetchClient = isAdmin ? createAdminClient() : supabase

  // 1. If searching, show matching auctions grouped by event
  if (q) {
    const trimmedQ = q.trim()

    // Search auctions matching the query
    let auctionQuery = fetchClient
      .from('auctions')
      .select(`
        id, slug, title, image_url, current_price, lot_number, ends_at, status, winner_id,
        auction_images(url),
        auction_events!inner(id, slug, title, image_url, status, start_at, ends_at)
      `)

    if (!isAdmin) {
      auctionQuery = auctionQuery
        .eq('status', 'live')
        .neq('auction_events.status', 'draft')
    }

    if (trimmedQ) {
      // Sanitize PostgREST .or() delimiter characters (commas, parens, quotes)
      const safeQ = trimmedQ.replace(/[,()"']/g, ' ').replace(/\s+/g, ' ').trim()
      if (safeQ) {
        const isNumeric = /^\d+$/.test(safeQ)
        const lotNumberCondition = isNumeric ? `,lot_number.eq.${safeQ}` : ''
        auctionQuery = auctionQuery.or(`title.ilike.%${safeQ}%,description.ilike.%${safeQ}%${lotNumberCondition}`)
      }
    }

    const { data: matchingAuctions } = await auctionQuery
      .order('display_order', { ascending: true, nullsFirst: false })
      .order('lot_number', { ascending: true })
      .limit(60)

    // Group auctions by event
    const eventGroups = new Map<string, { event: any, auctions: any[] }>()
    ;(matchingAuctions || []).forEach((auction: any) => {
      const event = auction.auction_events
      if (!event) return
      if (!eventGroups.has(event.id)) {
        eventGroups.set(event.id, { event, auctions: [] })
      }
      eventGroups.get(event.id)!.auctions.push(auction)
    })

    const groupedResults = Array.from(eventGroups.values())
    const totalAuctions = matchingAuctions?.length || 0

    return (
        <div className="min-h-screen bg-zinc-50 pb-20">
            <div className="bg-white border-b border-zinc-100 pt-16 pb-12">
                <div className="max-w-7xl mx-auto px-6">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
                        <div>
                            <div className="flex items-center gap-2 mb-4">
                                <div className="h-1 w-8 bg-primary rounded-full" />
                                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Search Results</span>
                            </div>
                            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-secondary italic font-display uppercase leading-none mb-4">
                                Results for &ldquo;{q}&rdquo;
                            </h1>
                            <Link href="/" className="text-zinc-400 font-bold uppercase tracking-widest text-[10px] flex items-center gap-2 hover:text-primary transition-colors group">
                                <ArrowRight className="rotate-180 h-3 w-3 group-hover:-translate-x-1 transition-transform" /> Back to Home
                            </Link>
                        </div>
                        <div className="w-full md:w-[450px]">
                            <SearchBar />
                        </div>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-6 py-12">
                {groupedResults.length > 0 ? (
                    <>
                        <div className="flex items-center gap-3 mb-10 border-b border-zinc-100 pb-6">
                            <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                            <span className="text-[11px] font-bold text-zinc-900 uppercase tracking-widest">
                                {totalAuctions} {totalAuctions === 1 ? 'item' : 'items'} in {groupedResults.length} {groupedResults.length === 1 ? 'event' : 'events'}
                            </span>
                        </div>

                        <div className="space-y-12">
                            {groupedResults.map(({ event, auctions }) => (
                                <div key={event.id}>
                                    {/* Event Header */}
                                    <Link
                                        href={`/events/${event.slug || event.id}`}
                                        className="flex items-center gap-4 mb-6 p-4 bg-white rounded-2xl border border-zinc-100 hover:border-primary/20 transition-all group"
                                    >
                                        {event.image_url && (
                                            <div className="relative h-14 w-14 rounded-xl overflow-hidden border border-zinc-100 shrink-0">
                                                <Image src={event.image_url} alt={event.title} fill className="object-cover" sizes="56px" />
                                            </div>
                                        )}
                                        <div className="flex-1 min-w-0">
                                            <h2 className="text-lg font-black text-secondary uppercase italic tracking-tight group-hover:text-primary transition-colors truncate font-display">
                                                {event.title}
                                            </h2>
                                            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                                                {auctions.length} {auctions.length === 1 ? 'match' : 'matches'}
                                            </span>
                                        </div>
                                        <div className="rounded-xl p-3 bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white transition-all shrink-0">
                                            <ArrowRight size={16} strokeWidth={3} />
                                        </div>
                                    </Link>

                                    {/* Auction Items Grid — 3 columns */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {auctions.map((auction: any) => {
                                            const galleryImages = (auction.auction_images?.map((i: any) => i.url) || [])
                                                .sort((a: string, b: string) => a.localeCompare(b, undefined, { numeric: true }))
                                            const mainImage = auction.image_url || galleryImages[0] || '/images/placeholder.jpg'

                                            return (
                                                <Link
                                                    key={auction.id}
                                                    href={`/auctions/${auction.slug || auction.id}`}
                                                    className="flex items-center gap-4 p-4 bg-white rounded-2xl border border-zinc-100 hover:border-primary/20 hover:shadow-lg hover:shadow-primary/5 transition-all group"
                                                >
                                                    <div className="relative h-20 w-20 rounded-xl overflow-hidden border border-zinc-100 shrink-0 bg-zinc-50">
                                                        <Image src={mainImage} alt={auction.title} fill className="object-contain" sizes="80px" />
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-xs font-black text-secondary uppercase italic leading-tight line-clamp-2 group-hover:text-primary transition-colors">
                                                            {auction.title}
                                                        </p>
                                                        {auction.lot_number && (
                                                            <span className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest">Lot #{auction.lot_number}</span>
                                                        )}
                                                        <p className="text-sm font-black text-primary mt-1">${Number(auction.current_price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                    </div>
                                                </Link>
                                            )
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                ) : (
                    <div className="py-24 text-center bg-white rounded-[48px] border border-zinc-100 shadow-sm italic px-10">
                        <Package size={48} className="mx-auto text-zinc-100 mb-6" />
                        <p className="text-zinc-300 font-bold uppercase text-xl tracking-tighter max-w-sm mx-auto">No results for &ldquo;{q}&rdquo;</p>
                        <Link href="/" className="mt-8 inline-flex items-center gap-2 bg-secondary text-white px-8 py-4 rounded-2xl font-bold uppercase text-[10px] tracking-widest hover:bg-primary transition-all">
                            Back to Home <ArrowRight size={14} />
                        </Link>
                    </div>
                )}
            </div>
        </div>
    )
  }

  // 2. DEFAULT VIEW: Home Page with Hero & Events Catalog
  const now = new Date().toISOString()

  // Pre-fetch counts concurrently to determine the default tab.
  const [liveCountResult, upcomingCountResult, draftCountResult] = await Promise.all([
    fetchClient
      .from('auction_events')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'live')
      .lte('start_at', now)
      .gt('ends_at', now),
    fetchClient.from('auction_events').select('*', { count: 'exact', head: true }).or(`status.eq.scheduled,status.eq.coming_soon,and(status.eq.live,start_at.gt.${now})`),
    isAdmin
      ? fetchClient.from('auction_events').select('*', { count: 'exact', head: true }).eq('status', 'draft')
      : Promise.resolve({ count: 0 }),
  ])
  const liveCount = liveCountResult.count
  const upcomingCount = upcomingCountResult.count
  const draftCount = draftCountResult.count
  
  // Auto-fallback logic
  // "upcoming" filter is now merged into "live" — redirect legacy upcoming links
  if (filter === 'upcoming') filter = 'live'
  if (filter === 'draft' && !isAdmin) filter = undefined
  if (!filter || (filter === 'live' && !liveCount && !upcomingCount)) {
    if (liveCount || upcomingCount) filter = 'live'
    else if (draftCount && isAdmin) filter = 'draft'
    else filter = 'past'
  }

  const from = (currentPage - 1) * PAGE_SIZE_EVENTS
  const to = from + PAGE_SIZE_EVENTS - 1

  let eventQuery = fetchClient
    .from('auction_events')
    .select('*, auctions(count)', { count: 'exact' })
  
  if (!isAdmin) {
    eventQuery = eventQuery.neq('status', 'draft')
  }

  if (filter === 'live') {
    // Show live, upcoming, and coming_soon events together
    eventQuery = eventQuery.or(`and(status.eq.live,start_at.lte.${now},ends_at.gt.${now}),status.eq.scheduled,status.eq.coming_soon,and(status.eq.live,start_at.gt.${now})`)
  } else if (filter === 'past') {
    eventQuery = eventQuery.eq('status', 'closed')
  } else if (filter === 'draft' && isAdmin) {
    eventQuery = eventQuery.eq('status', 'draft')
  }

  const { data: events, count: eventCount } = await eventQuery
    .order('start_at', { ascending: filter === 'past' || filter === 'draft' ? false : true })
    .range(from, to)

  const totalEventPages = Math.ceil((eventCount || 0) / PAGE_SIZE_EVENTS)

  const tabs = [
    { id: 'live', label: 'Active', available: !!(liveCount || upcomingCount) },
    ...(isAdmin ? [{ id: 'draft', label: 'Drafts (Admin)', available: !!draftCount }] : []),
    { id: 'past', label: 'Closed Events', available: true }
  ]

  return (
    <div className="bg-zinc-50 font-sans tracking-tight text-neutral antialiased">
      <HeroSlider isAuthenticated={Boolean(user)} />

      {/* Slimmer, High-Contrast Trust Bar */}
      <div className="bg-white py-3 overflow-hidden border-b border-zinc-200/70">
        <div className="flex whitespace-nowrap animate-[marquee_30s_linear_infinite] gap-16">
            {[1,2,3,4].map(i => (
                <div key={i} className="flex items-center gap-16 text-[10px] font-bold uppercase tracking-[0.35em] text-secondary/55">
                    <span>Home Depot Returns</span>
                    <span className="text-primary">•</span>
                    <span>Appliance Liquidation</span>
                    <span className="text-primary">•</span>
                    <span>Target Overstock</span>
                    <span className="text-primary">•</span>
                    <span>Beltsville Local Pickup</span>
                    <span className="text-primary">•</span>
                </div>
            ))}
        </div>
      </div>

      <div id="events" className="max-w-7xl mx-auto px-6 pt-8 pb-12 md:pt-10 md:pb-14 scroll-mt-24">
        {/* Search & Filter Bar */}
        <div className="mb-8">
            <div className="w-full rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-lg shadow-secondary/5 flex flex-col lg:flex-row lg:items-center gap-1.5">
                <div className="w-full lg:flex-1">
                    <SearchBar className="border-0 p-0 shadow-none focus-within:ring-0" />
                </div>
                <nav className="flex items-center gap-1 rounded-xl bg-zinc-50 p-1 lg:border-l lg:border-zinc-100 lg:bg-transparent lg:pl-2 lg:rounded-none">
                    {tabs.map((tab) => (
                        <Link
                            key={tab.id}
                            href={`/?filter=${tab.id}`}
                            className={cn(
                                "flex-1 lg:flex-initial text-center px-5 py-2.5 rounded-xl text-xs font-bold tracking-tight transition-all relative whitespace-nowrap",
                                filter === tab.id
                                    ? "bg-secondary text-white shadow-sm"
                                    : "text-zinc-500 hover:text-secondary hover:bg-zinc-100/70"
                            )}
                        >
                            {tab.label}
                            {tab.id === 'live' && tab.available && (
                                <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                                </span>
                            )}
                        </Link>
                    ))}
                </nav>
            </div>
        </div>

        <div className="grid grid-cols-1 gap-5 mb-8 sm:grid-cols-2 lg:grid-cols-4">
          {events?.map((event) => {
            const now = new Date();
            const isComingSoon = event.status === 'coming_soon';
            const isEnded = !isComingSoon && (event.status === 'closed' || (event.status !== 'live' && event.status !== 'draft' && new Date(event.ends_at) <= now));
            const isUpcoming = event.status === 'scheduled' || (event.status === 'live' && new Date(event.start_at) > now);
            const lotCount = event.auctions?.[0]?.count ?? 0;
            const isInventoryPending = lotCount === 0;
            
            let displayStatus = isEnded ? 'closed' : (isComingSoon ? 'coming_soon' : (isUpcoming ? 'upcoming' : 'live'));
            if (event.status === 'draft') displayStatus = 'draft';

            const cardClassName = cn(
              "group flex h-full flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm transition-all duration-200",
              isInventoryPending
                ? "cursor-not-allowed opacity-70"
                : "hover:-translate-y-1 hover:border-primary/30 hover:shadow-lg hover:shadow-secondary/10",
              filter === 'past' && !isInventoryPending && "grayscale-[0.4] opacity-85 hover:grayscale-0 hover:opacity-100"
            );

            const cardContent = (
              <>
                <div className="relative aspect-square w-full overflow-hidden border-b border-zinc-100 bg-zinc-100">
                  {event.image_url ? (
                    <Image src={event.image_url} alt={event.title} fill className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 290px" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-bold text-zinc-300 text-xs p-8 text-center uppercase tracking-wider">
                      Inventory Preview Pending
                    </div>
                  )}
                  <div className="absolute top-3 left-3 z-10 flex flex-col items-start gap-1.5">
                    {isInventoryPending || isComingSoon ? (
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-amber-700">
                        Coming Soon
                      </span>
                    ) : (
                      <EventStatusBadge
                          eventId={event.id}
                          initialStatus={event.status}
                          startAt={event.start_at}
                          endsAt={event.ends_at}
                      />
                    )}
                    {(isUpcoming || isComingSoon) && !isInventoryPending && (
                        <EventReminderButton eventId={event.id} startAt={event.start_at} isUpcoming={true} />
                    )}
                  </div>
                  {lotCount > 0 && (
                    <div className="absolute top-3 right-3 z-10 inline-flex items-center gap-1 rounded-full border border-zinc-200/80 bg-white/95 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-secondary shadow-sm backdrop-blur-sm">
                      <Package size={11} className="text-primary" />
                      {lotCount} {lotCount === 1 ? 'Lot' : 'Lots'}
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4 sm:p-5">
                    {!isInventoryPending && !isComingSoon && (
                    <div className="mb-1.5 flex items-center gap-1.5 text-zinc-500">
                        <Calendar size={13} className="text-primary shrink-0" />
                        <span className="text-[11px] font-semibold">
                            {isEnded
                            ? (event.ends_at ? `Ended ${formatEventDate(event.ends_at)}` : 'Auction Closed')
                            : (isUpcoming
                                ? `Opening ${formatEventDate(event.start_at)}`
                                : `Ends ${formatEventDate(event.ends_at)}`)
                            }
                        </span>
                    </div>
                    )}
                  <h3 className="mb-3.5 text-base sm:text-lg font-bold leading-snug text-secondary font-display transition-colors line-clamp-2 group-hover:text-primary">
                    {event.title}
                  </h3>
                  
                  <div className="mt-auto flex items-center justify-between border-t border-zinc-100 pt-3.5">
                      {isInventoryPending ? (
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-2 rounded-full bg-amber-400" />
                          <span className="text-xs font-semibold text-amber-700">Inventory Coming Soon</span>
                        </div>
                      ) : (
                        <EventCardStatus startAt={event.start_at} endsAt={event.ends_at} status={event.status} />
                      )}
                      <div className={cn(
                        "rounded-xl p-2 transition-all",
                        isInventoryPending
                          ? "bg-zinc-100 text-zinc-300"
                          : "bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white"
                      )}>
                          {isInventoryPending ? <Package size={16} strokeWidth={2.5} /> : <ArrowRight size={16} strokeWidth={2.5} />}
                      </div>
                  </div>
                </div>
              </>
            );

            return isInventoryPending ? (
              <div key={event.id} className={cardClassName} aria-label={`${event.title}: inventory coming soon`}>
                {cardContent}
              </div>
            ) : (
              <Link key={event.id} href={`/events/${event.slug || event.id}`} className={cardClassName}>
                {cardContent}
              </Link>
            );
          })}
        </div>

        {totalEventPages > 1 && (
            <Pagination 
                currentPage={currentPage} 
                totalPages={totalEventPages} 
                baseUrl="/" 
                queryParams={{ filter }}
            />
        )}

        {(!events || events.length === 0) && (
            <div className="py-24 text-center bg-white rounded-3xl border border-zinc-200/80 shadow-sm px-8">
                <Package size={44} className="mx-auto text-zinc-200 mb-4" />
                <p className="text-zinc-500 font-bold text-lg max-w-sm mx-auto">No events found for this filter.</p>
                <Link href="/?filter=live" className="mt-6 inline-flex items-center gap-2 bg-secondary text-white px-7 py-3.5 rounded-xl font-bold text-xs tracking-wide hover:bg-primary transition-all">
                    Reset Filters <ArrowRight size={14} />
                </Link>
            </div>
        )}
      </div>

      {/* 1. WHY BUYERS CHOOSE US - Clear Value Proposition (White) */}
      <section className="bg-white border-y border-zinc-200/70 py-12 md:py-14">
        <div className="mx-auto max-w-7xl px-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="relative flex flex-col justify-between overflow-hidden rounded-3xl border border-primary/15 bg-primary/5 p-7 text-secondary md:p-9">
                    <div className="relative z-10">
                        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl border border-primary/15 bg-white text-primary shadow-sm">
                            <ShieldCheck size={24} />
                        </div>
                        <h2 className="mb-3 text-3xl font-bold leading-tight tracking-tight font-display md:text-4xl">
                            Maryland&apos;s No-Pallet <br/> <span className="text-primary">Promise.</span>
                        </h2>
                        <p className="mb-5 text-sm md:text-base font-normal leading-relaxed text-zinc-600">
                            We’re not a warehouse of mystery pallets. Every item is sold individually and inspected before listing so you know exactly what you’re bidding on.
                        </p>
                    </div>
                    <div className="flex gap-4 relative z-10">
                        <Link href="/how-it-works" className="text-xs font-bold uppercase tracking-widest border-b-2 border-primary pb-1 hover:text-primary transition-all">
                            Explore How It Works →
                        </Link>
                    </div>
                    <div className="absolute top-0 right-0 p-6 opacity-5 text-primary pointer-events-none">
                        <Package size={240} />
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {[
                        { title: "Individual Items", icon: Package, desc: "Buy only the exact items you need — no bulk mystery pallets." },
                        { title: "Inspected Stock", icon: Zap, desc: "Condition checked and photographed before going live." },
                        { title: "Local Beltsville", icon: MapPin, desc: "Fast, scheduled local pickup in Beltsville, MD." },
                        { title: "Simple Bidding", icon: Gavel, desc: "Set your max bid and let real-time proxy bidding handle the rest." },
                    ].map((item, i) => (
                        <div key={i} className="group flex flex-col rounded-2xl border border-zinc-200/70 bg-zinc-50/70 p-5 transition-all hover:bg-white hover:border-primary/25 hover:shadow-md hover:shadow-secondary/5">
                            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200/70 bg-white text-zinc-400 transition-all group-hover:bg-primary/10 group-hover:text-primary">
                                <item.icon size={20} />
                            </div>
                            <h3 className="text-base font-bold text-secondary mb-1 leading-snug">{item.title}</h3>
                            <p className="text-xs sm:text-sm text-zinc-500 font-normal leading-relaxed">{item.desc}</p>
                        </div>
                    ))}
                </div>
            </div>
        </div>
      </section>

      {/* 2. HOW BIDDING WORKS - Distinct Dark Navy Conversion Band */}
      <section className="bg-secondary py-12 md:py-14 text-white">
        <div className="mx-auto max-w-7xl px-6">
            <div className="mb-9 text-center">
                <div className="mb-2.5 flex items-center justify-center gap-3">
                    <div className="h-1 w-7 bg-primary rounded-full" />
                    <span className="text-[10px] font-bold uppercase tracking-[0.35em] text-primary">Simple Process</span>
                    <div className="h-1 w-7 bg-primary rounded-full" />
                </div>
                <h2 className="text-3xl md:text-4xl font-bold text-white font-display tracking-tight">
                  How Bidding <span className="text-primary">Works.</span>
                </h2>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {[
                    { step: "01", title: "Register Free", desc: "Create your bidder account in seconds and add a card to verify." },
                    { step: "02", title: "Place Bids", desc: "Bid online from anywhere in Maryland, DC, or Virginia in real time." },
                    { step: "03", title: "Pick Up Local", desc: "Book a pickup slot and collect your items smoothly in Beltsville." },
                ].map((item, i) => (
                    <div key={i} className="rounded-2xl border border-white/10 bg-white/5 p-6 text-center flex flex-col items-center backdrop-blur-sm">
                        <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-xs font-bold font-mono text-white shadow-sm">
                          {item.step}
                        </span>
                        <h3 className="text-lg font-bold text-white mb-1.5">{item.title}</h3>
                        <p className="text-sm text-white/70 font-normal leading-relaxed max-w-xs">{item.desc}</p>
                    </div>
                ))}
            </div>

            <div className="mt-9 text-center">
                <Link
                  href={user ? "/#events" : "/auth/signup"}
                  className="bg-primary text-white px-8 py-3.5 rounded-xl font-bold uppercase tracking-wider text-xs hover:bg-white hover:text-secondary transition-all shadow-xl shadow-black/20 inline-flex items-center gap-2.5 active:scale-95"
                >
                    {user ? "Browse Active Auctions" : "Start Bidding Today"} <ArrowRight size={15} />
                </Link>
            </div>
        </div>
      </section>

      {/* COMPACT FAQ (5 Key Questions) - Soft Gray leading cleanly into White Footer */}
      <section className="py-12 md:py-16 bg-zinc-100/70">
        <div className="mx-auto max-w-7xl px-6">
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1fr_2fr]">
                <div className="lg:sticky lg:top-32">
                    <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl border border-primary/20 bg-white text-primary shadow-sm">
                        <Globe2 size={22} />
                    </div>
                    <h2 className="mb-3 text-3xl font-black leading-tight tracking-tight text-secondary font-display">
                        Frequent <span className="text-primary">Questions.</span>
                    </h2>
                    <p className="mb-5 text-sm leading-relaxed text-zinc-500 max-w-xs">
                        Quick answers on bidding, payments, and local pickup in Beltsville, MD.
                    </p>
                    <Link href="/contact" className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary border-b-2 border-primary pb-1 hover:text-secondary hover:border-secondary transition-all">
                        Contact Support →
                    </Link>
                </div>

                <div className="flex-1">
                    <FAQAccordion items={[
                        {
                            q: "How do I participate in an auction?",
                            a: "Create a free account with your email, confirm your account, and save a payment card to bid. All bidding happens online in real time from anywhere in Maryland, DC, or Northern Virginia.",
                            iconName: "Zap"
                        },
                        {
                            q: "What types of items are sold?",
                            a: "We list individual home improvement items, tools & hardware, appliances, kitchen & bath, outdoor & garden gear, and major U.S. retail returns and overstock — never mystery pallets.",
                            iconName: "Package"
                        },
                        {
                            q: "How do payments and fees work?",
                            a: "We accept all major credit and debit cards. Winning bids are consolidated into a single invoice after the event closes (hammer price + buyer's premium + applicable sales tax).",
                            iconName: "ShieldCheck"
                        },
                        {
                            q: "Where and how do I pick up my items?",
                            a: "Local pickup is at our warehouse in Beltsville, MD (6415 Virginia Manor Rd). After payment, book a pickup slot directly from your invoice and bring a valid photo ID.",
                            iconName: "Truck"
                        },
                        {
                            q: "What is your return or refund policy?",
                            a: "Every lot is photographed and described accurately. If an item is materially misdescribed or has undisclosed damage not shown in the photos, you may request a refund within 48 hours of pickup.",
                            iconName: "History"
                        }
                    ]} />
                </div>
            </div>
        </div>
      </section>
    </div>
  );
}

function Pagination({ 
    currentPage, 
    totalPages, 
    baseUrl, 
    queryParams = {} 
}: { 
    currentPage: number, 
    totalPages: number, 
    baseUrl: string,
    queryParams?: Record<string, any>
}) {
    const buildUrl = (p: number) => {
        const params = new URLSearchParams()
        Object.entries(queryParams).forEach(([k, v]) => {
            if (v) params.set(k, v)
        })
        params.set('page', p.toString())
        return `${baseUrl}?${params.toString()}`
    }

    return (
        <div className="flex justify-center items-center gap-3">
            <Link 
                href={currentPage > 1 ? buildUrl(currentPage - 1) : '#'}
                className={cn(
                    "px-6 py-3 text-[10px] font-bold uppercase tracking-widest border border-zinc-200 rounded-2xl transition-all",
                    currentPage === 1 ? "opacity-30 cursor-not-allowed" : "bg-white text-zinc-500 hover:border-primary hover:text-primary active:scale-95"
                )}
            >
                Prev
            </Link>
            <div className="flex items-center gap-2">
                {Array.from({ length: totalPages }).map((_, i) => (
                    <Link 
                        key={i}
                        href={buildUrl(i + 1)}
                        className={cn(
                            "w-10 h-10 flex items-center justify-center text-[10px] font-bold border rounded-xl transition-all",
                            currentPage === i + 1 
                                ? "bg-secondary text-white border-secondary shadow-lg shadow-secondary/10 italic scale-110" 
                                : "bg-white text-zinc-400 border-zinc-100 hover:border-zinc-200"
                        )}
                    >
                        {i + 1}
                    </Link>
                ))}
            </div>
            <Link 
                href={currentPage < totalPages ? buildUrl(currentPage + 1) : '#'}
                className={cn(
                    "px-6 py-3 text-[10px] font-bold uppercase tracking-widest border border-zinc-200 rounded-2xl transition-all",
                    currentPage === totalPages ? "opacity-30 cursor-not-allowed" : "bg-white text-zinc-500 hover:border-primary hover:text-primary active:scale-95"
                )}
            >
                Next
            </Link>
        </div>
    )
}
