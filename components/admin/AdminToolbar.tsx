"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Calendar,
  FileText,
  Truck,
  Users,
  Settings,
  Shield,
  ArrowRight,
  AlertTriangle,
  Edit3,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isUuid } from "@/lib/utils";

export default function AdminToolbar() {
  const pathname = usePathname();
  const isAdminRoute = Boolean(pathname?.startsWith("/admin"));

  const [isAdmin, setIsAdmin] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [contextAction, setContextAction] = useState<{ label: string; href: string } | null>(null);
  const [stats, setStats] = useState({
    liveEvents: 0,
    pendingInvoices: 0,
    maintenanceMode: false,
  });

  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    if (isAdminRoute) return;
    let cancelled = false;

    async function fetchStats() {
      try {
        const [liveEventsRes, pendingInvoicesRes, settingsRes] = await Promise.all([
          supabase
            .from("auction_events")
            .select("id", { count: "exact", head: true })
            .eq("status", "live"),
          supabase
            .from("sales")
            .select("id", { count: "exact", head: true })
            .eq("status", "pending"),
          supabase
            .from("site_settings")
            .select("maintenance_mode")
            .eq("id", "global")
            .maybeSingle(),
        ]);

        if (!cancelled) {
          setStats({
            liveEvents: liveEventsRes.count || 0,
            pendingInvoices: pendingInvoicesRes.count || 0,
            maintenanceMode: Boolean(settingsRes.data?.maintenance_mode),
          });
        }
      } catch {
        // Non-critical toolbar stats
      }
    }

    async function checkAdmin(attempt = 0) {
      try {
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();
        if (error) throw error;
        const user = session?.user;
        if (user && !cancelled) {
          const { data } = await supabase
            .from("profiles")
            .select("role")
            .eq("id", user.id)
            .single();

          if (data?.role === "admin" && !cancelled) {
            setIsAdmin(true);
            fetchStats();
          }
        }
      } catch (err: any) {
        const isAbort =
          err?.name === "AbortError" ||
          err?.message?.includes("AbortError") ||
          err?.message?.includes("signal is aborted");
        if (isAbort && attempt < 2 && !cancelled) {
          await new Promise((r) => setTimeout(r, 150));
          return checkAdmin(attempt + 1);
        }
      }
    }

    checkAdmin();
    return () => {
      cancelled = true;
    };
  }, [supabase, isAdminRoute]);

  useEffect(() => {
    if (isAdminRoute || !isAdmin || !pathname) {
      setContextAction(null);
      return;
    }

    let cancelled = false;

    async function resolveContext() {
      const eventMatch = pathname.match(/^\/events\/([^/]+)$/);
      if (eventMatch) {
        const param = eventMatch[1];
        if (isUuid(param)) {
          if (!cancelled) setContextAction({ label: "Manage Event", href: `/admin/events/${param}` });
          return;
        }
        const { data } = await supabase
          .from("auction_events")
          .select("id")
          .eq("slug", param)
          .maybeSingle();
        if (!cancelled && data?.id) {
          setContextAction({ label: "Manage Event", href: `/admin/events/${data.id}` });
        }
        return;
      }

      const auctionMatch = pathname.match(/^\/auctions\/([^/]+)$/);
      if (auctionMatch) {
        const param = auctionMatch[1];
        if (isUuid(param)) {
          if (!cancelled) setContextAction({ label: "Edit Lot", href: `/admin/auctions/edit/${param}` });
          return;
        }
        const { data } = await supabase
          .from("auctions")
          .select("id")
          .eq("slug", param)
          .maybeSingle();
        if (!cancelled && data?.id) {
          setContextAction({ label: "Edit Lot", href: `/admin/auctions/edit/${data.id}` });
        }
        return;
      }

      const profileMatch = pathname.match(/^\/profile\/([^/]+)$/);
      if (profileMatch) {
        if (!cancelled) setContextAction({ label: "Customer Profile", href: `/admin/users/${profileMatch[1]}` });
        return;
      }

      const saleMatch = pathname.match(/^\/(?:invoices|gate-pass)\/([^/]+)/);
      if (saleMatch) {
        if (!cancelled) setContextAction({ label: "Open Invoice", href: `/admin/sales/${saleMatch[1]}` });
        return;
      }

      if (!cancelled) setContextAction(null);
    }

    resolveContext();
    return () => {
      cancelled = true;
    };
  }, [pathname, isAdmin, isAdminRoute, supabase]);

  if (isAdminRoute || !isAdmin || dismissed) return null;

  const quickLinks = [
    { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
    { label: "Events", href: "/admin/events", icon: Calendar },
    { label: "Invoices", href: "/admin/sales", icon: FileText },
    { label: "Pickups", href: "/admin/logistics", icon: Truck },
    { label: "Customers", href: "/admin/users", icon: Users },
    { label: "Settings", href: "/admin/settings", icon: Settings },
  ];

  return (
    <div className="bg-zinc-950/95 text-white py-1.5 px-3 sm:px-4 sticky top-0 z-[100] border-b border-white/10 backdrop-blur-md print:hidden font-sans not-italic">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        {/* Left: Admin pill + Live Signals */}
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 bg-primary/15 text-primary px-2.5 py-1 rounded-lg border border-primary/30 text-[10px] font-black uppercase tracking-wider shrink-0 hover:bg-primary/25 transition-colors"
          >
            <Shield className="h-3 w-3" />
            Admin
          </Link>

          <div className="hidden lg:flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            <Link
              href="/admin/events"
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
            >
              <span
                className={
                  stats.liveEvents > 0
                    ? "h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"
                    : "h-1.5 w-1.5 rounded-full bg-zinc-600"
                }
              />
              {stats.liveEvents} Live
            </Link>

            {stats.pendingInvoices > 0 && (
              <>
                <span className="text-zinc-700">•</span>
                <Link
                  href="/admin/sales"
                  className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 transition-colors"
                >
                  <AlertTriangle size={11} />
                  {stats.pendingInvoices} Pending
                </Link>
              </>
            )}

            {stats.maintenanceMode && (
              <>
                <span className="text-zinc-700">•</span>
                <Link
                  href="/admin/settings"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30"
                >
                  Maintenance ON
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Center/Right: Aligned Quick Links + Contextual Edit Button + Dismiss */}
        <div className="flex items-center gap-1.5">
          <nav className="hidden md:flex items-center gap-0.5">
            {quickLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider text-zinc-300 hover:text-white hover:bg-white/10 transition-all"
              >
                <item.icon size={12} className="text-zinc-400" />
                {item.label}
              </Link>
            ))}
          </nav>

          {contextAction ? (
            <Link
              href={contextAction.href}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-primary hover:bg-teal-400 text-zinc-950 text-[10px] font-black uppercase tracking-wider transition-all shrink-0"
            >
              <Edit3 size={11} />
              {contextAction.label}
              <ArrowRight size={11} />
            </Link>
          ) : (
            <Link
              href="/admin"
              className="md:hidden inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-primary hover:bg-teal-400 text-zinc-950 text-[10px] font-black uppercase tracking-wider transition-all shrink-0"
            >
              Dashboard <ArrowRight size={11} />
            </Link>
          )}

          <button
            type="button"
            onClick={() => setDismissed(true)}
            title="Hide admin bar until next reload"
            className="p-1 text-zinc-500 hover:text-white hover:bg-white/10 rounded-lg transition-colors ml-0.5"
          >
            <X size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
