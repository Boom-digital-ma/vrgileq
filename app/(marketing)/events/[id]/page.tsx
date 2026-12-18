import { createClient, createAdminClient } from '@/lib/supabase/server'
import { notFound, permanentRedirect } from 'next/navigation'
import AuctionGrid from '@/components/auction/AuctionGrid'
import { ShieldCheck, Info, Timer, LayoutGrid, Calendar, Gavel, ArrowRight, ChevronRight, SlidersHorizontal, MapPin, Package, Clock, Lock } from 'lucide-react'
import RegistrationButton from '@/components/auction/RegistrationButton'
import EventStatusBadge from '@/components/auction/EventStatusBadge'
import EventReminderButton from '@/components/auction/EventReminderButton'
import EventWatchlistDrawer from '@/components/auction/EventWatchlistDrawer'
import EventWonDrawer from '@/components/auction/EventWonDrawer'
import EventBroadcastProvider from '@/components/auction/EventBroadcastProvider'
import ProtocolCards from '@/components/auction/ProtocolCards'
import ImageGallery from '@/components/auction/ImageGallery'
import ResetFiltersButton from '@/components/auction/ResetFiltersButton'
import Link from 'next/link'
import Image from 'next/image'
import { cn, isUuid } from '@/lib/utils'
import { Metadata } from 'next'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const supabase = await createClient()
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://virginialiquidation.vercel.app'
  const query = supabase
    .from('auction_events')
    .select('id, slug, title, description, status')
    .neq('status', 'draft')

  const { data: event } = await (isUuid(id) ? query.eq('id', id) : query.eq('slug', id)).maybeSingle()
  const canonicalUrl = event ? `${baseUrl}/events/${event.slug || event.id}` : undefined
  
  return {
    title: event?.title || "Auction Event",
    description: event?.description?.slice(0, 160) || "Participate in this auction event at Virginia Liquidation.",
    ...(canonicalUrl
      ? {
          alternates: { canonical: canonicalUrl },
          openGraph: { url: canonicalUrl },
        }
      : {}),
  }
}

export default async function EventPage({ 
    params,
    searchParams
}: { 
    params: Promise<{ id: string }>,
    searchParams: Promise<{ category?: string, page?: string }>
}) {
  const { id } = await params
  const { category, page } = await searchParams
  const currentPage = parseInt(page || '1')
  const PAGE_SIZE = 12
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  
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

  // 1. Fetch event details (supports both SEO slug and legacy UUID) & global bidding settings
  const eventLookup = fetchClient.from('auction_events').select('*')
  const [{ data: event }, { data: siteSettings }] = await Promise.all([
    (isUuid(id) ? eventLookup.eq('id', id) : eventLookup.eq('slug', id)).maybeSingle(),
    supabase
      .from('site_settings')
      .select('min_bid_increment')
      .eq('id', 'global')
      .maybeSingle(),
  ])
  const minBidIncrement = siteSettings?.min_bid_increment != null ? Number(siteSettings.min_bid_increment) : 0.50

  if (!event) notFound()
  if (!isAdmin && event.status === 'draft') notFound()

  // Permanent 301 redirect from legacy UUID URL to canonical SEO slug
  if (event.slug && id !== event.slug) {
    const qs = new URLSearchParams()
    if (category) qs.set('category', category)
    if (page) qs.set('page', page)
    const querySuffix = qs.toString() ? `?${qs.toString()}` : ''
    permanentRedirect(`/events/${event.slug}${querySuffix}`)
  }

  const eventId = event.id
  const eventSlug = event.slug || event.id

  // 2. Fetch categories present in THIS event
  const { data: eventCategories } = await fetchClient
    .from('auctions')
    .select('categories(id, name)')
    .eq('event_id', eventId)
    .not('category_id', 'is', null)

  const uniqueCategories = Array.from(new Set(eventCategories?.map(c => JSON.stringify(c.categories))))
    .map(s => JSON.parse(s))
    .sort((a, b) => a.name.localeCompare(b.name))

  // 3. Fetch lots
  let query = fetchClient
    .from('auctions')
    .select('*, categories(name), bids(count), auction_images(url), auction_events(location, start_at), lot_number', { count: 'exact' })
    .eq('event_id', eventId)

  if (category) {
    query = query.eq('category_id', category)
  }

  const from = (currentPage - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1

  const { data: lots, count } = await query
    .order('display_order', { ascending: true, nullsFirst: false })
    .order('lot_number', { ascending: true })
    .range(from, to)

  const totalPages = Math.ceil((count || 0) / PAGE_SIZE)

  // 4. Fetch User Bids for these lots (for Proxy Indicators)
  let userBidsMap = new Map();
  if (user && lots && lots.length > 0) {
      const lotIds = lots.map(l => l.id);
      const { data: userBids } = await supabase
        .from('bids')
        .select('auction_id, max_amount, amount')
        .eq('user_id', user.id)
        .in('auction_id', lotIds)
        .order('amount', { ascending: false });
      
      userBids?.forEach((b: any) => {
        if (!userBidsMap.has(b.auction_id)) {
            userBidsMap.set(b.auction_id, b);
        }
      });
  }

  const mappedLots = lots?.map(lot => {
    const userBid = userBidsMap.get(lot.id);
    
    // Extract and sort gallery images, but always keep the explicitly chosen image_url (main image) first!
    const sortedGallery = (lot.auction_images?.map((i: any) => i.url) || [])
        .sort((a: string, b: string) => a.localeCompare(b, undefined, { numeric: true }));

    const allImages = [
        ...(lot.image_url ? [lot.image_url] : []),
        ...sortedGallery
    ].filter((v, i, a) => a.indexOf(v) === i);

    return {
        id: lot.id,
        slug: lot.slug,
        event_id: lot.event_id,
        lotNumber: lot.lot_number,
        title: lot.title,
        supplier: lot.categories?.name || "",
        price: Number(lot.current_price),
        endsAt: lot.ends_at,
        startAt: (lot.auction_events as any)?.start_at,
        image: allImages[0] || "/images/placeholder.jpg",
        images: allImages,
        bidCount: lot.bids?.[0]?.count || 0,
        pickupLocation: (lot.auction_events as any)?.location,
        description: lot.description,
        minIncrement: Number(lot.min_increment),
        userMaxBid: userBid?.max_amount,
        userCurrentBid: userBid?.amount,
        winner_id: lot.winner_id,
        status: lot.status,
        eventStatus: event.status,
        manufacturer: lot.manufacturer,
        model: lot.model
    };
  }) || []

  const isComingSoon = event.status === 'coming_soon';
  const isUpcoming = isComingSoon || event.status === 'scheduled' || (event.status === 'live' && new Date(event.start_at) > new Date());
  const isEnded = !isComingSoon && event.status !== 'draft' && (event.status === 'closed' || (event.status !== 'live' && new Date(event.ends_at) <= new Date()));

  // JSON-LD Structured Data for Event
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    "name": event.title,
    "startDate": event.start_at,
    "endDate": event.ends_at,
    "eventStatus": isEnded ? "https://schema.org/EventScheduled" : "https://schema.org/EventMovedOnline",
    "eventAttendanceMode": "https://schema.org/OnlineEventAttendanceMode",
    "location": {
      "@type": "VirtualLocation",
      "url": `${process.env.NEXT_PUBLIC_SITE_URL || 'https://virginialiquidation.vercel.app'}/events/${eventSlug}`
    },
    "image": [event.image_url].filter(Boolean),
    "description": event.description,
    "organizer": {
      "@type": "Organization",
      "name": "Virginia Liquidation",
      "url": "https://virginialiquidation.com"
    },
    "offers": {
      "@type": "Offer",
      "url": `${process.env.NEXT_PUBLIC_SITE_URL || 'https://virginialiquidation.vercel.app'}/events/${eventSlug}`,
      "price": event.deposit_amount || "0",
      "priceCurrency": "USD",
      "availability": "https://schema.org/InStock"
    }
  };

  return (
    <div className="bg-zinc-50 pb-12 font-sans antialiased text-secondary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      
      {/* ADMIN PREVIEW INDICATOR */}
      {isAdmin && event.status === 'draft' && (
          <div className="bg-secondary text-white py-2 text-center text-[11px] font-bold uppercase tracking-wider border-b border-teal-500/30">
              <span className="text-teal-400">Preview Mode:</span> This event is a draft and not visible to the public.
          </div>
      )}

      <div className="mx-auto max-w-7xl px-6 py-8 md:py-10">
        
        {/* REFINED HEADER SECTION */}
        <div className="mb-8">
            <div className="flex flex-col items-start gap-6 md:flex-row md:items-center">
                {/* Thumbnail */}
                {event.image_url && (
                    <div className="group relative h-40 w-40 shrink-0 overflow-hidden rounded-3xl border border-zinc-200 shadow-lg md:h-52 md:w-52">
                        <Image src={event.image_url} alt={event.title} fill className="object-cover transition-transform duration-700 group-hover:scale-105" />
                        <div className="absolute inset-0 ring-1 ring-inset ring-black/10 rounded-3xl" />
                    </div>
                )}
                
                <div className="flex-1 space-y-3.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="h-[1px] w-6 bg-primary" />
                        <EventStatusBadge 
                            eventId={event.id}
                            initialStatus={event.status}
                            startAt={event.start_at}
                            endsAt={event.ends_at}
                        />
                        {!isEnded && (
                            <EventReminderButton eventId={event.id} startAt={event.start_at} isUpcoming={isUpcoming} variant="page" />
                        )}
                    </div>
                    <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-secondary leading-[1.1] font-display">
                        {event.title}
                    </h1>
                    {event.description && (
                        <p className="text-zinc-600 font-normal text-sm md:text-base leading-relaxed max-w-2xl">
                            {event.description}
                        </p>
                    )}
                    <div className="flex flex-wrap gap-2.5 pt-1">
                        <div className="flex items-center gap-2 text-xs font-medium text-zinc-600 bg-white px-3.5 py-2 rounded-xl border border-zinc-200/80 shadow-xs">
                            <MapPin size={14} className="text-primary shrink-0" />
                            <span>{event.location}</span>
                        </div>
                        <Link
                            href="/bid-terms"
                            className="flex items-center gap-2 text-xs font-medium text-zinc-600 bg-white px-3.5 py-2 rounded-xl border border-zinc-200/80 shadow-xs hover:border-primary/40 hover:text-primary transition-colors"
                        >
                            <Clock size={14} className="text-primary shrink-0" />
                            <span>Official Rules</span>
                        </Link>
                    </div>
                </div>
            </div>
        </div>

        {/* RULES CARDS GRID (Reactive) */}
        <ProtocolCards
          event={{
            id: event.id,
            start_at: event.start_at,
            ends_at: event.ends_at,
            deposit_amount: Number(event.deposit_amount),
            status: event.status
          }}
          hasLots={(count || 0) > 0 || Boolean(category)}
        />

        {/* FULL WIDTH CATALOG SECTION */}
        <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-4 md:flex-row md:items-center">
                <div className="flex items-center gap-3.5">
                    <div className="bg-primary/10 p-2.5 rounded-2xl text-primary">
                        <LayoutGrid size={22} />
                    </div>
                    <div>
                        <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-secondary font-display">Catalog</h2>
                        <p className="text-xs font-medium text-zinc-500">
                           {count === 0 ? "Catalog coming soon" : `${count} ${count === 1 ? "lot" : "lots"} available`}
                        </p>
                    </div>
                </div>

                <nav className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0">
                    <ResetFiltersButton id={eventSlug} isActive={!category} />
                    {uniqueCategories.map((cat: any) => {
                        const isActive = category === cat.id;
                        return (
                            <Link 
                                key={cat.id}
                                href={isActive ? `/events/${eventSlug}` : `/events/${eventSlug}?category=${cat.id}`}
                                className={cn(
                                    "px-4 py-2 text-xs font-semibold border rounded-xl transition-all whitespace-nowrap",
                                    isActive ? "bg-secondary text-white border-secondary shadow-sm" : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300 hover:text-secondary"
                                )}
                            >
                                {cat.name}
                            </Link>
                        )
                    })}
                </nav>
            </div>

            <AuctionGrid 
                products={mappedLots} 
                user={user} 
                eventId={eventId} 
                categoryId={category}
                initialTotalCount={count || 0}
                hidePersonalFilters={isEnded}
                minBidIncrement={minBidIncrement}
            />
        </div>

      </div>

      {/* Floating Drawers */}
      {!isEnded && <EventWatchlistDrawer eventId={eventId} user={user} />}
      <EventBroadcastProvider eventId={eventId} />
      <EventWonDrawer eventId={eventId} user={user} />
    </div>
  )
}
