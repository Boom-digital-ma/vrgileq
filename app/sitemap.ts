import { MetadataRoute } from 'next'
import { createAdminClient } from '@/lib/supabase/server'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://virginialiquidation.vercel.app'
  const supabase = createAdminClient()

  // 1. Static Routes
  const staticRoutes = [
    '',
    '/how-it-works',
    '/blog',
    '/about',
    '/contact',
    '/privacy',
    '/terms',
    '/bid-terms',
    '/pickup-information',
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: 'daily' as const,
    priority: route === '' ? 1 : 0.8,
  }))

  // 2. Fetch all live/public events
  const { data: events } = await supabase
    .from('auction_events')
    .select('id, slug, created_at')
    .neq('status', 'draft')

  const eventRoutes = (events || []).map((event) => ({
    url: `${baseUrl}/events/${event.slug || event.id}`,
    lastModified: new Date(event.created_at || Date.now()),
    changeFrequency: 'hourly' as const,
    priority: 0.7,
  }))

  // 3. Fetch all live auctions (lots) belonging to non-draft events
  const { data: lots } = await supabase
    .from('auctions')
    .select('id, slug, created_at, auction_events!inner(status)')
    .eq('status', 'live')
    .neq('auction_events.status', 'draft')

  const lotRoutes = (lots || []).map((lot) => ({
    url: `${baseUrl}/auctions/${lot.slug || lot.id}`,
    lastModified: new Date(lot.created_at || Date.now()),
    changeFrequency: 'hourly' as const,
    priority: 0.6,
  }))

  return [...staticRoutes, ...eventRoutes, ...lotRoutes]
}
