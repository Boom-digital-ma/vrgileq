'use client'

import React, { useState, useEffect } from "react"
import { useLogout, useGetIdentity } from "@refinedev/core"
import { 
  LayoutDashboard, 
  Gavel, 
  Users as UsersIcon, 
  LogOut, 
  Package,
  Calendar,
  Settings,
  FileText,
  Truck,
  Globe,
  Loader2
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"

export const AdminSider = ({ isOpen, onClose }: { isOpen?: boolean, onClose?: () => void }) => {
  const { mutate: logout } = useLogout()
  const pathname = usePathname()
  const { data: identity, isLoading: isIdentityLoading } = useGetIdentity<any>()
  const [dbRole, setDbRole] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  
  const supabase = createClient()

  useEffect(() => {
    let cancelled = false

    async function fetchRole(attempt = 0) {
      try {
        const { data: { session }, error } = await supabase.auth.getSession()
        if (error) throw error
        if (session?.user && !cancelled) {
          const { data } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', session.user.id)
            .single()
          if (data && !cancelled) setDbRole(data.role)
        }
      } catch (err: any) {
        const isAbort =
          err?.name === 'AbortError' ||
          err?.message?.includes('AbortError') ||
          err?.message?.includes('signal is aborted')
        if (isAbort && attempt < 2 && !cancelled) {
          await new Promise((r) => setTimeout(r, 150))
          await fetchRole(attempt + 1)
          return
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchRole()
    return () => {
      cancelled = true
    }
  }, [supabase])

  const userRole = dbRole || identity?.role || 'client'

  const menuGroups = [
    {
      label: "Main",
      roles: ["admin"],
      items: [
        { label: "Overview", route: "/admin", icon: LayoutDashboard, roles: ["admin"] },
      ]
    },
    {
      label: "Inventory Management",
      roles: ["admin"],
      items: [
        { label: "Auction Events", route: "/admin/events", icon: Calendar, roles: ["admin"] },
        { label: "Lots Inventory", route: "/admin/auctions", icon: Package, roles: ["admin"] },
      ]
    },
    {
      label: "Post-Auction & Logistics",
      roles: ["admin", "logistics"],
      items: [
        { label: "Sales & Invoices", route: "/admin/sales", icon: FileText, roles: ["admin"] },
        { label: "Warehouse Logistics", route: "/admin/logistics", icon: Truck, roles: ["admin", "logistics"] },
      ]
    },
    {
      label: "Platform Data",
      roles: ["admin"],
      items: [
        { label: "Live Bids", route: "/admin/bids", icon: Gavel, roles: ["admin"] },
        { label: "Users", route: "/admin/users", icon: UsersIcon, roles: ["admin"] },
      ]
    }
  ]

  // Filter groups and items based on role
  const filteredGroups = menuGroups
    .filter(group => group.roles.includes(userRole))
    .map(group => ({
      ...group,
      items: group.items.filter(item => item.roles.includes(userRole))
    }))
    .filter(group => group.items.length > 0)

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-zinc-900/50 backdrop-blur-sm z-40 lg:hidden" 
          onClick={onClose}
        />
      )}

      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-zinc-200 flex flex-col h-screen font-sans antialiased transition-transform duration-300 lg:sticky lg:top-0 lg:translate-x-0",
        isOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        {/* Brand */}
        <div className="px-5 py-5 flex items-center justify-between border-b border-zinc-100">
          <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 bg-zinc-900 rounded-xl flex items-center justify-center shadow-sm">
                  <Package className="text-white h-4 w-4" />
              </div>
              <div className="flex flex-col">
                  <span className="font-black uppercase tracking-tighter text-zinc-900 text-base leading-none italic">Virginia</span>
                  <span className="text-[9px] font-bold text-zinc-400 uppercase tracking-[0.2em] mt-0.5">Liquidation</span>
              </div>
          </div>
          {/* Mobile Close Button */}
          <button onClick={onClose} className="lg:hidden p-2 text-zinc-400 hover:text-zinc-900">
            <LogOut className="rotate-180" size={18} />
          </button>
        </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        {loading ? (
            <div className="flex flex-col items-center justify-center py-10 gap-2">
                <Loader2 className="h-5 w-5 text-zinc-300 animate-spin" />
                <span className="text-[8px] font-bold text-zinc-300 uppercase tracking-widest">Verifying Auth</span>
            </div>
        ) : (
            filteredGroups.map((group) => (
                <div key={group.label} className="space-y-1">
                    <h3 className="px-3 text-[9px] font-black uppercase tracking-[0.2em] text-zinc-400">
                    {group.label}
                    </h3>
                    <div className="space-y-0.5">
                    {group.items.map((item) => {
                        const isActive = pathname === item.route || (item.route !== '/admin' && pathname.startsWith(item.route))
                        return (
                        <Link
                            key={item.route}
                            href={item.route}
                            className={cn(
                            "flex items-center justify-between px-3 py-2 rounded-xl text-[11px] font-bold uppercase tracking-tight transition-all group",
                            isActive 
                                ? "bg-zinc-900 text-white shadow-sm" 
                                : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900"
                            )}
                        >
                            <div className="flex items-center gap-2.5">
                            <item.icon size={15} className={cn(isActive ? "text-primary" : "text-zinc-400 group-hover:text-zinc-900")} />
                            {item.label}
                            </div>
                            {isActive && <div className="h-1.5 w-1.5 rounded-full bg-primary" />}
                        </Link>
                        )
                    })}
                    </div>
                </div>
            ))
        )}
      </nav>

      {/* Footer: Settings, Public Site & Logout */}
      <div className="p-3 border-t border-zinc-100 space-y-1">
        {!loading && userRole === 'admin' && (
            <Link 
            href="/admin/settings"
            className={cn(
                "w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all",
                pathname === "/admin/settings" 
                ? "bg-zinc-900 text-white shadow-sm" 
                : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900"
            )}
            >
                <Settings size={15} />
                System Settings
            </Link>
        )}
        <div className="flex items-center justify-between gap-1 pt-0.5">
          <button 
            onClick={() => { toast.success("You have been signed out."); logout(); }}
            className="flex-1 flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-500 hover:bg-rose-50 transition-all"
          >
            <LogOut size={15} />
            Sign Out
          </button>
          <Link
            href="/"
            target="_blank"
            title="View Public Site"
            className="px-2.5 py-2 rounded-xl text-[10px] font-bold text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 transition-all flex items-center gap-1"
          >
            <Globe size={13} /> Site
          </Link>
        </div>
      </div>
    </aside>
    </>
  )
}
