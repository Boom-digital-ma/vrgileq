"use client";

import { useState, useEffect } from "react";
import { Timer, ShieldCheck, Lock } from "lucide-react";
import RegistrationButton from "./RegistrationButton";
import { cn, formatEventDate } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";

interface ProtocolCardsProps {
  event: {
    id: string;
    start_at: string;
    ends_at: string;
    deposit_amount: number;
    status: string;
  };
  hasLots?: boolean;
}

export default function ProtocolCards({ event, hasLots = true }: ProtocolCardsProps) {
  const [now, setNow] = useState<Date | null>(null);
  const [status, setStatus] = useState(event.status);
  const supabase = createClient();

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);

    const channel = supabase
      .channel(`rules-event-${event.id}`)
      .on('postgres_changes', { 
        event: 'UPDATE', 
        schema: 'public', 
        table: 'auction_events',
        filter: `id=eq.${event.id}`
      }, (payload: any) => {
        setStatus(payload.new.status);
      })
      .subscribe();

    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [event.id, supabase]);

  const isComingSoon = status === 'coming_soon';
  const isEnded = !isComingSoon && status !== 'draft' && !!(now && (status === 'closed' || (status !== 'live' && new Date(event.ends_at) <= now)));
  const isUpcoming = isComingSoon || !!(now && (status === 'scheduled' || (status === 'live' && new Date(event.start_at) > now)));
  const registrationLocked = isUpcoming || !hasLots;

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 mb-9">
        {/* CARD 1: Timing */}
        <div className="md:col-span-3 bg-white border border-zinc-200/80 rounded-2xl p-5 shadow-xs flex items-center gap-4">
            <div className="bg-primary/10 p-3 rounded-xl text-primary shrink-0">
                <Timer size={20} />
            </div>
            <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase text-zinc-400 tracking-wider mb-1 truncate">
                    {isComingSoon || !hasLots ? 'Schedule' : (isUpcoming ? 'Starts On' : 'Ending On')}
                </p>
                <p className="text-sm font-bold text-secondary leading-snug">
                    {isComingSoon || !hasLots
                        ? 'Coming Soon'
                        : (isUpcoming 
                            ? `${formatEventDate(event.start_at)}`
                            : `${formatEventDate(event.ends_at)}`)
                    }
                </p>
            </div>
        </div>

        {/* CARD 2: Bidding Hold */}
        <div className="md:col-span-3 bg-white border border-zinc-200/80 rounded-2xl p-5 shadow-xs flex items-center gap-4">
            <div className="bg-primary/10 p-3 rounded-xl text-primary shrink-0">
                <ShieldCheck size={20} />
            </div>
            <div>
                <p className="text-[10px] font-bold uppercase text-zinc-400 tracking-wider mb-1 truncate">Authorization Hold</p>
                <p className="text-xl font-bold text-secondary leading-none tabular-nums">${Number(event.deposit_amount).toLocaleString()}</p>
            </div>
        </div>

        {/* CARD 3: Bidding Access */}
        {!isEnded ? (
            <div className={cn(
                "md:col-span-6 rounded-2xl p-5 flex flex-col justify-center relative overflow-hidden transition-all duration-300",
                registrationLocked ? "bg-zinc-100 border border-zinc-200" : "bg-secondary text-white shadow-lg shadow-secondary/15"
            )}>
                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <div className={cn(
                            "p-3 rounded-xl shrink-0",
                            registrationLocked ? "bg-zinc-200 text-zinc-500" : "bg-white/10 text-primary"
                        )}>
                            <Lock size={19} />
                        </div>
                        <div>
                            <h3 className={cn("text-base font-bold font-display leading-tight", registrationLocked ? "text-secondary" : "text-white")}>
                                Bidding Access
                            </h3>
                            <p className={cn("text-xs font-medium mt-0.5", registrationLocked ? "text-zinc-500" : "text-white/70")}>
                                {registrationLocked ? "Registration opens at launch" : "Authorize your card to bid"}
                            </p>
                        </div>
                    </div>
                    <div className="w-full sm:w-auto sm:min-w-[230px]">
                        <RegistrationButton eventId={event.id} depositAmount={Number(event.deposit_amount)} isUpcoming={registrationLocked} />
                    </div>
                </div>
            </div>
        ) : (
            <div className="md:col-span-6 bg-zinc-900 rounded-2xl p-5 text-white flex items-center gap-4">
                <div className="p-3 rounded-xl bg-white/10 text-zinc-400">
                    <Lock size={19} />
                </div>
                <div>
                    <p className="text-[10px] font-bold uppercase text-zinc-400 tracking-wider mb-0.5">Event Status</p>
                    <p className="text-base font-bold font-display leading-none">Bidding Closed</p>
                </div>
            </div>
        )}
    </div>
  );
}
