"use client";

import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";

interface EventCardStatusProps {
  startAt: string;
  endsAt: string;
  status?: string;
}

export default function EventCardStatus({ startAt, endsAt, status }: EventCardStatusProps) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isComingSoon = status === 'coming_soon';
  const isEnded = !isComingSoon && status !== 'draft' && now && (status === 'closed' || (status !== 'live' && new Date(endsAt) <= now));
  const isUpcoming = now && (status === 'scheduled' || (status === 'live' && new Date(startAt) > now));

  if (isComingSoon) {
    return (
        <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
            <span className="text-[10px] font-bold text-amber-700 uppercase tracking-widest italic">Preview Catalog</span>
        </div>
    );
  }

  if (isEnded) {
    return (
        <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-zinc-300" />
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest italic">Auction Closed</span>
        </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
        <div className={cn(
          "h-2 w-2 rounded-full animate-pulse",
          isUpcoming ? "bg-blue-500" : "bg-emerald-500"
        )} />
        <span className="text-[10px] font-bold text-zinc-900 uppercase tracking-widest italic">
            {isUpcoming ? 'Opening Soon' : 'Open for Bidding'}
        </span>
    </div>
  );
}
