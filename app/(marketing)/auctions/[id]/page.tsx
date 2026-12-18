import { createClient, createAdminClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import AuctionDetailsRealtime from '@/components/auction/AuctionDetailsRealtime'
import EventBroadcastProvider from '@/components/auction/EventBroadcastProvider'
import { Metadata } from 'next'

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const { id } = await params
  const supabase = await createClient()
  const { data: lot } = await supabase
    .from('auctions')
    .select('title, description, status, auction_events(status)')
    .eq('id', id)
    .maybeSingle()

  const parentEvent = Array.isArray(lot?.auction_events) ? lot.auction_events[0] : lot?.auction_events
  const isDraft = !lot || lot.status === 'draft' || parentEvent?.status === 'draft'
  
  return {
    title: isDraft ? "Lot Detail" : (lot.title || "Lot Detail"),
    description: isDraft
      ? "Bid on this industrial asset at Virginia Liquidation."
      : (lot.description?.slice(0, 160) || "Bid on this industrial asset at Virginia Liquidation."),
  }
}

export default async function AuctionDetailPage({ params }: { params: { id: string } }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  let isAdmin = false
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    isAdmin = profile?.role === 'admin'
  }

  // If admin, use admin client to bypass RLS for previewing drafts
  const fetchClient = isAdmin ? createAdminClient() : supabase

  const { data: lot } = await fetchClient
    .from('auctions')
    .select(`
      *,
      auction_events(id, title, location, ends_at, start_at, status),
      categories(name),
      auction_images(*)
    `)
    .eq('id', id)
    .single()

  if (!lot) notFound()

  const parentEvent = Array.isArray(lot.auction_events) ? lot.auction_events[0] : lot.auction_events
  const isDraftLot = lot.status === 'draft' || parentEvent?.status === 'draft'

  // Block public access to draft lots or lots inside a draft event
  if (!isAdmin && isDraftLot) {
    notFound()
  }

  const [{ data: bids }, { data: siteSettings }] = await Promise.all([
    fetchClient
      .from('bids')
      .select('*')
      .eq('auction_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('site_settings')
      .select('min_bid_increment')
      .eq('id', 'global')
      .maybeSingle(),
  ])
  const minBidIncrement = siteSettings?.min_bid_increment != null ? Number(siteSettings.min_bid_increment) : 0.50

  // JSON-LD Structured Data for Product
  const jsonLd = {
    "@context": "https://schema.org/",
    "@type": "Product",
    "name": lot.title,
    "image": [lot.image_url, ...(lot.auction_images?.map((img: any) => img.url) || [])].filter(Boolean),
    "description": lot.description,
    "sku": lot.id,
    "mpn": lot.model || lot.lot_number,
    "brand": {
      "@type": "Brand",
      "name": lot.manufacturer || "Industrial"
    },
    "offers": {
      "@type": "Offer",
      "url": `${process.env.NEXT_PUBLIC_SITE_URL || 'https://virginialiquidation.vercel.app'}/auctions/${lot.id}`,
      "priceCurrency": "USD",
      "price": lot.current_price,
      "availability": lot.status === 'live' ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      "priceValidUntil": lot.ends_at,
    }
  };

  return (
    <div className="bg-white font-sans antialiased text-secondary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      
      {isAdmin && isDraftLot && (
        <div className="bg-secondary text-white py-2 text-center text-[10px] font-black uppercase tracking-[0.3em] border-b border-teal-500/30">
          <span className="text-teal-400">Preview Mode:</span> This lot belongs to a draft event and is not visible to the public.
        </div>
      )}

      {/* Back Navigation Bar */}
      <div className="border-b border-zinc-100 bg-white sticky top-16 z-30">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
            <Link href={`/events/${lot.event_id}`} className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.3em] text-zinc-400 hover:text-primary transition-all group">
                <ArrowLeft size={14} className="group-hover:-translate-x-1 transition-transform" />
                Back to Event
            </Link>
        </div>
      </div>

      <EventBroadcastProvider eventId={lot.event_id} />
      <AuctionDetailsRealtime
        initialLot={lot}
        initialBids={bids || []}
        minBidIncrement={minBidIncrement}
        initialIsEnded={
          parentEvent?.status !== 'coming_soon' &&
          !isDraftLot &&
          (lot.status === 'sold' || lot.status === 'ended' || new Date(lot.ends_at) <= new Date())
        }
      />
    </div>
  )
}
