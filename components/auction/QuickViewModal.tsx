"use client";

import { X, Gavel, Timer, Building2, Share2, Loader2, ShieldCheck, AlertCircle, History, ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect } from "react";
import { placeBid } from "@/app/actions/bids";
import { checkRegistration } from "@/app/actions/registrations";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn, calculateNextIncrement } from "@/lib/utils";

interface QuickViewModalProps {
  product: {
    id: string;
    slug?: string;
    event_id?: string;
    title: string;
    supplier?: string | null;
    price: number;
    endsAt: string;
    image: string;
    bidCount: number;
    manufacturer?: string;
    model?: string;
    description?: string;
    minIncrement?: number;
    category?: string;
  };
  isOpen: boolean;
  onClose: () => void;
  initialBid?: number;
  onlyHistory?: boolean;
  minBidIncrement?: number;
}

export default function QuickViewModal({ product, isOpen, onClose, initialBid, onlyHistory, minBidIncrement = 0.50 }: QuickViewModalProps) {
  const [mounted, setMounted] = useState(false);
  const [bidAmount, setBidAmount] = useState<number>(initialBid || product.price + 100);
  const [showShareTooltip, setShowShareTooltip] = useState(false);
  const [showHistory, setShowHistory] = useState(onlyHistory || false);
  const [timeLeft, setTimeLeft] = useState("");
  const [realtimeBids, setRealtimeBids] = useState<any[]>([]);
  const [realtimePrice, setRealtimePrice] = useState(product.price);
  const [realtimeBidCount, setRealtimeBidCount] = useState(product.bidCount);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    setMounted(true);
    let isMounted = true;

    if (isOpen) {
      document.body.style.overflow = "hidden";
      if (initialBid) setBidAmount(initialBid);
      if (onlyHistory) setShowHistory(true);
      
      const calculateTimeLeft = () => {
        const target = new Date(product.endsAt).getTime();
        const now = new Date().getTime();
        const diff = target - now;
        if (diff <= 0) return "Auction Ended";
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);
        let parts = [];
        if (days > 0) parts.push(`${days}d`);
        parts.push(`${hours.toString().padStart(2, "0")}h`);
        parts.push(`${minutes.toString().padStart(2, "0")}m`);
        parts.push(`${seconds.toString().padStart(2, "0")}s`);
        return parts.join(" ");
      };

      setTimeLeft(calculateTimeLeft());
      const timer = setInterval(() => {
        if (isMounted) setTimeLeft(calculateTimeLeft());
      }, 1000);
      
      supabase.auth.getUser().then(({ data }: any) => {
          if (data.user && isMounted) {
              supabase.from('profiles').select('*').eq('id', data.user.id).single()
                .then(({ data: profile }: any) => {
                  if (isMounted) setUserProfile(profile);
                });
          }
      });

      supabase.from('bids')
        .select('*, profiles(full_name)')
        .eq('auction_id', product.id)
        .order('amount', { ascending: false })
        .limit(10)
        .then(({ data }: any) => {
          if (isMounted) setRealtimeBids(data || []);
        });

      // REALTIME — DOM events from EventBroadcastProvider + postgres_changes for status
      const handleAuctionUpdate = (e: Event) => {
        const payload = (e as CustomEvent).detail;
        if (!isMounted || payload.id !== product.id) return;
        setRealtimePrice(Number(payload.current_price));
      };

      const handleBidNew = (e: Event) => {
        const payload = (e as CustomEvent).detail;
        if (!isMounted || payload.auction_id !== product.id) return;
        setRealtimeBids(prev => {
          if (prev.some((b: any) => b.id === payload.id)) return prev;
          return [payload, ...prev].sort((a, b) => b.amount - a.amount).slice(0, 10);
        });
        setRealtimeBidCount(prev => prev + 1);
        setRealtimePrice(prev => Math.max(prev, Number(payload.amount)));
      };

      window.addEventListener('auction:update', handleAuctionUpdate);
      window.addEventListener('bid:new', handleBidNew);

      const channel = supabase
        .channel(`quickview-${product.id}`)
        .on('postgres_changes', {
          event: 'UPDATE',
          schema: 'public',
          table: 'auctions',
          filter: `id=eq.${product.id}`
        }, (payload: any) => {
          if (!isMounted) return;
          const status = payload.new.status;
          if (status === 'sold' || status === 'ended') {
            setRealtimePrice(Number(payload.new.current_price));
          }
        })
        .subscribe();

      return () => {
        isMounted = false;
        clearInterval(timer);
        document.body.style.overflow = "unset";
        window.removeEventListener('auction:update', handleAuctionUpdate);
        window.removeEventListener('bid:new', handleBidNew);
        supabase.removeChannel(channel);
      };
    }
  }, [isOpen, initialBid, supabase, product.id, product.endsAt, onlyHistory]);

  useEffect(() => {
    setRealtimePrice(product.price);
    setRealtimeBidCount(product.bidCount);
  }, [product.price, product.bidCount]);

  useEffect(() => {
    const rawAmount = realtimePrice + calculateNextIncrement(realtimePrice, minBidIncrement);
    setBidAmount(Math.round(rawAmount * 100) / 100);
  }, [realtimePrice, minBidIncrement]);

  const handleBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) { router.push('/auth/signin'); return; }

    if (product.event_id) {
      const { registered } = await checkRegistration(product.event_id);
      if (!registered) {
        toast.error("Authorization Required", {
          description: "Complete Bidding Authorization on the event page before placing bids.",
          duration: 5000,
        });
        return;
      }
    }

    if (!userProfile.default_payment_method_id) { setError("Missing payment method."); return; }
    setLoading(true);
    setError(null);
    try {
      const result = await placeBid({ auctionId: product.id, amount: bidAmount });
      if (!result.success) throw new Error(result.error);
      toast.success("Bid placed successfully!");
      onClose();
    } catch (err: any) {
      toast.error(err.message);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const hasCard = !!userProfile?.default_payment_method_id;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-secondary/45 backdrop-blur-sm" onClick={onClose} />
      
      <div className={cn(
        "relative bg-white rounded-3xl shadow-2xl shadow-secondary/20 overflow-hidden max-h-[90vh] flex flex-col border border-zinc-200/80 font-sans text-secondary",
        onlyHistory ? "w-full max-w-md" : "w-full max-w-4xl md:flex-row"
      )}>
        {/* Close Button */}
        <button onClick={onClose} className="absolute top-5 right-5 z-20 p-2 bg-white/90 border border-zinc-200 rounded-full text-zinc-500 hover:text-secondary transition-colors shadow-xs">
          <X size={16} strokeWidth={2.5} />
        </button>

        {/* Top Miniature Info */}
        <div className={cn(
          "relative bg-zinc-50 border-zinc-100 flex items-center p-6 gap-4",
          onlyHistory ? "border-b" : "w-full md:w-1/2 h-64 md:h-auto border-b md:border-b-0 md:border-r"
        )}>
          {onlyHistory ? (
            <>
              <div className="relative h-16 w-16 shrink-0 rounded-xl overflow-hidden border border-zinc-200 bg-white">
                <Image src={product.image} alt={product.title} fill className="object-cover" sizes="64px" />
              </div>
              <div className="min-w-0 pr-8">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-primary">{product.category || 'Lot'}</span>
                    <span className="text-xs font-medium text-zinc-400">#{product.id.slice(0,4)}</span>
                </div>
                <h2 className="text-base font-bold text-secondary line-clamp-2 leading-snug font-display">{product.title}</h2>
              </div>
            </>
          ) : (
            <>
              <Image src={product.image} alt={product.title} fill className="object-cover" sizes="(max-width: 768px) 100vw, 400px" />
              <div className="absolute top-5 left-5 bg-white/95 backdrop-blur-md text-secondary px-3 py-1 rounded-full text-[11px] font-bold border border-zinc-200 shadow-xs flex items-center gap-1.5">
                <span className="text-primary">{product.category || 'Lot'}</span>
                <span className="text-zinc-300">•</span>
                <span>#{product.id.slice(0,4)}</span>
              </div>
            </>
          )}
        </div>

        {/* Main Content Area */}
        <div className={cn("p-6 overflow-y-auto flex-1", onlyHistory ? "bg-white" : "w-full md:w-1/2")}>
          <div className="grid grid-cols-2 gap-6 mb-6 pb-5 border-b border-zinc-100">
            <div>
              <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">Current Bid</p>
              <div className="text-2xl font-bold text-secondary font-display tabular-nums">${realtimePrice.toLocaleString()}</div>
            </div>
            <div>
              <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">Total Bids</p>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-primary font-display tabular-nums">{realtimeBidCount}</span>
                <span className="text-xs font-medium text-zinc-400">offers</span>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-4 px-1">
                <div className="flex items-center gap-2 text-zinc-500">
                    <History size={14} className="text-primary" />
                    <h3 className="text-[11px] font-bold uppercase tracking-wider">Bid History</h3>
                </div>
                <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1 mb-6">
                {realtimeBids.map((bid, i) => {
                    const isTopBid = i === 0;
                    return (
                        <div key={i} className={cn(
                            "flex justify-between items-center p-3.5 rounded-xl border transition-all",
                            isTopBid ? "bg-emerald-50/60 border-emerald-200" : "bg-zinc-50/60 border-zinc-200/60"
                        )}>
                            <div className="flex flex-col">
                                <span className="text-xs font-semibold text-secondary">Bidder #{bid.user_id?.slice(0,4) || 'UNK'}</span>
                                <div className="flex items-center gap-2 mt-0.5">
                                    <span className={cn(
                                        "text-[10px] font-bold uppercase tracking-wider",
                                        isTopBid ? "text-emerald-600" : "text-zinc-400"
                                    )}>
                                        {isTopBid ? "Winning" : "Outbid"}
                                    </span>
                                    <span className="text-[11px] text-zinc-400">• {new Date(bid.created_at).toLocaleTimeString()}</span>
                                </div>
                            </div>
                            <div className="text-right">
                                <span className={cn(
                                    "text-base font-bold font-display tabular-nums",
                                    isTopBid ? "text-emerald-700" : "text-secondary"
                                )}>${bid.amount.toLocaleString()}</span>
                            </div>
                        </div>
                    );
                })}
                {realtimeBids.length === 0 && (
                    <div className="py-12 text-center border border-dashed border-zinc-200 rounded-2xl">
                        <p className="text-xs font-medium text-zinc-400">No bids recorded yet</p>
                    </div>
                )}
            </div>
            
            {onlyHistory && (
              <div className="pt-1">
                <Link 
                  href={`/auctions/${product.slug || product.id}`} 
                  className="w-full flex items-center justify-between bg-secondary text-white px-5 py-4 rounded-xl font-bold uppercase text-xs tracking-wider hover:bg-primary transition-all shadow-md group" 
                  onClick={onClose}
                >
                  View Lot &amp; Place a Bid
                  <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
