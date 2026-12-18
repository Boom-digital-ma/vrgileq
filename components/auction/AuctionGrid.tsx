"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import AuctionCard, { Product } from "./AuctionCard";
import { createClient } from "@/lib/supabase/client";
import { fetchLots } from "@/app/actions/lots";
import { Loader2, PackageSearch, Search, X, Star, Gavel, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";

interface AuctionGridProps {
  products: Product[];
  user: any;
  eventId?: string;
  categoryId?: string;
  searchQuery?: string;
  initialTotalCount?: number;
  status?: string | string[] | null;
  hidePersonalFilters?: boolean;
  minBidIncrement?: number;
}

export default function AuctionGrid({ 
    products, 
    user: initialUser, 
    eventId, 
    categoryId, 
    searchQuery: initialSearchQuery = "",
    initialTotalCount = 0,
    status = null, // Default to null (all statuses)
    hidePersonalFilters = false,
    minBidIncrement = 0.50
}: AuctionGridProps) {
  const [items, setItems] = useState<Product[]>(products);
  const [user, setUser] = useState(initialUser);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(initialTotalCount > products.length);
  const [watchedLotIds, setWatchedLotIds] = useState<Set<string>>(new Set());
  const [biddedLotIds, setBiddedLotIds] = useState<Set<string>>(new Set());
  const [userBidsMap, setUserBidsMap] = useState<Record<string, { amount: number, max_amount: number }>>({});
  
  // Local filter states
  const [localSearchQuery, setLocalSearchQuery] = useState(initialSearchQuery);
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(initialSearchQuery);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [showBiddedOnly, setShowBiddedOnly] = useState(false);
  const [wonCount, setWonCount] = useState(0);
  const [resetKey, setResetKey] = useState(0);
  
  const mountedRef = useRef(false);
  const prevWatchedIdsRef = useRef(watchedLotIds);
  const prevBiddedIdsRef = useRef(biddedLotIds);
  const observerTarget = useRef<HTMLDivElement>(null);
  
  // Memoize Supabase to prevent recreating listeners unnecessarily
  const supabase = useMemo(() => createClient(), []);

  // Fetch watched and bidded lot IDs once on mount/user change
  useEffect(() => {
    if (!user) {
        setWatchedLotIds(new Set<string>());
        setBiddedLotIds(new Set<string>());
        return;
    }
    async function fetchUserData() {
        try {
            const [watchRes, bidRes] = await Promise.all([
                supabase.from('watchlist').select('auction_id').eq('user_id', user.id),
                supabase.from('bids').select('auction_id, amount, max_amount').eq('user_id', user.id)
            ]);

            let watchIds: string[] = Array.from(new Set((watchRes.data || []).map((w: any) => w.auction_id as string)));
            let bidIds: string[] = Array.from(new Set((bidRes.data || []).map((b: any) => b.auction_id as string)));

            // 2. If we are on an event page, filter these IDs to only keep those belonging to this event
            if (eventId && (watchIds.length > 0 || bidIds.length > 0)) {
                const allIds = Array.from(new Set([...watchIds, ...bidIds]));
                
                // Fetch the event_id for all these lots
                const { data: validAuctions, error: validErr } = await supabase
                    .from('auctions')
                    .select('id')
                    .eq('event_id', eventId)
                    .in('id', allIds);

                if (!validErr && validAuctions) {
                    const validIds = new Set(validAuctions.map((a: any) => a.id));
                    watchIds = watchIds.filter(id => validIds.has(id));
                    bidIds = bidIds.filter(id => validIds.has(id));
                }
            }

            const map: Record<string, { amount: number, max_amount: number }> = {};
            (bidRes.data || []).forEach((b: any) => {
                map[b.auction_id] = { amount: b.amount, max_amount: b.max_amount };
            });
            setUserBidsMap(map);

            setWatchedLotIds(new Set<string>(watchIds));
            setBiddedLotIds(new Set<string>(bidIds));

        } catch (err) {
            console.error("[AuctionGrid] Error fetching user data:", err);
        }
    }
    fetchUserData();
  }, [user, supabase]);

  // Listen to global watchlist update events to keep status in sync in real-time
  useEffect(() => {
    const handleWatchlistUpdate = (e: Event) => {
        const customEvent = e as CustomEvent;
        if (customEvent.detail) {
            const { lotId, isWatched } = customEvent.detail;
            setWatchedLotIds(prev => {
                const next = new Set(prev);
                if (isWatched) {
                    next.add(lotId);
                } else {
                    next.delete(lotId);
                }
                return next;
            });
        }
    };
    window.addEventListener('watchlist-updated', handleWatchlistUpdate);
    return () => window.removeEventListener('watchlist-updated', handleWatchlistUpdate);
  }, []);

  // Sync user session once
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: any, session: any) => {
        if (session?.user?.id !== user?.id) {
            setUser(session?.user ?? null);
        }
    });
    return () => subscription.unsubscribe();
  }, [supabase, user?.id]);

  // Debounce search query input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchQuery(localSearchQuery);
    }, 300);
    return () => clearTimeout(handler);
  }, [localSearchQuery]);

  // Reset local filters on category/event changes (from prop tabs)
  useEffect(() => {
    setLocalSearchQuery("");
    setShowFavoritesOnly(false);
  }, [categoryId, eventId]);

  useEffect(() => {
    const handleReset = () => {
        setLocalSearchQuery('');
        setShowFavoritesOnly(false);
        setShowBiddedOnly(false);
        setResetKey(prev => prev + 1);
    };
    window.addEventListener('reset-auction-grid', handleReset);
    return () => window.removeEventListener('reset-auction-grid', handleReset);
  }, []);

  // Listen for won items count from EventWonDrawer
  useEffect(() => {
    const handleWonCount = (e: any) => setWonCount(e.detail.count);
    window.addEventListener('won-count-updated', handleWonCount);
    return () => window.removeEventListener('won-count-updated', handleWonCount);
  }, []);

  // Sync with initial props if filters change (Reset state)
  const gridKey = `${eventId}-${categoryId}-${initialSearchQuery}-${JSON.stringify(status)}-${resetKey}`;
  useEffect(() => {
    setItems(products);
    setPage(1);
    setHasMore(initialTotalCount > products.length);
  }, [gridKey]);

  // Sync fresh server props (such as updated prices, winner_id, and userMaxBid proxy limit)
  // into existing grid items without resetting pagination or filters
  useEffect(() => {
    setItems(prevItems => 
      prevItems.map(prev => {
        const fresh = products.find(p => p.id === prev.id);
        if (!fresh) return prev;
        return {
          ...prev,
          price: fresh.price,
          winner_id: fresh.winner_id,
          userMaxBid: fresh.userMaxBid,
          userCurrentBid: fresh.userCurrentBid,
          bidCount: fresh.bidCount,
          endsAt: fresh.endsAt
        };
      })
    );
  }, [products]);

  // Reactive filtering effect (Search + Favorites Only + Bidded Only)
  useEffect(() => {
    let isCurrent = true;
    
    // Check if the only thing that changed was the watchedLotIds or biddedLotIds
    const isWatchedIdsChanged = prevWatchedIdsRef.current !== watchedLotIds;
    prevWatchedIdsRef.current = watchedLotIds;
    const isBiddedIdsChanged = prevBiddedIdsRef.current !== biddedLotIds;
    prevBiddedIdsRef.current = biddedLotIds;
    
    if (!showFavoritesOnly && isWatchedIdsChanged && !showBiddedOnly) {
        return;
    }
    if (!showBiddedOnly && isBiddedIdsChanged && !showFavoritesOnly) {
        return;
    }

    async function applyFilters() {
        setLoading(true);
        try {
            if (showFavoritesOnly || showBiddedOnly) {
                let targetIds = new Set<string>();
                if (showFavoritesOnly && showBiddedOnly) {
                    targetIds = new Set([...watchedLotIds].filter(x => biddedLotIds.has(x)));
                } else if (showFavoritesOnly) {
                    targetIds = watchedLotIds;
                } else {
                    targetIds = biddedLotIds;
                }

                if (targetIds.size === 0) {
                    if (isCurrent) {
                        setItems([]);
                        setHasMore(false);
                    }
                    return;
                }
                
                let query = supabase
                    .from('auctions')
                    .select('*, categories(name), bids(count), auction_images(url), auction_events(location, start_at)')
                    .in('id', Array.from(targetIds))
                    .order('display_order', { ascending: true, nullsFirst: false })
                    .order('lot_number', { ascending: true });

                if (eventId) {
                    query = query.eq('event_id', eventId);
                }
                
                const { data: lots, error } = await query;

                if (error) throw error;

                const mapped = (lots || []).map((lot: any) => {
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
                        startAt: lot.auction_events?.start_at,
                        image: allImages[0] || "/images/placeholder.jpg",
                        images: allImages,
                        bidCount: lot.bids?.[0]?.count || 0,
                        pickupLocation: lot.auction_events?.location,
                        description: lot.description,
                        minIncrement: Number(lot.min_increment),
                        winner_id: lot.winner_id,
                        manufacturer: lot.manufacturer,
                        model: lot.model,
                        userCurrentBid: userBidsMap[lot.id]?.amount,
                        userMaxBid: userBidsMap[lot.id]?.max_amount
                    };
                });

                let finalLots = mapped;
                if (debouncedSearchQuery) {
                    const q = debouncedSearchQuery.toLowerCase().trim();
                    finalLots = mapped.filter((l: any) => 
                        l.title?.toLowerCase()?.includes(q) || 
                        l.description?.toLowerCase()?.includes(q) ||
                        (l.lotNumber && l.lotNumber.toString() === q)
                    );
                }

                if (isCurrent) {
                    setItems(finalLots);
                    setHasMore(false);
                }
            } else {
                if (debouncedSearchQuery === initialSearchQuery) {
                    if (isCurrent) {
                        setItems(products);
                        setPage(1);
                        setHasMore(initialTotalCount > products.length);
                    }
                } else {
                    const result = await fetchLots({
                        eventId,
                        categoryId,
                        searchQuery: debouncedSearchQuery,
                        page: 1,
                        pageSize: 12,
                        status
                    });

                    if (isCurrent) {
                        setItems(result.lots || []);
                        setPage(1);
                        setHasMore(result.hasMore);
                    }
                }
            }
        } catch (err) {
            console.error("Filter error:", err);
        } finally {
            if (isCurrent) setLoading(false);
        }
    }

    if (mountedRef.current) {
        applyFilters();
    } else {
        mountedRef.current = true;
    }

    return () => {
        isCurrent = false;
    };
  }, [debouncedSearchQuery, showFavoritesOnly, showBiddedOnly, categoryId, eventId, status, watchedLotIds, biddedLotIds, userBidsMap, supabase]);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore || showFavoritesOnly) return;
    
    setLoading(true);
    const nextPage = page + 1;
    
    try {
        const result = await fetchLots({
            eventId,
            categoryId,
            searchQuery: debouncedSearchQuery,
            page: nextPage,
            pageSize: 12,
            status
        });

        if (result.lots && result.lots.length > 0) {
            setItems(prev => {
                const existingIds = new Set(prev.map(i => i.id));
                const newItems = result.lots.filter(i => !existingIds.has(i.id));
                return [...prev, ...newItems];
            });
            setPage(nextPage);
            setHasMore(result.hasMore);
        } else {
            setHasMore(false);
        }
    } catch (err) {
        console.error("[INFINITE_SCROLL] Error loading more:", err);
    } finally {
        setLoading(false);
    }
  }, [page, loading, hasMore, showFavoritesOnly, eventId, categoryId, debouncedSearchQuery, status, items.length, initialTotalCount]);

  // Intersection Observer for Automatic Loading
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading) {
          loadMore();
        }
      },
      { threshold: 0.1, rootMargin: '200px' }
    );

    const currentTarget = observerTarget.current;
    if (currentTarget) {
      observer.observe(currentTarget);
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget);
      }
    };
  }, [loadMore, hasMore, loading]);

  // Real-time listener — DOM events from EventBroadcastProvider + postgres_changes for status
  useEffect(() => {
    const handleAuctionUpdate = (e: Event) => {
      const payload = (e as CustomEvent).detail;
      setItems(prevItems => prevItems.map(item => {
        if (item.id === payload.id) {
          return {
            ...item,
            price: Number(payload.current_price),
            endsAt: payload.ends_at,
            winner_id: payload.winner_id
          };
        }
        return item;
      }));
    };

    const handleBidNew = (e: Event) => {
      const payload = (e as CustomEvent).detail;
      setItems(prevItems => {
          const targetItemIndex = prevItems.findIndex(i => i.id === payload.auction_id);
          if (targetItemIndex === -1) return prevItems;

          const newItems = [...prevItems];
          const item = { ...newItems[targetItemIndex] };
          const isMyBid = user && payload.user_id === user.id;

          newItems[targetItemIndex] = {
              ...item,
              bidCount: (item.bidCount || 0) + 1,
              price: Math.max(item.price, Number(payload.amount)),
              winner_id: payload.status === 'active' ? payload.user_id : item.winner_id,
              userMaxBid: (isMyBid && payload.max_amount) ? Number(payload.max_amount) : item.userMaxBid,
              userCurrentBid: isMyBid ? Number(payload.amount) : item.userCurrentBid
          };
          return newItems;
      });
    };

    window.addEventListener('auction:update', handleAuctionUpdate);
    window.addEventListener('bid:new', handleBidNew);

    // Keep postgres_changes for auction status changes (sold/ended from Edge Function)
    const channelId = eventId ? `grid-${eventId}` : `grid-global`;
    const channel = supabase.channel(channelId)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'auctions',
        ...(eventId ? { filter: `event_id=eq.${eventId}` } : {})
      }, (payload: any) => {
        const status = payload.new.status;
        if (status === 'sold' || status === 'ended') {
          setItems(prevItems => prevItems.map(item => {
            if (item.id === payload.new.id) {
              return { ...item, price: Number(payload.new.current_price), winner_id: payload.new.winner_id };
            }
            return item;
          }));
        }
      })
      .subscribe();

    return () => {
      window.removeEventListener('auction:update', handleAuctionUpdate);
      window.removeEventListener('bid:new', handleBidNew);
      supabase.removeChannel(channel);
    };
  }, [eventId, supabase, user?.id]);

  return (
    <div className="flex flex-col gap-7">
        {/* Toolbar: Search & Watchlist Filter */}
        <div className="flex flex-col sm:flex-row gap-3.5 items-center justify-between bg-white border border-zinc-200/80 rounded-2xl p-3.5 shadow-xs">
            {/* Search Input */}
            <div className="relative w-full sm:max-w-md group">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 group-focus-within:text-primary transition-colors h-4 w-4" />
                <input 
                    type="text"
                    placeholder="Search catalog by keyword or lot number..."
                    value={localSearchQuery}
                    onChange={(e) => setLocalSearchQuery(e.target.value)}
                    className="w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl pl-10 pr-10 text-sm font-medium text-secondary placeholder:text-zinc-400 focus:outline-none focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10 transition-all font-sans"
                />
                {localSearchQuery && (
                    <button 
                        type="button"
                        onClick={() => setLocalSearchQuery("")}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-secondary transition-colors"
                    >
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>

            {/* Filter toggles */}
            {user && !hidePersonalFilters && (
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                        type="button"
                        onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
                        className={cn(
                            "flex items-center gap-2 px-4 h-11 rounded-xl text-xs font-semibold border transition-all flex-1 sm:flex-none justify-center active:scale-[0.98]",
                            showFavoritesOnly 
                                ? "bg-amber-500 text-white border-amber-500 shadow-sm" 
                                : watchedLotIds.size > 0
                                    ? "bg-amber-50/70 border-amber-200 text-amber-700 hover:bg-amber-100"
                                    : "bg-white text-zinc-500 border-zinc-200 hover:border-zinc-300"
                        )}
                    >
                        <Star 
                            size={14} 
                            className={cn(
                                showFavoritesOnly ? "fill-white text-white" : "",
                                !showFavoritesOnly && watchedLotIds.size > 0 ? "fill-amber-500 text-amber-500" : ""
                            )} 
                        />
                        <span className="hidden sm:inline">Watchlist</span> ({watchedLotIds.size})
                    </button>

                    <button
                        type="button"
                        onClick={() => setShowBiddedOnly(!showBiddedOnly)}
                        className={cn(
                            "flex items-center gap-2 px-4 h-11 rounded-xl text-xs font-semibold border transition-all flex-1 sm:flex-none justify-center active:scale-[0.98]",
                            showBiddedOnly
                                ? "bg-primary text-white border-primary shadow-sm"
                                : biddedLotIds.size > 0
                                    ? "bg-primary/5 border-primary/20 text-primary hover:bg-primary/10"
                                    : "bg-white text-zinc-500 border-zinc-200 hover:border-zinc-300"
                        )}
                    >
                        <Gavel size={14} />
                        <span className="hidden sm:inline">My Bids</span> ({biddedLotIds.size})
                    </button>

                    <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent("open-won-drawer"))}
                        className={cn(
                            "flex items-center gap-2 px-4 h-11 rounded-xl text-xs font-semibold border transition-all flex-1 sm:flex-none justify-center active:scale-[0.98]",
                            wonCount > 0
                                ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                                : "bg-white text-zinc-500 border-zinc-200 hover:border-zinc-300"
                        )}
                    >
                        <Trophy size={14} />
                        <span className="hidden sm:inline">Won</span> ({wonCount})
                    </button>
                </div>
            )}
        </div>

        {items.length === 0 ? (
            <div className="py-24 flex flex-col items-center justify-center text-center bg-white rounded-3xl border border-zinc-200/80 shadow-xs px-8">
                <div className="bg-zinc-50 p-5 rounded-2xl mb-5 border border-zinc-100">
                    <PackageSearch size={40} className="text-zinc-300" />
                </div>
                <h3 className="text-2xl font-bold text-secondary font-display mb-2">
                    {showFavoritesOnly && showBiddedOnly ? "No Matches Found" : showFavoritesOnly ? "No Favorites Found" : showBiddedOnly ? "No Bids Found" : "No Lots Found"}
                </h3>
                <p className="text-zinc-500 text-sm max-w-md leading-relaxed">
                    {showFavoritesOnly && showBiddedOnly 
                        ? "You don't have any items that are both in your watchlist and have your bids."
                        : showFavoritesOnly 
                            ? "You haven't added any items to your watchlist for this event yet." 
                            : showBiddedOnly
                                ? "You haven't placed any bids in this event yet."
                                : "No lots match your search criteria. Try another keyword or lot number."}
                </p>
            </div>
        ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {items.map((product) => (
                    <AuctionCard 
                        key={product.id} 
                        product={product} 
                        user={user} 
                        isInitiallyWatched={watchedLotIds.has(product.id)}
                        disableRealtime={true}
                        minBidIncrement={minBidIncrement}
                    />
                ))}
            </div>
        )}

        {/* Sentinel element for intersection observer */}
        <div ref={observerTarget} className="w-full h-16 flex items-center justify-center">
            {loading && (
                <div className="flex items-center gap-2.5 bg-white px-5 py-2.5 rounded-xl border border-zinc-200 shadow-xs">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs font-semibold text-zinc-500">Loading lots...</span>
                </div>
            )}
            {!hasMore && items.length > 0 && (
                <div className="text-xs font-medium text-zinc-400">
                    End of catalog — {items.length} {items.length === 1 ? "lot" : "lots"} loaded
                </div>
            )}
        </div>
    </div>
  );
}
