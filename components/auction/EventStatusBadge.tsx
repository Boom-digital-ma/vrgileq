"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface EventStatusBadgeProps {
  initialStatus: string;
  startAt: string;
  endsAt: string;
  eventId: string;
}

export default function EventStatusBadge({ initialStatus, startAt, endsAt, eventId }: EventStatusBadgeProps) {
  const [status, setStatus] = useState(initialStatus);
  const [now, setNow] = useState<Date | null>(null);
  const supabase = createClient();

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);

    const channel = supabase
      .channel(`event-status-${eventId}`)
      .on('postgres_changes', { 
        event: 'UPDATE', 
        schema: 'public', 
        table: 'auction_events',
        filter: `id=eq.${eventId}`
      }, (payload: any) => {
        setStatus(payload.new.status);
      })
      .subscribe();

    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [eventId, supabase]);

  const isComingSoon = status === 'coming_soon';
  const isEnded = !isComingSoon && status !== 'draft' && now && (status === 'closed' || (status !== 'live' && new Date(endsAt) <= now));
  const isUpcoming = !isComingSoon && now && (status === 'scheduled' || (status === 'live' && new Date(startAt) > now));
  const displayStatus = isComingSoon ? 'coming_soon' : (isEnded ? 'closed' : (isUpcoming ? 'upcoming' : 'live'));
  const isLive = displayStatus === 'live';

  return (
    <span className={cn(
        "px-3 py-1 rounded-full font-bold uppercase text-[9px] tracking-widest border italic transition-all",
        isLive ? "bg-rose-50 text-rose-600 border-rose-100 animate-pulse" : 
        isEnded ? "bg-zinc-900 text-white border-zinc-900 shadow-sm" :
        isComingSoon ? "bg-amber-50 text-amber-700 border-amber-200" :
        "bg-blue-500 text-white border-blue-500 shadow-lg shadow-blue-500/20"
    )}>
        {isComingSoon ? 'Coming Soon' : `${displayStatus} Event`}
    </span>
  );
}
