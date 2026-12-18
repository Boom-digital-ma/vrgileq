'use server'

import { createClient, createAdminClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { addMinutes, isBefore, parseISO, format } from 'date-fns'

export async function duplicateEvent(eventId: string) {
    try {
        const adminSupabase = createAdminClient()

        // 1. Fetch original event
        const { data: original, error: fetchError } = await adminSupabase
            .from('auction_events')
            .select('*')
            .eq('id', eventId)
            .single()

        if (fetchError) throw fetchError

        // 2. Prepare new event payload (strip id & slug so trigger generates a clean unique slug)
        const { id: _, slug: _slug, created_at: __, updated_at: ___, ...clonedData } = original
        const newEventPayload = {
            ...clonedData,
            title: `${original.title} (COPY)`,
            status: 'draft',
            start_at: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString(), // Tomorrow
            ends_at: new Date(Date.now() + 8 * 24 * 60 * 60 * 1000).toISOString(), // 8 days from now
        }

        // 3. Insert new event
        const { data: newEvent, error: insertError } = await adminSupabase
            .from('auction_events')
            .insert(newEventPayload)
            .select()
            .single()

        if (insertError) throw insertError

        // 4. Optionally clone lots (Auctions) associated with this event
        const { data: originalLots } = await adminSupabase
            .from('auctions')
            .select('*, auction_images(url, is_main)')
            .eq('event_id', eventId)

        if (originalLots && originalLots.length > 0) {
            for (const lot of originalLots) {
                const { 
                    id: lot_id, 
                    slug: _l_slug,
                    created_at: l_ca, 
                    updated_at: l_ua, 
                    winner_id: l_wi, 
                    winning_notified: l_wn, 
                    status: l_s,
                    auction_images: l_images,
                    ...clonedLotData 
                } = lot

                const newLotPayload = {
                    ...clonedLotData,
                    event_id: newEvent.id,
                    status: 'draft',
                    current_price: lot.start_price || 0,
                    ends_at: newEvent.ends_at // Match new event end date
                }

                const { data: newLot, error: lotInsertError } = await adminSupabase
                    .from('auctions')
                    .insert(newLotPayload)
                    .select()
                    .single()

                if (!lotInsertError && l_images && l_images.length > 0) {
                    const imagesToInsert = l_images.map((img: any) => ({
                        auction_id: newLot.id,
                        url: img.url,
                        is_main: img.is_main
                    }))
                    await adminSupabase.from('auction_images').insert(imagesToInsert)
                }
            }
        }

        revalidatePath('/admin/events')
        return { success: true, id: newEvent.id }
    } catch (err: any) {
        console.error("EVENT DUPLICATION ERROR:", err)
        return { error: err.message || "Failed to duplicate event" }
    }
}

export async function generateEventPickupSlots({
    eventId,
    date,
    startTime,
    endTime,
    intervalMinutes,
    maxCapacity
}: {
    eventId: string
    date: string
    startTime: string
    endTime: string
    intervalMinutes: number
    maxCapacity: number
}) {
    const supabase = await createClient()

    // 1. Construct start and end datetimes
    const start = parseISO(`${date}T${startTime}:00`)
    const end = parseISO(`${date}T${endTime}:00`)

    if (isBefore(end, start)) {
        return { error: 'End time must be after start time' }
    }

    const slots = []
    let current = start

    while (isBefore(current, end)) {
        const slotEnd = addMinutes(current, intervalMinutes)
        slots.push({
            event_id: eventId,
            start_at: current.toISOString(),
            end_at: slotEnd.toISOString(),
            max_capacity: maxCapacity
        })
        current = slotEnd
    }

    // 2. Insert into DB
    const { error } = await supabase.from('pickup_slots').insert(slots)

    if (error) {
        console.error('Error generating slots:', error)
        return { error: error.message }
    }

    revalidatePath(`/admin/events/${eventId}`)
    return { success: true, count: slots.length }
}

export async function deleteEventPickupSlots(eventId: string) {
    const supabase = await createClient()
    const { error } = await supabase.from('pickup_slots').delete().eq('event_id', eventId)
    
    if (error) return { error: error.message }
    
    revalidatePath(`/admin/events/${eventId}`)
    return { success: true }
}

async function requireAdmin() {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
        return { error: 'Unauthorized: please sign in again.' }
    }

    const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()

    if (profileError || profile?.role !== 'admin') {
        return { error: 'Forbidden: administrator access required.' }
    }

    return { user }
}

export interface EventDeletionImpact {
    eventTitle: string
    eventStatus: string
    lotCount: number
    salesCount: number
    paidSalesCount: number
    totalRevenue: number
    saleIds: string[]
    auctionIds: string[]
    slotIds: string[]
}

async function computeEventDeletionImpact(eventId: string): Promise<{ data?: EventDeletionImpact; error?: string }> {
    const adminSupabase = createAdminClient()

    const [eventRes, auctionsRes, slotsRes, directSalesRes] = await Promise.all([
        adminSupabase.from('auction_events').select('id, title, status').eq('id', eventId).single(),
        adminSupabase.from('auctions').select('id').eq('event_id', eventId),
        adminSupabase.from('pickup_slots').select('id').eq('event_id', eventId),
        adminSupabase.from('sales').select('id, status, total_amount').eq('event_id', eventId),
    ])

    if (eventRes.error || !eventRes.data) {
        return { error: 'Event not found.' }
    }

    const auctionIds = (auctionsRes.data || []).map((a) => a.id)
    const slotIds = (slotsRes.data || []).map((s) => s.id)

    const salesMap = new Map<string, { id: string; status: string | null; total_amount: number | null }>()
    for (const sale of directSalesRes.data || []) {
        salesMap.set(sale.id, sale)
    }

    if (auctionIds.length > 0) {
        const [legacySalesRes, saleItemsRes] = await Promise.all([
            adminSupabase.from('sales').select('id, status, total_amount').in('auction_id', auctionIds),
            adminSupabase.from('sale_items').select('sale_id').in('auction_id', auctionIds),
        ])

        for (const sale of legacySalesRes.data || []) {
            salesMap.set(sale.id, sale)
        }

        const missingSaleIds = Array.from(
            new Set(
                (saleItemsRes.data || [])
                    .map((item) => item.sale_id)
                    .filter((id): id is string => Boolean(id) && !salesMap.has(id))
            )
        )

        if (missingSaleIds.length > 0) {
            const { data: extraSales } = await adminSupabase
                .from('sales')
                .select('id, status, total_amount')
                .in('id', missingSaleIds)

            for (const sale of extraSales || []) {
                salesMap.set(sale.id, sale)
            }
        }
    }

    const allSales = Array.from(salesMap.values())
    const paidSales = allSales.filter((s) => s.status === 'paid')
    const totalRevenue = paidSales.reduce((acc, s) => acc + Number(s.total_amount || 0), 0)

    return {
        data: {
            eventTitle: eventRes.data.title,
            eventStatus: eventRes.data.status,
            lotCount: auctionIds.length,
            salesCount: allSales.length,
            paidSalesCount: paidSales.length,
            totalRevenue,
            saleIds: allSales.map((s) => s.id),
            auctionIds,
            slotIds,
        },
    }
}

export async function getEventDeletionImpact(eventId: string) {
    try {
        const authCheck = await requireAdmin()
        if (authCheck.error) return { error: authCheck.error }

        const impact = await computeEventDeletionImpact(eventId)
        if (impact.error || !impact.data) {
            return { error: impact.error || 'Unable to inspect event dependencies.' }
        }

        const { eventTitle, eventStatus, lotCount, salesCount, paidSalesCount, totalRevenue } = impact.data
        return {
            success: true,
            data: { eventTitle, eventStatus, lotCount, salesCount, paidSalesCount, totalRevenue },
        }
    } catch (err: any) {
        console.error('EVENT DELETION IMPACT ERROR:', err)
        return { error: err.message || 'Failed to inspect event dependencies.' }
    }
}

const AUCTION_IMAGES_BUCKET = 'auction-images'
const STORAGE_PUBLIC_MARKER = `/storage/v1/object/public/${AUCTION_IMAGES_BUCKET}/`

function extractStoragePath(url?: string | null): string | null {
    if (!url || typeof url !== 'string') return null
    const idx = url.indexOf(STORAGE_PUBLIC_MARKER)
    if (idx === -1) return null
    const rawPath = url.slice(idx + STORAGE_PUBLIC_MARKER.length).split('?')[0]
    try {
        return decodeURIComponent(rawPath)
    } catch {
        return rawPath
    }
}

async function collectEventImageUrls(adminSupabase: ReturnType<typeof createAdminClient>, eventId: string): Promise<string[]> {
    const urls = new Set<string>()

    const [eventRes, auctionsRes] = await Promise.all([
        adminSupabase.from('auction_events').select('image_url').eq('id', eventId).maybeSingle(),
        adminSupabase.from('auctions').select('id, image_url').eq('event_id', eventId),
    ])

    if (eventRes.data?.image_url) urls.add(eventRes.data.image_url)

    const auctionIds: string[] = []
    for (const a of auctionsRes.data || []) {
        auctionIds.push(a.id)
        if (a.image_url) urls.add(a.image_url)
    }

    if (auctionIds.length > 0) {
        const CHUNK = 100
        for (let i = 0; i < auctionIds.length; i += CHUNK) {
            const { data: imgs } = await adminSupabase
                .from('auction_images')
                .select('url')
                .in('auction_id', auctionIds.slice(i, i + CHUNK))
            for (const img of imgs || []) {
                if (img.url) urls.add(img.url)
            }
        }
    }

    return Array.from(urls)
}

async function listEventFolderPaths(adminSupabase: ReturnType<typeof createAdminClient>, eventId: string): Promise<string[]> {
    const paths: string[] = []
    const { data: topEntries } = await adminSupabase.storage
        .from(AUCTION_IMAGES_BUCKET)
        .list(eventId, { limit: 1000 })

    if (!topEntries || topEntries.length === 0) return paths

    for (const entry of topEntries) {
        if (!entry.name) continue
        // In Supabase Storage list(), folders have id === null
        if (entry.id === null) {
            const subPath = `${eventId}/${entry.name}`
            const { data: subFiles } = await adminSupabase.storage
                .from(AUCTION_IMAGES_BUCKET)
                .list(subPath, { limit: 1000 })
            for (const f of subFiles || []) {
                if (f.name && f.id !== null) {
                    paths.push(`${subPath}/${f.name}`)
                }
            }
        } else {
            paths.push(`${eventId}/${entry.name}`)
        }
    }

    return paths
}

async function cleanupUnreferencedEventStorage(
    adminSupabase: ReturnType<typeof createAdminClient>,
    eventId: string,
    candidateUrls: string[]
): Promise<number> {
    try {
        // 1. Build full set of candidate storage paths (from DB URLs + eventId/ folder)
        const pathSet = new Set<string>()
        for (const url of candidateUrls) {
            const path = extractStoragePath(url)
            if (path) pathSet.add(path)
        }

        const folderPaths = await listEventFolderPaths(adminSupabase, eventId)
        for (const p of folderPaths) {
            pathSet.add(p)
        }

        if (pathSet.size === 0) return 0

        // 2. Safety check: exclude any path whose URL is still referenced by another event/lot (e.g., duplicated event)
        const referencedPaths = new Set<string>()
        const allPaths = Array.from(pathSet)
        const urlByPath = new Map<string, string>()
        for (const p of allPaths) {
            const { data } = adminSupabase.storage.from(AUCTION_IMAGES_BUCKET).getPublicUrl(p)
            urlByPath.set(p, data.publicUrl)
        }

        const urlsToCheck = Array.from(new Set([...candidateUrls, ...urlByPath.values()]))
        const CHECK_CHUNK = 50
        for (let i = 0; i < urlsToCheck.length; i += CHECK_CHUNK) {
            const chunk = urlsToCheck.slice(i, i + CHECK_CHUNK)
            const [refEvents, refAuctions, refImages] = await Promise.all([
                adminSupabase.from('auction_events').select('image_url').in('image_url', chunk),
                adminSupabase.from('auctions').select('image_url').in('image_url', chunk),
                adminSupabase.from('auction_images').select('url').in('url', chunk),
            ])

            for (const r of refEvents.data || []) {
                const p = extractStoragePath(r.image_url)
                if (p) referencedPaths.add(p)
            }
            for (const r of refAuctions.data || []) {
                const p = extractStoragePath(r.image_url)
                if (p) referencedPaths.add(p)
            }
            for (const r of refImages.data || []) {
                const p = extractStoragePath(r.url)
                if (p) referencedPaths.add(p)
            }
        }

        const pathsToDelete = allPaths.filter((p) => !referencedPaths.has(p))
        if (pathsToDelete.length === 0) return 0

        // 3. Delete in batches of 100
        let deletedCount = 0
        const REMOVE_CHUNK = 100
        for (let i = 0; i < pathsToDelete.length; i += REMOVE_CHUNK) {
            const chunk = pathsToDelete.slice(i, i + REMOVE_CHUNK)
            const { data, error } = await adminSupabase.storage
                .from(AUCTION_IMAGES_BUCKET)
                .remove(chunk)
            if (error) {
                console.error('STORAGE CLEANUP ERROR:', error.message)
            } else {
                deletedCount += data?.length ?? chunk.length
            }
        }

        return deletedCount
    } catch (err: any) {
        console.error('EVENT STORAGE CLEANUP EXCEPTION:', err?.message || err)
        return 0
    }
}

export async function deleteEventAction(eventId: string, force: boolean = false) {
    try {
        const authCheck = await requireAdmin()
        if (authCheck.error) return { error: authCheck.error }

        const adminSupabase = createAdminClient()

        // Capture all image URLs linked to this event BEFORE DB deletion cascades them
        const candidateImageUrls = await collectEventImageUrls(adminSupabase, eventId)

        // 1. Prefer atomic PostgreSQL RPC when deployed
        const { data: rpcData, error: rpcError } = await adminSupabase.rpc('delete_auction_event', {
            p_event_id: eventId,
            p_force: force,
        })

        const isMissingRpc =
            rpcError &&
            (rpcError.code === 'PGRST202' ||
                rpcError.code === '42883' ||
                rpcError.message?.toLowerCase().includes('could not find the function'))

        if (!rpcError && rpcData) {
            const result = rpcData as {
                success?: boolean
                blocked?: boolean
                salesCount?: number
                paidSalesCount?: number
                totalRevenue?: number
                deletedSales?: number
                error?: string
            }

            if (result.blocked) {
                return {
                    success: false,
                    blocked: true,
                    salesCount: result.salesCount || 0,
                    paidSalesCount: result.paidSalesCount || 0,
                    totalRevenue: Number(result.totalRevenue || 0),
                    error: result.error,
                }
            }

            if (!result.success) {
                return { error: result.error || 'Failed to delete event.' }
            }

            const deletedImages = await cleanupUnreferencedEventStorage(
                adminSupabase,
                eventId,
                candidateImageUrls
            )

            revalidatePath('/admin/events')
            revalidatePath('/admin/sales')
            revalidatePath('/admin/auctions')
            revalidatePath('/admin/logistics')
            revalidatePath('/admin')

            return { success: true, deletedSales: result.deletedSales || 0, deletedImages }
        }

        if (rpcError && !isMissingRpc) {
            throw rpcError
        }

        // 2. Fallback path when the SQL migration has not yet been applied
        const impactRes = await computeEventDeletionImpact(eventId)
        if (impactRes.error || !impactRes.data) {
            return { error: impactRes.error || 'Event not found.' }
        }

        const { salesCount, paidSalesCount, totalRevenue, saleIds, auctionIds, slotIds } = impactRes.data

        if (salesCount > 0 && !force) {
            return {
                success: false,
                blocked: true,
                salesCount,
                paidSalesCount,
                totalRevenue,
                error: `Cannot delete event with ${salesCount} associated invoice(s). Use Force Delete to permanently remove both the event and its invoices.`,
            }
        }

        if (force) {
            if (auctionIds.length > 0) {
                const { error: itemsByAuctionErr } = await adminSupabase
                    .from('sale_items')
                    .delete()
                    .in('auction_id', auctionIds)
                if (itemsByAuctionErr) throw itemsByAuctionErr
            }

            if (saleIds.length > 0) {
                const { error: itemsBySaleErr } = await adminSupabase
                    .from('sale_items')
                    .delete()
                    .in('sale_id', saleIds)
                if (itemsBySaleErr) throw itemsBySaleErr

                const { error: salesDeleteErr } = await adminSupabase
                    .from('sales')
                    .delete()
                    .in('id', saleIds)
                if (salesDeleteErr) throw salesDeleteErr
            }
        }

        if (slotIds.length > 0) {
            const { error: detachSlotsErr } = await adminSupabase
                .from('sales')
                .update({ pickup_slot_id: null })
                .in('pickup_slot_id', slotIds)
            if (detachSlotsErr) throw detachSlotsErr
        }

        const { error: deleteEventErr } = await adminSupabase
            .from('auction_events')
            .delete()
            .eq('id', eventId)

        if (deleteEventErr) throw deleteEventErr

        const deletedImages = await cleanupUnreferencedEventStorage(
            adminSupabase,
            eventId,
            candidateImageUrls
        )

        revalidatePath('/admin/events')
        revalidatePath('/admin/sales')
        revalidatePath('/admin/auctions')
        revalidatePath('/admin/logistics')
        revalidatePath('/admin')

        return { success: true, deletedSales: force ? saleIds.length : 0, deletedImages }
    } catch (err: any) {
        console.error('EVENT DELETION ERROR:', err)
        return { error: err.message || 'Failed to delete event.' }
    }
}
