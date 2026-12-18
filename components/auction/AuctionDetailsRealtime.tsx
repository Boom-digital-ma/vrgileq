"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import ImageGallery from "@/components/auction/ImageGallery";
import BiddingWidget from "@/components/auction/BiddingWidget";
import { Timer, Gavel, Package, ShieldCheck, Info, MapPin, Clock, Star, Loader2 } from "lucide-react";
import { cn, calculateNextIncrement } from "@/lib/utils";
import { toggleWatchlist } from "@/app/actions/watchlist";
import { toast } from "sonner";

export default function AuctionDetailsRealtime({ initialLot, initialBids, initialIsEnded, minBidIncrement = 0.50 }: { initialLot: any, initialBids: any[], initialIsEnded: boolean, minBidIncrement?: number }) {
  const [lot, setLot] = useState(initialLot);
  const [bids, setBids] = useState(initialBids);
  const [mounted, setMounted] = useState(false);
  const [isAuctionEnded, setIsAuctionEnded] = useState(initialIsEnded);
  const [user, setUser] = useState<any>(null);
  const [isWatched, setIsWatched] = useState(false);
  const [loadingWatch, setLoadingWatch] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    let isMounted = true;
    async function checkUserAndWatchlist() {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (currentUser && isMounted) {
        setUser(currentUser);
        const { data: watchRes } = await supabase
          .from('watchlist')
          .select('id')
          .eq('user_id', currentUser.id)
          .eq('auction_id', lot.id)
          .maybeSingle();
        if (isMounted) {
          setIsWatched(!!watchRes);
        }
      }
    }
    checkUserAndWatchlist();
    return () => {
      isMounted = false;
    };
  }, [lot.id, supabase]);

  const handleToggleWatch = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast.error("Login required", { description: "Please sign in to track items." });
      return;
    }
    setLoadingWatch(true);
    try {
      await toggleWatchlist(lot.id);
      const nextState = !isWatched;
      setIsWatched(nextState);
      toast.success(nextState ? "Added to watchlist" : "Removed from watchlist");
    } catch (err) {
      toast.error("Operation failed");
    } finally {
      setLoadingWatch(false);
    }
  };

  useEffect(() => {
    setLot(initialLot);
  }, [initialLot]);

  useEffect(() => {
    setBids(initialBids);
  }, [initialBids]);

  useEffect(() => {
    setMounted(true);
    let isTimerMounted = true;

    const eventStatus = lot.auction_events?.status;
    const isComingSoonEvent = eventStatus === 'coming_soon';
    const isScheduledEvent = eventStatus === 'scheduled';

    const checkExpiry = () => {
        if (isComingSoonEvent || lot.status === 'draft') {
            setIsAuctionEnded(false);
            return;
        }
        if (new Date(lot.ends_at) <= new Date()) {
            setIsAuctionEnded(true);
        } else {
            setIsAuctionEnded(false);
        }
    };

    const checkStart = () => {
        if (isComingSoonEvent || isScheduledEvent || lot.status === 'draft') {
            setIsStarted(false);
            return;
        }
        if (lot.auction_events?.start_at && new Date(lot.auction_events.start_at) <= new Date()) {
            setIsStarted(true);
        } else if (!lot.auction_events?.start_at) {
            setIsStarted(true);
        } else {
            setIsStarted(false);
        }
    };

    checkExpiry();
    checkStart();
    
    const expiryTimer = setInterval(checkExpiry, 1000);
    const startTimer = setInterval(checkStart, 1000);

    return () => {
      isTimerMounted = false;
      clearInterval(expiryTimer);
      clearInterval(startTimer);
    };
  }, [lot.ends_at, lot.auction_events?.start_at]);

  // Realtime — DOM events from EventBroadcastProvider + postgres_changes for status
  useEffect(() => {
    let isSubscriptionMounted = true;

    const handleAuctionUpdate = (e: Event) => {
      const payload = (e as CustomEvent).detail;
      if (!isSubscriptionMounted || payload.id !== lot.id) return;
      setLot((prev: any) => ({ ...prev, ...payload }));
    };

    const handleBidNew = (e: Event) => {
      const payload = (e as CustomEvent).detail;
      if (!isSubscriptionMounted || payload.auction_id !== lot.id) return;
      setBids(prev => {
        if (prev.some(b => b.id === payload.id)) return prev;
        return [{ ...payload, profiles: { full_name: payload.full_name } }, ...prev];
      });
      setLot((prev: any) => ({
        ...prev,
        current_price: Math.max(Number(prev.current_price), Number(payload.amount))
      }));
    };

    window.addEventListener('auction:update', handleAuctionUpdate);
    window.addEventListener('bid:new', handleBidNew);

    // Keep postgres_changes for auction status changes (sold/ended from Edge Function)
    const channel = supabase
      .channel(`detail-${lot.id}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'auctions',
        filter: `id=eq.${lot.id}`
      }, (payload: any) => {
        if (!isSubscriptionMounted) return;
        const status = payload.new.status;
        if (status === 'sold' || status === 'ended') {
          setLot((prev: any) => ({ ...prev, ...payload.new }));
        }
      })
      .subscribe();

    return () => {
      isSubscriptionMounted = false;
      window.removeEventListener('auction:update', handleAuctionUpdate);
      window.removeEventListener('bid:new', handleBidNew);
      supabase.removeChannel(channel);
    };
  }, [lot.id, supabase]);

  const secondaryImages = (lot.auction_images?.map((img: any) => img.url) || [])
    .sort((a: string, b: string) => a.localeCompare(b, undefined, { numeric: true }));
  const finalGallery = [
    ...(lot.image_url ? [lot.image_url] : []),
    ...secondaryImages
  ].filter((url, index, self) => url && self.indexOf(url) === index);

  const eventStatus = lot.auction_events?.status;
  const isComingSoon = eventStatus === 'coming_soon';
  const [isStarted, setIsStarted] = useState(!isComingSoon && eventStatus !== 'scheduled' && !lot.auction_events?.start_at);
  const isLive = !isComingSoon && lot.status === 'live' && isStarted && !isAuctionEnded;
  const isUpcoming = !isComingSoon && !isStarted && !isAuctionEnded;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        
        {/* LEFT: Content & Media */}
        <div className="lg:col-span-7">
          <div className="mb-5">
              <div className="flex items-center justify-between gap-4 mb-4">
                  <div className="flex items-center gap-3">
                      {isComingSoon ? (
                        <div className="bg-amber-50 text-amber-700 border border-amber-200 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest">
                            Coming Soon
                        </div>
                      ) : isLive ? (
                        <div className="flex items-center gap-2 bg-rose-500 text-white px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest shadow-lg shadow-rose-500/20">
                            <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
                            </span>
                            Live Bidding
                        </div>
                      ) : isUpcoming ? (
                        <div className="bg-blue-500 text-white px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest shadow-lg shadow-blue-500/20 animate-in fade-in zoom-in">
                            Upcoming
                        </div>
                      ) : (
                        <div className="bg-zinc-500 text-white px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest shadow-lg shadow-zinc-500/20">
                            {isAuctionEnded ? 'Auction Ended' : `Auction ${lot.status}`}
                        </div>
                      )}
                  </div>
                  
                  {/* Watchlist Toggle Button */}
                  {!isAuctionEnded && (
                  <button 
                      onClick={handleToggleWatch} 
                      disabled={loadingWatch}
                      className={cn(
                          "flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest border transition-all active:scale-[0.98]",
                          isWatched 
                              ? "bg-amber-50 border-amber-200 text-amber-500 shadow-sm shadow-amber-500/10 animate-in zoom-in-95 duration-100" 
                              : "bg-zinc-50 border-zinc-100 text-zinc-400 hover:text-amber-500 hover:border-amber-200"
                      )}
                  >
                      {loadingWatch ? (
                          <Loader2 size={12} className="animate-spin" />
                      ) : (
                          <Star size={12} className={isWatched ? "fill-amber-500 text-amber-500" : ""} />
                      )}
                      {isWatched ? "In Watchlist" : "Add to Watchlist"}
                  </button>
                  )}
              </div>
              
              <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-secondary leading-tight mb-4 font-display">
                  {lot.title}
              </h1>
              
              <p className="text-zinc-500 text-base md:text-lg font-medium leading-relaxed max-w-3xl">
                  {lot.description || "Physically verified industrial asset. Complete technical documentation and physical assessment reports available for registered bidders."}
              </p>
          </div>

          <div className="mb-7">
              <ImageGallery images={finalGallery.length > 0 ? finalGallery : ["/images/placeholder.jpg"]} title={lot.title} />
          </div>

          <dl className="grid grid-cols-1 gap-x-8 gap-y-5 border-t border-zinc-100 py-7 sm:grid-cols-2">
              {[
                  { label: "Manufacturer", value: lot.manufacturer || "Certified OEM", icon: Package },
                  { label: "Model Reference", value: lot.model || "Industrial Standard", icon: Info },
                  { label: "Bidding Increment", value: `$${mounted ? calculateNextIncrement(lot.current_price, minBidIncrement).toLocaleString() : calculateNextIncrement(lot.current_price, minBidIncrement).toFixed(2).replace('.00', '')}`, icon: Gavel },
                  { label: "Condition", value: "Verified / In-situ", icon: ShieldCheck },
              ].map((spec, i) => (
                  <div key={i} className="flex items-start gap-4">
                      <div className="p-2 bg-zinc-50 rounded-xl text-zinc-400 border border-zinc-100"><spec.icon size={18} /></div>
                      <div>
                          <dt className="text-[10px] font-bold text-zinc-400 uppercase tracking-[0.1em] mb-1">{spec.label}</dt>
                          <dd className="text-base font-bold text-secondary">{spec.value}</dd>
                      </div>
                  </div>
              ))}
          </dl>

          <dl className="grid grid-cols-1 gap-x-8 gap-y-5 border-t border-zinc-100 py-7 sm:grid-cols-2">
              {[
                  { label: "Pickup Information", value: "Pickup at the event location. Removal assistance is available upon request.", icon: MapPin },
                  { label: "Pickup Location", value: lot.auction_events?.location || "6415 Virginia Manor Rd, Beltsville, MD 20705", icon: Clock },
              ].map((item, i) => (
                  <div key={i} className="flex items-start gap-4">
                      <div className="p-2 bg-zinc-50 rounded-xl text-zinc-400 border border-zinc-100"><item.icon size={18} /></div>
                      <div>
                          <dt className="text-[10px] font-bold text-zinc-400 uppercase tracking-[0.1em] mb-1">{item.label}</dt>
                          <dd className="text-base font-bold text-secondary uppercase italic">{item.value}</dd>
                      </div>
                  </div>
              ))}
          </dl>
        </div>

        {/* RIGHT: Action Widget */}
        <div className="lg:col-span-5 lg:sticky lg:top-32">
          <BiddingWidget 
            auctionId={lot.id}
            eventId={lot.event_id}
            initialPrice={Number(lot.current_price)}
            endsAt={new Date(lot.ends_at)}
            startAt={lot.auction_events?.start_at ? new Date(lot.auction_events.start_at) : undefined}
            bids={bids}
            minIncrement={Number(lot.min_increment)}
            winnerId={lot.winner_id}
            initialIsEnded={isAuctionEnded}
            eventStatus={eventStatus}
            minBidIncrement={minBidIncrement}
          />
          
          <div className="mt-6 flex items-center justify-center gap-3 px-6 py-4 bg-zinc-50 border border-zinc-100 rounded-2xl">
              <ShieldCheck size={16} className="text-emerald-500" />
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest leading-none">
                  Secure payment active • Stripe Verified
              </p>
          </div>
        </div>

      </div>
    </div>
  );
}
