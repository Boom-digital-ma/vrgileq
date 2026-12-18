"use client";

import { useState, useEffect } from "react";
import { Timer, Gavel, History, Loader2, Lock, ShieldCheck, AlertCircle, TrendingUp, Star, Clock, Trophy, Zap, ChevronRight, Edit3, Eye, User, Shield } from "lucide-react";
import { placeBid } from "@/app/actions/bids";
import { toggleWatchlist } from "@/app/actions/watchlist";
import { checkRegistration } from "@/app/actions/registrations";
import RegistrationButton from "./RegistrationButton";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/admin/Modal";
import { cn, formatEventDate, calculateNextIncrement } from "@/lib/utils";


interface BiddingWidgetProps {
  auctionId: string;
  eventId: string;
  initialPrice: number;
  endsAt: Date;
  startAt?: Date;
  bids: any[];
  minIncrement: number;
  winnerId?: string;
  initialIsEnded: boolean;
  eventStatus?: string;
  minBidIncrement?: number;
}

export default function BiddingWidget({ auctionId, eventId, initialPrice, endsAt, startAt, bids, minIncrement, winnerId, initialIsEnded, eventStatus, minBidIncrement = 0.50 }: BiddingWidgetProps) {
  const isComingSoon = eventStatus === 'coming_soon';
  const isScheduledEvent = eventStatus === 'scheduled';
  const [timeLeft, setTimeLeft] = useState("");
  const [isUrgent, setIsUrgent] = useState(false);
  const [realtimePrice, setRealtimePrice] = useState(initialPrice);
  const [realtimeBids, setRealtimeBids] = useState(bids);
  const [realtimeEndsAt, setRealtimeEndsAt] = useState(endsAt);
  const [bidAmount, setBidAmount] = useState<number>(Math.round((initialPrice + calculateNextIncrement(initialPrice, minBidIncrement)) * 100) / 100);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [isWatched, setIsWatched] = useState(false);
  const [loadingWatch, setLoadingWatch] = useState(false);
  const [settings, setSettings] = useState<any>(null);
  const [isStarted, setIsStarted] = useState(!isComingSoon && !isScheduledEvent && !startAt);
  const [isEnded, setIsEnded] = useState(!isComingSoon && initialIsEnded);
  const [mounted, setMounted] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [depositAmount, setDepositAmount] = useState(0);
  const router = useRouter();
  
  const supabase = createClient();

  const sortedBids = [...realtimeBids].sort((a, b) => b.amount - a.amount);
  const isWinning = !!(userProfile && winnerId === userProfile.id);
  const isOutbid = !isWinning && userProfile && realtimeBids.some(b => b.user_id === userProfile.id);
  const userWinningBid = userProfile ? sortedBids.find(b => b.user_id === userProfile.id && b.status === 'active') : null;
  const userProxyAmount = userWinningBid?.max_amount;
  const isProxyActive = isWinning && userProxyAmount && userProxyAmount > realtimePrice;

  const effectiveMinIncrement = settings?.min_bid_increment != null ? Number(settings.min_bid_increment) : minBidIncrement;
  const referencePrice = (isWinning && userProxyAmount && userProxyAmount > realtimePrice) 
    ? Number(userProxyAmount) 
    : realtimePrice;
  const nextRequiredInc = calculateNextIncrement(referencePrice, effectiveMinIncrement);
  const minBid = Math.round((referencePrice + nextRequiredInc) * 100) / 100;

  useEffect(() => {
    setRealtimePrice(initialPrice);
    const sorted = [...bids].sort((a, b) => b.amount - a.amount);
    const winning = sorted.length > 0 && userProfile && sorted[0].user_id === userProfile.id;
    const activeBid = userProfile ? sorted.find(b => b.user_id === userProfile.id && b.status === 'active') : null;
    const proxy = activeBid?.max_amount;
    
    const nextInc = calculateNextIncrement(initialPrice, effectiveMinIncrement);
    setBidAmount(Math.round((initialPrice + nextInc) * 100) / 100);
  }, [initialPrice, bids, userProfile, effectiveMinIncrement]);

  useEffect(() => {
    setRealtimeBids(bids);
  }, [bids]);

  useEffect(() => {
    setRealtimeEndsAt(endsAt);
  }, [endsAt]);

  useEffect(() => {
    const floor = isWinning ? realtimePrice : minBid;
    setBidAmount(prev => prev < floor ? floor : prev);
  }, [minBid, isWinning, realtimePrice]);

  useEffect(() => {
    setMounted(true);
    let isMounted = true;
    
    async function getInitialData() {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (user && isMounted) {
                const [profileRes, watchRes] = await Promise.all([
                    supabase.from('profiles').select('*').eq('id', user.id).single(),
                    supabase.from('watchlist').select('id').eq('user_id', user.id).eq('auction_id', auctionId).maybeSingle()
                ]);
                if (isMounted) {
                    setUserProfile(profileRes.data);
                    setIsWatched(!!watchRes.data);
                }
            }

            const [siteSettingsRes, eventRes] = await Promise.all([
                supabase.from('site_settings').select('*').eq('id', 'global').maybeSingle(),
                supabase.from('auction_events').select('deposit_amount').eq('id', eventId).single()
            ]);
            if (isMounted) {
                setSettings(siteSettingsRes.data);
                setDepositAmount(Number(eventRes.data?.deposit_amount) || 0);
            }
        } catch (e) {
            console.warn("Initial data fetch aborted");
        } finally {
            if (isMounted) setLoadingProfile(false);
        }
    }
    getInitialData();

    const timer = setInterval(() => {
      if (isComingSoon) {
        if (isMounted) {
          setIsStarted(false);
          setIsEnded(false);
          setIsUrgent(false);
          setTimeLeft("Date TBA");
        }
        return;
      }

      const now = new Date().getTime();
      const startTime = startAt ? new Date(startAt).getTime() : 0;
      const endTime = realtimeEndsAt.getTime();
      
      const started = !isScheduledEvent && (!startAt || startTime <= now);
      const ended = endTime <= now;

      if (isMounted) {
        setIsStarted(started);
        setIsEnded(ended);
      }

      if (started && !ended) {
        const distance = endTime - now;
        const days = Math.floor(distance / (1000 * 60 * 60 * 24));
        const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((distance % (1000 * 60)) / 1000);

        let timerText = "";
        if (days > 0) timerText += `${days}d `;
        timerText += `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;

        if (isMounted) {
            setTimeLeft(timerText);
            setIsUrgent(distance < 24 * 60 * 60 * 1000);
        }
      } else if (ended) {
          if (isMounted) setTimeLeft("00:00:00");
      }
    }, 1000);

    // Listen to broadcast events re-dispatched as DOM CustomEvents
    const onAuctionUpdate = (e: Event) => {
      const payload = (e as CustomEvent).detail;
      if (!isMounted || payload.id !== auctionId) return;
      const newPrice = Number(payload.current_price);
      setRealtimePrice(newPrice);
      setRealtimeEndsAt(new Date(payload.ends_at));
      setBidAmount(Math.round((newPrice + calculateNextIncrement(newPrice, effectiveMinIncrement)) * 100) / 100);
    };

    const onBidNew = (e: Event) => {
      const payload = (e as CustomEvent).detail;
      if (!isMounted || payload.auction_id !== auctionId) return;
      setRealtimeBids(prev => {
        if (prev.some((b: any) => b.id === payload.id)) return prev;
        return [{ ...payload, profiles: { full_name: payload.full_name } }, ...prev]
          .sort((a: any, b: any) => b.amount - a.amount);
      });
    };

    window.addEventListener('auction:update', onAuctionUpdate);
    window.addEventListener('bid:new', onBidNew);

    // Keep postgres_changes for auction status updates (sold/ended from Edge Function)
    const channel = supabase
      .channel(`bidwidget-${auctionId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'auctions', filter: `id=eq.${auctionId}` },
        (payload: any) => {
          if (!isMounted) return;
          const status = payload.new.status;
          if (status === 'sold' || status === 'ended') {
            setRealtimePrice(Number(payload.new.current_price));
            setRealtimeEndsAt(new Date(payload.new.ends_at));
            setIsEnded(true);
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      clearInterval(timer);
      window.removeEventListener('auction:update', onAuctionUpdate);
      window.removeEventListener('bid:new', onBidNew);
      supabase.removeChannel(channel);
    };
  }, [auctionId, eventId, startAt, realtimeEndsAt, supabase]);

  const handleToggleWatch = async () => {
    if (!userProfile) return;
    setLoadingWatch(true);
    try {
        const result = await toggleWatchlist(auctionId);
        if (result.success) {
            const nextState = result.action === 'added';
            setIsWatched(nextState);
            toast.success(nextState ? "Added to watchlist" : "Removed from watchlist");
            
            // Dispatch custom event to notify watchlist drawer
            window.dispatchEvent(new CustomEvent("watchlist-updated", { detail: { lotId: auctionId, isWatched: nextState } }));
        }
    } catch (e) {
        toast.error("Operation failed");
    } finally {
        setLoadingWatch(false);
    }
  };

  const isAdmin = userProfile?.role === 'admin';

  const handleBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAdmin) {
      toast.error("Admin accounts cannot place bids.");
      return;
    }
    if (!userProfile) {
        router.push('/auth/signin');
        return;
    }

    setLoading(true);
    setError(null);

    try {
      const { registered } = await checkRegistration(eventId);
      if (!registered) {
          setLoading(false);
          setShowAuthModal(true);
          return;
      }

      if (isWinning) {
          if (bidAmount < realtimePrice) {
              toast.error("Bid limit too low", {
                  description: `Your bid limit cannot be lower than the current price of $${realtimePrice.toLocaleString()}.`
              });
              setLoading(false);
              return;
          }
      } else {
          if (bidAmount < minBid) {
              toast.error("Bid amount too low", {
                  description: `Minimum bid required is $${minBid.toLocaleString()}.`
              });
              setLoading(false);
              return;
          }
      }

      const isProxy = bidAmount > minBid;
      const previousProxy = userProxyAmount;

      const result = await placeBid({
        auctionId,
        amount: bidAmount,
      });

      if (!result.success) throw new Error(result.error);

      const isNowWinning = result.winnerId === userProfile?.id;

      if (isWinning) {
          if (previousProxy && bidAmount !== previousProxy) {
              if (bidAmount > previousProxy) {
                  toast.success("Max bid increased!", {
                      description: `Your max bid has been raised to $${bidAmount.toLocaleString()}.`
                  });
              } else {
                  toast.success("Max bid decreased!", {
                      description: `Your max bid has been lowered to $${bidAmount.toLocaleString()}.`
                  });
              }
          } else {
              toast.success("You are in the lead!", {
                  description: "Bid placed successfully."
              });
          }
      } else if (isNowWinning) {
          toast.success("You are in the lead!", {
              description: isProxy ? `Your max bid is set to $${bidAmount.toLocaleString()}.` : "Bid placed successfully."
          });
      } else {
          toast.warning("Bid placed, but you were outbid by a proxy.", {
              description: "Try a higher amount to take the lead.",
              duration: 6000,
          });
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        toast.error(err.message);
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const premiumPercent = settings?.buyers_premium != null ? Number(settings.buyers_premium) : 15;
  const taxPercent = settings?.tax_rate != null ? Number(settings.tax_rate) : 0;
  const estBid = Number.isFinite(bidAmount) && bidAmount > 0 ? bidAmount : 0;
  const estBp = Math.round(estBid * (premiumPercent / 100) * 100) / 100;
  const estTax = Math.round((estBid + estBp) * (taxPercent / 100) * 100) / 100;
  const estTotal = Math.round((estBid + estBp + estTax) * 100) / 100;

  return (
    <div className="sticky top-24 flex flex-col bg-white border border-zinc-200/80 rounded-[32px] p-8 shadow-[0_20px_50px_rgba(11,43,83,0.05)]">
      
      {isEnded && (
        <div className="mb-8 rounded-[20px] bg-secondary px-6 py-5 text-center text-white shadow-lg shadow-secondary/15">
          <p className="font-display text-4xl font-black italic tracking-[0.18em]">SOLD</p>
        </div>
      )}

      {isAdmin && (
          <div className="mb-8 p-6 bg-secondary rounded-[24px] text-white flex flex-col gap-4 shadow-xl shadow-secondary/20">
              <div className="flex items-center gap-4">
                  <div className="bg-white/10 p-3 rounded-2xl backdrop-blur-md">
                      <Shield className="h-6 w-6 text-teal-400" />
                  </div>
                  <div>
                      <div className="text-[10px] font-black uppercase tracking-[0.2em] text-teal-400">Admin Control</div>
                      <div className="text-sm font-bold uppercase italic tracking-tighter">Manage this lot directly</div>
                  </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                  <Link href={`/admin/auctions/edit/${auctionId}`} className="flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all">
                      <Edit3 size={14} /> Edit Lot
                  </Link>
                  <Link href={`/admin/auctions/${auctionId}`} className="flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all">
                      <Eye size={14} /> Analytics
                  </Link>
              </div>
          </div>
      )}

      {userProfile && !userProfile.default_payment_method_id && !isAdmin && (
          <Link href="/profile" className="mb-8 p-6 bg-rose-500 rounded-[24px] text-white flex items-center justify-between group transition-all hover:bg-rose-600 shadow-xl animate-pulse">
              <div className="flex items-center gap-4">
                  <div className="bg-white/20 p-3 rounded-2xl backdrop-blur-md"><AlertCircle className="h-6 w-6" /></div>
                  <div>
                      <div className="text-xs font-black uppercase tracking-[0.2em] leading-none mb-1">Action Required</div>
                      <div className="text-sm font-bold uppercase italic tracking-tighter">Add card to bid</div>
                  </div>
              </div>
              <ChevronRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" />
          </Link>
      )}

      {isWinning && isStarted && !isEnded && (
          <div className="mb-8 bg-emerald-500 rounded-[24px] p-6 text-white shadow-xl shadow-emerald-500/20">
              <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                      <div className="bg-white/20 p-3 rounded-2xl backdrop-blur-md"><Trophy className="h-6 w-6" /></div>
                      <div>
                          <div className="text-[10px] font-black uppercase tracking-[0.2em] leading-none mb-1">High Bidder</div>
                          <div className="text-lg font-bold uppercase italic tracking-tighter">You are in the lead</div>
                      </div>
                  </div>
                  {isProxyActive && (
                      <div className="bg-white/20 px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest border border-white/30 backdrop-blur-md">Proxy Active</div>
                  )}
              </div>
          </div>
      )}

      {isOutbid && isStarted && !isEnded && (
          <div className="mb-8 bg-rose-500 rounded-[24px] p-6 text-white shadow-xl shadow-rose-500/20 animate-pulse">
              <div className="flex items-center gap-4">
                  <div className="bg-white/20 p-3 rounded-2xl backdrop-blur-md"><Zap className="h-6 w-6" /></div>
                  <div>
                      <div className="text-[10px] font-black uppercase tracking-[0.2em] leading-none mb-1">Outbid</div>
                      <div className="text-lg font-bold uppercase italic tracking-tighter">Bid again to win</div>
                  </div>
              </div>
          </div>
      )}
      {!isEnded && (
        <div className="mb-10 flex items-center justify-between">
          <div>
            <div className={cn("text-[9px] font-bold uppercase tracking-[0.3em]", isComingSoon ? "text-amber-600" : (isUrgent ? "text-rose-500" : "text-zinc-400"))}>
              {isComingSoon ? "Catalog Preview" : (isUrgent ? "Auction Closing Soon" : (!isStarted ? "Starts In" : "Time Remaining"))}
            </div>
            <div className={cn("text-4xl font-bold tabular-nums font-display tracking-tight italic", isComingSoon ? "text-amber-600" : (isUrgent ? "text-rose-600 animate-in fade-in" : "text-secondary"))}>
              {isComingSoon ? "Coming Soon" : (mounted ? timeLeft : <span className="opacity-0">--:--:--</span>)}
            </div>
          </div>
          <div className={cn("p-3 rounded-2xl transition-all duration-500", isComingSoon ? "bg-amber-50 text-amber-600 border border-amber-200" : (isUrgent ? "bg-rose-500 text-white shadow-lg shadow-rose-500/20 scale-110" : "bg-white text-zinc-300 border border-zinc-100"))}>
              {isComingSoon ? <Clock className="h-6 w-6" /> : <Timer className={cn("h-6 w-6", isUrgent && "animate-pulse")} />}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-8 mb-10">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400 mb-2 italic">Current Bid</div>
          <div className="text-3xl font-bold text-primary font-display italic tracking-tight" suppressHydrationWarning>
            ${mounted ? realtimePrice.toLocaleString() : realtimePrice.toString()}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400 mb-2 italic">Next Min Bid</div>
          <div className="text-3xl font-bold text-secondary/40 font-display italic tracking-tight" suppressHydrationWarning>
            ${mounted ? minBid.toLocaleString() : minBid.toString()}
          </div>
        </div>
      </div>

      {!isEnded && (
        <form onSubmit={handleBid} className="mb-8 flex flex-col gap-5" noValidate>
        <div className="relative group/input">
          <label className="absolute -top-2 left-4 bg-white px-2 text-[10px] font-bold uppercase tracking-widest text-zinc-400 z-10 group-focus-within/input:text-primary transition-colors">
            {isAdmin ? "Bid Simulation (Disabled)" : "Place Your Bid / Max Bid"}
          </label>
          <div className="relative">
            <span className="absolute left-5 top-1/2 -translate-y-1/2 text-zinc-300 text-xl font-bold font-display">$</span>
            <input
              type="number" step="any" disabled={isAdmin || isEnded || !isStarted} min={isWinning ? realtimePrice : minBid}
              value={bidAmount} onChange={(e) => setBidAmount(Number(e.target.value))}
              className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl py-5 pl-10 pr-6 text-2xl font-bold text-secondary focus:outline-none focus:border-primary/20 focus:bg-white transition-all font-display italic outline-none disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>
        </div>

        {userProfile && (
             <button type="button" onClick={handleToggleWatch} disabled={loadingWatch} className={cn(
                 "flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest border transition-all",
                 isWatched ? "bg-amber-50 border-amber-200 text-amber-500 shadow-sm shadow-amber-500/10" : "bg-zinc-50 border-zinc-100 text-zinc-400 hover:text-amber-500 hover:border-amber-200"
             )}>
                 {loadingWatch ? <Loader2 size={14} className="animate-spin" /> : <Star size={14} className={isWatched ? "fill-amber-500 text-amber-500" : ""} />}
                 {isWatched ? "In Watchlist" : "Add to Watchlist"}
             </button>
        )}

        <div role="note" className="rounded-[20px] border border-primary/30 bg-secondary px-5 py-4 text-white shadow-lg shadow-secondary/10">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <AlertCircle size={18} className="shrink-0 text-primary" />
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-white/70">Buyer&apos;s Premium</p>
            </div>
            <p className="font-display text-3xl font-black leading-none text-primary">{premiumPercent}%</p>
          </div>
          {taxPercent > 0 && (
            <div className="mt-2.5 flex items-center justify-between text-[11px] font-bold text-white/75">
              <span className="uppercase tracking-wider text-[10px] text-white/60">Sales Tax</span>
              <span className="font-black text-white">{taxPercent}%</span>
            </div>
          )}
          <div className="mt-3 border-t border-white/15 pt-3 flex items-baseline justify-between gap-3">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/60">Your total</p>
              <p className="mt-0.5 text-sm font-black">
                Winning Bid + {premiumPercent}% BP{taxPercent > 0 ? ` + ${taxPercent}% Tax` : ''}
              </p>
            </div>
            {estBid > 0 && (
              <div className="text-right shrink-0">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-white/50">Est. at ${estBid.toLocaleString('en-US')}</p>
                <p className="text-sm font-black text-primary tabular-nums">
                  ${estTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
            )}
          </div>
        </div>

        <button type="submit" disabled={loading || isEnded || !isStarted || isAdmin} className={cn(
            "w-full py-5 rounded-[20px] font-bold text-base transition-all active:scale-[0.98] shadow-xl flex items-center justify-center gap-3 disabled:opacity-50 disabled:grayscale font-display italic uppercase tracking-tight",
            isAdmin ? "bg-zinc-100 text-zinc-400 cursor-not-allowed shadow-none" : "bg-secondary text-white hover:bg-primary shadow-secondary/10"
          )}>
          {loading ? <Loader2 className="h-6 w-6 animate-spin" /> : (isAdmin ? <Shield className="h-6 w-6" /> : (isEnded ? <Lock className="h-6 w-6" /> : (isStarted ? <Gavel className="h-6 w-6" /> : <Clock className="h-6 w-6" />)))}
          {isAdmin ? "ADMIN MODE: CANNOT BID" : (isEnded ? "Bidding Closed" : (isComingSoon ? "Coming Soon — Bidding Locked" : (!isStarted ? "Bidding Not Started" : (loadingProfile ? "Loading..." : (userProfile ? `Place Bid $${mounted ? bidAmount.toLocaleString() : bidAmount.toString()}` : "Sign In to Bid")))))}
        </button>
        </form>
      )}

      <div>
        <div className="flex items-center justify-between mb-6 px-2">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                <History className="h-3.5 w-3.5" /> <span>Real-time Activity</span>
            </div>
            {isAdmin && <div className="bg-teal-100 text-teal-700 px-2 py-1 rounded-md text-[8px] font-black uppercase tracking-widest italic">Detailed View</div>}
        </div>
        <div className="space-y-3">
          {sortedBids.slice(0, isAdmin ? 20 : 5).map((bid, i) => {
            const isTopBid = i === 0;
            const bidderName = isAdmin ? (bid.profiles?.full_name || 'Anonymous') : `Bidder #${bid.user_id?.slice(0,4)}`;
            return (
              <div key={i} className={cn("flex justify-between items-center p-4 rounded-2xl border transition-all", isTopBid ? "bg-emerald-50/50 border-emerald-200 shadow-sm" : "bg-zinc-50/30 border-zinc-50 hover:bg-white hover:border-zinc-100")}>
                <div className="flex flex-col">
                  <span className={cn("text-[10px] font-bold uppercase tracking-tight flex items-center gap-1.5", isAdmin ? "text-primary" : "text-secondary")}>{isAdmin && <User size={10} />}{bidderName}</span>
                  <div className="flex items-center gap-2">
                    <span className={cn("text-[9px] font-black uppercase tracking-widest", isTopBid ? "text-emerald-600" : "text-zinc-400")}>{isTopBid ? "Winning!" : "Outbid."}</span>
                    <span className="text-[8px] font-medium text-zinc-300 uppercase tracking-widest italic">• {mounted ? new Date(bid.created_at).toLocaleTimeString() : "--:--:--"}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold font-display italic tracking-tight transition-colors" suppressHydrationWarning>${mounted ? bid.amount.toLocaleString() : bid.amount.toString()}</div>
                  {isAdmin && bid.max_amount && <div className="text-[8px] font-black text-rose-500 uppercase tracking-widest mt-1" suppressHydrationWarning>Proxy: ${mounted ? bid.max_amount.toLocaleString() : bid.max_amount.toString()}</div>}
                </div>
              </div>
            );
          })}
          {sortedBids.length === 0 && <div className="text-center py-8 border-2 border-dashed border-zinc-100 rounded-2xl"><p className="text-[10px] font-bold text-zinc-300 uppercase italic">Waiting for first bid...</p></div>}
        </div>
      </div>

      {/* Authorization Modal */}
      <Modal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        title="Bidding Authorization"
        maxWidth="max-w-md"
      >
        <div className="p-6 sm:p-8">
          <RegistrationButton eventId={eventId} depositAmount={depositAmount} />
        </div>
      </Modal>
    </div>
  );
}
