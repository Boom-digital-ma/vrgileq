'use client'

import { useEffect, useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Gavel, Star, Trophy, Clock, Package, ArrowRight, CreditCard, ShieldCheck, Plus, Trash2, ShieldAlert, Loader2, History, User, Settings, Lock, ChevronRight, FileText, Truck, Zap, Calendar } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import { Elements } from '@stripe/react-stripe-js'
import { loadStripe } from '@stripe/stripe-js'
import CardValidation from '@/components/auth/CardValidation'
import { getPaymentMethods, deletePaymentMethod, setDefaultPaymentMethod } from '@/app/actions/payment'
import { changeEmail } from '@/app/actions/auth'
import { updateProfile, deleteAccount } from '@/app/actions/users'
import { cn, getOptimizedImageUrl, formatEventDate } from '@/lib/utils'
import { toast } from 'sonner'

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!)
const profileTabIds = ['bids', 'won', 'watchlist', 'payment', 'security', 'info', 'invoices'] as const
type ProfileTab = typeof profileTabIds[number]

export default function ProfilePage({ targetUserId }: { targetUserId?: string }) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('bids')
  const [data, setData] = useState<{ bids: any[], wonLots: any[], invoices: any[], watchlist: any[], profile: any, cards: any[] }>({ 
    bids: [], wonLots: [], invoices: [], watchlist: [], profile: null, cards: [] 
  })
  const [loading, setLoading] = useState(true)
  const [emailLoading, setEmailLoading] = useState(false)
  const [profileLoading, setProfileLoading] = useState(false)
  const [message, setMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null)
  const [showAddCard, setShowAddCard] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [viewerIsAdmin, setViewerIsAdmin] = useState(false)
  const supabase = createClient()

  useEffect(() => {
    const syncTabFromHash = () => {
      const tab = profileTabIds.find((tabId) => tabId === window.location.hash.slice(1))
      if (tab) setActiveTab(tab)
    }

    syncTabFromHash()
    window.addEventListener('hashchange', syncTabFromHash)
    return () => window.removeEventListener('hashchange', syncTabFromHash)
  }, [])

  async function fetchData() {
    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser()
      if (!currentUser) {
        window.location.href = '/auth/signin'
        return
      }
      setUser(currentUser)

      const { data: viewerProfile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', currentUser.id)
        .single()

      const isAdmin = viewerProfile?.role === 'admin' || currentUser.user_metadata?.role === 'admin'
      setViewerIsAdmin(isAdmin)
      const finalUserId = (isAdmin && targetUserId) ? targetUserId : currentUser.id

      const [profileRes, cardsRes, bidsRes, wonLotsRes, invoicesRes, watchRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', finalUserId).single(),
        isAdmin && targetUserId ? [] : getPaymentMethods(),
        supabase
          .from('bids')
          .select('*, auctions(*, auction_images(*), auction_events(title))')
          .eq('user_id', finalUserId)
          .order('created_at', { ascending: false }),
        supabase
          .from('auctions')
          .select('*, auction_images(*), auction_events(title)')
          .eq('winner_id', finalUserId)
          .in('status', ['sold', 'ended'])
          .order('ends_at', { ascending: false }),
        supabase
          .from('sales')
          .select('*, sale_items(*, auction:auctions(*, auction_images(*))), event:auction_events(title)')
          .eq('winner_id', finalUserId)
          .order('created_at', { ascending: false }),
        supabase
          .from('watchlist')
          .select('*, auctions(*, auction_images(*), auction_events(title))')
          .eq('user_id', finalUserId)
      ])

      const uniqueBidsMap = new Map()
      bidsRes.data?.forEach((bid: any) => {
        if (!uniqueBidsMap.has(bid.auction_id) && bid.auctions?.status === 'live') {
          uniqueBidsMap.set(bid.auction_id, bid)
        }
      })

      setData({
        bids: Array.from(uniqueBidsMap.values()),
        wonLots: wonLotsRes.data || [],
        invoices: invoicesRes.data || [],
        watchlist: (watchRes.data?.map((w: any) => w.auctions) || []).filter(Boolean),
        profile: profileRes.data,
        cards: cardsRes
      })
    } catch (e) {
      console.error('[Profile] fetchData error:', e)
      toast.error('Failed to load profile data. Please refresh.')
    } finally {
      setLoading(false)
    }
  }

  const participatingIdsRef = useRef<Set<string>>(new Set())

  // Keep track of participating lot IDs to only re-trigger fetch for relevant events
  useEffect(() => {
    const ids = new Set<string>([
      ...(data.bids?.map((b: any) => b.auction_id) || []),
      ...(data.watchlist?.map((w: any) => w.id) || [])
    ])
    participatingIdsRef.current = ids
  }, [data.bids, data.watchlist])

  useEffect(() => {
    fetchData()
  }, [supabase])

  // Realtime subscription for bids and auctions changes to keep status in sync
  useEffect(() => {
    if (!user) return

    const channel = supabase
      .channel(`profile-sync-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'auctions'
      }, (payload: any) => {
        if (participatingIdsRef.current.has(payload.new?.id)) {
            fetchData()
        }
      })
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'bids'
      }, (payload: any) => {
        if (participatingIdsRef.current.has(payload.new?.auction_id)) {
            fetchData()
        }
      })
      .subscribe()

    return () => {
        supabase.removeChannel(channel)
    }
  }, [supabase, user])

  const handleEmailChange = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setEmailLoading(true)
    setMessage(null)
    const formData = new FormData(e.currentTarget)
    const newEmail = formData.get('email') as string
    
    const res = await changeEmail(newEmail)
    if (res.error) {
        toast.error(res.error)
    } else {
        toast.success(res.success || 'Success')
    }
    setEmailLoading(false)
  }

  const handleProfileUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setProfileLoading(true)
    setMessage(null)
    const formData = new FormData(e.currentTarget)
    
    const res = await updateProfile(formData)
    if (res.error) {
        toast.error(res.error)
    } else {
        toast.success(res.success || 'Profile Updated')
        fetchData()
    }
    setProfileLoading(false)
  }

  const handleDeleteCard = async (paymentMethodId: string) => {
    if (!confirm("Are you sure? This may restrict your ability to bid.")) return
    setLoading(true)
    const res = await deletePaymentMethod(paymentMethodId)
    if (res.success) {
        toast.success("Card removed successfully")
        await fetchData()
    } else {
        toast.error("Failed to delete card: " + res.error)
    }
    setLoading(false)
  }

  const handleSetDefault = async (paymentMethodId: string) => {
    setLoading(true)
    const res = await setDefaultPaymentMethod(paymentMethodId)
    if (res.success) {
        toast.success("Primary card updated")
        await fetchData()
    } else {
        toast.error("Error: " + res.error)
    }
    setLoading(false)
  }

  const handleDeleteAccount = async () => {
    if (!confirm("CRITICAL: Permanently delete your account?")) return
    setLoading(true)
    const res = await deleteAccount()
    if (res.success) {
        await supabase.auth.signOut()
        window.location.href = '/?account_deleted=true'
    } else {
        toast.error("Error: " + res.error)
        setLoading(false)
    }
  }

  const isAdminViewing = !!(targetUserId && viewerIsAdmin)

  const inputClasses = "w-full bg-zinc-50 border border-zinc-200 rounded-xl py-3 px-4 text-sm font-medium text-secondary placeholder:text-zinc-400 focus:outline-none focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10 transition-all disabled:opacity-50"
  const labelClasses = "block text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1 mb-1.5"

  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary">
      {/* Admin Mode Indicator */}
      {isAdminViewing && (
        <div className="bg-secondary text-white py-2.5 px-6 text-xs font-semibold flex flex-wrap items-center justify-between gap-3 border-b border-primary/30">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck size={15} className="text-primary" />
              <span>Client View (Admin Read-Only): {data.profile?.full_name || 'Customer'}</span>
            </div>
            <Link
              href={`/admin/users/${targetUserId}`}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-primary text-white text-xs font-semibold transition-colors"
            >
              ← Back to Admin Profile
            </Link>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="relative overflow-hidden border-b border-zinc-200 bg-white py-10 md:py-12">
        <div className="relative z-10 mx-auto flex max-w-7xl flex-col justify-between gap-6 px-6 md:flex-row md:items-end">
          <div>
            <div className="flex items-center gap-2.5 mb-3">
                <div className="h-[2px] w-7 bg-primary rounded-full" />
                <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-primary">Bidder Account</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-bold leading-tight tracking-tight text-secondary font-display">
              {data.profile?.full_name?.split(' ')[0] || user?.user_metadata?.full_name?.split(' ')[0] || 'My Account'}.
            </h1>
            <div className="flex flex-wrap items-center gap-3 mt-3">
                {data.profile?.is_verified && (
                    <div className="bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full text-[11px] font-semibold border border-emerald-200 flex items-center gap-1.5">
                        <ShieldCheck size={13} /> Verified Member
                    </div>
                )}
                <span className="text-zinc-500 text-xs font-medium">
                  {isAdminViewing ? (data.profile?.email || '') : user?.email}
                </span>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="min-w-[125px] rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
                <div className="text-[10px] font-bold uppercase text-zinc-500 tracking-wider mb-1">Active Bids</div>
                <div className="text-3xl font-bold text-secondary font-display tabular-nums leading-none">{loading ? '—' : data.bids.length}</div>
            </div>
            <div className="min-w-[125px] rounded-2xl bg-secondary p-4 text-white shadow-md">
                <div className="text-[10px] font-bold uppercase text-white/60 tracking-wider mb-1">Lots Won</div>
                <div className="text-3xl font-bold font-display tabular-nums leading-none">{loading ? '—' : data.wonLots.length}</div>
            </div>
          </div>
        </div>
        <div className="absolute top-0 right-0 w-1/3 h-full bg-gradient-to-l from-primary/5 to-transparent opacity-60 pointer-events-none" />
      </div>

      <div className="mx-auto max-w-7xl px-6 py-8 md:py-10">
        <div className="flex flex-col gap-7 lg:flex-row">
          {/* Sidebar Nav */}
          <aside className="lg:w-64 shrink-0">
            <nav className="flex flex-col gap-1.5 sticky top-28">
              {[
                { id: 'bids', label: 'My Bids', icon: Gavel },
                { id: 'won', label: 'Won Lots', icon: Trophy },
                { id: 'invoices', label: 'Invoices', icon: FileText },
                { id: 'watchlist', label: 'Watchlist', icon: Star },
                { id: 'payment', label: 'Payment Methods', icon: CreditCard },
                { id: 'info', label: 'Profile Info', icon: User },
                { id: 'security', label: 'Security', icon: Lock },
              ].filter(t => isAdminViewing ? !['payment', 'security'].includes(t.id) : true).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={cn(
                    "flex items-center justify-between px-4 py-3 text-xs font-semibold transition-all rounded-xl border",
                    activeTab === tab.id 
                    ? "bg-secondary text-white border-secondary shadow-sm" 
                    : "bg-white text-zinc-600 border-zinc-200/80 hover:border-zinc-300 hover:text-secondary"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <tab.icon size={16} strokeWidth={activeTab === tab.id ? 2.25 : 1.75} />
                    {tab.label}
                  </div>
                  {activeTab === tab.id && <ChevronRight size={14} className="text-primary" />}
                </button>
              ))}
            </nav>
          </aside>

          {/* Main Content Area */}
          <div className="flex-1 min-w-0">
            {loading ? (
                <div className="py-16 text-center">
                    <Loader2 size={30} className="mx-auto text-primary animate-spin mb-3" />
                    <p className="text-xs font-medium text-zinc-400">Loading your account...</p>
                </div>
            ) : (
                <div className="space-y-5">
                  
                  {activeTab === 'payment' && (
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-4">
                          <div>
                              <h2 className="text-2xl font-bold tracking-tight font-display text-secondary">Payment Methods</h2>
                              <p className="text-xs text-zinc-500 mt-0.5">Manage your saved cards for bidding and invoices</p>
                          </div>
                          {!showAddCard && (
                              <button 
                                  onClick={() => setShowAddCard(true)}
                                  className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold uppercase text-xs tracking-wider hover:bg-secondary transition-all shadow-sm flex items-center gap-2"
                              >
                                  <Plus size={15} /> Add New Card
                              </button>
                          )}
                      </div>

                      {showAddCard ? (
                          <div className="max-w-2xl rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xs">
                              <div className="mb-5 flex items-center justify-between">
                                  <div className="flex items-center gap-2 text-primary">
                                    <Lock size={15} />
                                    <span className="text-xs font-bold uppercase tracking-wider">Secure Card Entry</span>
                                  </div>
                                  <button onClick={() => setShowAddCard(false)} className="text-xs font-semibold text-zinc-400 hover:text-rose-600 transition-colors">Cancel</button>
                              </div>
                              <Elements stripe={stripePromise} options={{ locale: 'en' }}>
                                  <CardValidation onOptionalSuccess={() => { fetchData(); setShowAddCard(false); }} />
                              </Elements>
                          </div>
                      ) : (
                          <div className="grid grid-cols-1 gap-3.5">
                              {data.cards.map((card) => (
                                <div key={card.id} className="bg-white border border-zinc-200/80 p-5 rounded-2xl flex flex-wrap items-center justify-between gap-4 hover:border-primary/30 transition-all">
                                    <div className="flex items-center gap-4">
                                        <div className="h-12 w-12 bg-zinc-50 rounded-xl flex items-center justify-center text-primary border border-zinc-200/80">
                                            <CreditCard size={22} strokeWidth={1.75} />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2.5 mb-0.5">
                                                <p className="font-bold text-secondary capitalize text-sm">{card.brand} •••• {card.last4}</p>
                                                <span className="bg-emerald-50 text-emerald-700 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-emerald-200">Verified</span>
                                            </div>
                                            <p className="text-xs text-zinc-500">Expires {card.exp_month}/{card.exp_year}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        {card.id === data.profile?.default_payment_method_id ? (
                                            <span className="bg-secondary text-white text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-lg">Primary</span>
                                        ) : (
                                            <button onClick={() => handleSetDefault(card.id)} className="text-xs font-semibold text-zinc-500 hover:text-primary transition-colors">Set as Primary</button>
                                        )}
                                        <button onClick={() => handleDeleteCard(card.id)} className="p-2.5 bg-rose-50 text-rose-500 hover:text-rose-700 hover:bg-rose-100 rounded-xl transition-all"><Trash2 size={15} /></button>
                                    </div>
                                </div>
                              ))}
                              {data.cards.length === 0 && (
                                  <div className="rounded-3xl border border-dashed border-zinc-200 bg-white py-12 text-center">
                                      <ShieldAlert size={40} className="mx-auto text-zinc-300 mb-3" />
                                      <p className="text-sm font-medium text-zinc-500">No payment cards saved yet</p>
                                  </div>
                              )}
                          </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'info' && (
                    <div className="space-y-5">
                      <div className="border-b border-zinc-200 pb-4">
                          <h2 className="text-2xl font-bold tracking-tight font-display text-secondary">Profile Information</h2>
                          <p className="text-xs text-zinc-500 mt-0.5">Your contact details and billing address</p>
                      </div>

                      <form onSubmit={handleProfileUpdate} className="space-y-5">
                          <div className="space-y-4 rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xs">
                              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                  <div>
                                      <label className={labelClasses}>Full Name</label>
                                      <input disabled={isAdminViewing} name="fullName" type="text" defaultValue={data.profile?.full_name} className={inputClasses} />
                                  </div>
                                  <div>
                                      <label className={labelClasses}>Phone Number</label>
                                      <input disabled={isAdminViewing} name="phone" type="tel" defaultValue={data.profile?.phone} className={inputClasses} />
                                  </div>
                              </div>
                              <div>
                                  <label className={labelClasses}>Street Address</label>
                                  <input disabled={isAdminViewing} name="address" type="text" defaultValue={data.profile?.address_line} className={inputClasses} />
                              </div>
                              <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                                  <div>
                                      <label className={labelClasses}>City</label>
                                      <input disabled={isAdminViewing} name="city" type="text" defaultValue={data.profile?.city} className={inputClasses} />
                                  </div>
                                  <div>
                                      <label className={labelClasses}>State</label>
                                      <input disabled={isAdminViewing} name="state" type="text" defaultValue={data.profile?.state} className={inputClasses} />
                                  </div>
                                  <div>
                                      <label className={labelClasses}>ZIP Code</label>
                                      <input disabled={isAdminViewing} name="zip" type="text" defaultValue={data.profile?.zip_code} className={inputClasses} />
                                  </div>
                              </div>
                          </div>
                          {!isAdminViewing && (
                            <button disabled={profileLoading} className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-secondary py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-md transition-all hover:bg-primary active:scale-[0.99] disabled:opacity-50">
                                {profileLoading ? <Loader2 size={16} className="animate-spin" /> : <Settings size={16} />} Save Changes
                            </button>
                          )}
                      </form>
                    </div>
                  )}

                  {activeTab === 'bids' && (
                    <div className="space-y-4">
                      <div className="mb-4 flex items-center gap-3 border-b border-zinc-200 pb-4">
                        <Gavel size={20} className="text-primary" />
                        <h2 className="text-2xl font-bold font-display text-secondary">My Live Bids</h2>
                      </div>
                      {data.bids.length === 0 ? (
                        <EmptyState message="No active bids right now" link="/" linkText="Browse Auctions" />
                      ) : (
                        data.bids.map((bid) => (
                          <AuctionRow key={bid.id} auction={bid.auctions} bidAmount={bid.amount} maxBid={bid.max_amount} status={bid.status} currentUserId={data.profile?.id} />
                        ))
                      )}
                    </div>
                  )}

                  {activeTab === 'won' && (
                    <div className="space-y-4">
                      <div className="mb-4 flex items-center gap-3 border-b border-zinc-200 pb-4">
                        <Trophy size={20} className="text-primary" />
                        <h2 className="text-2xl font-bold font-display text-secondary">Won Lots</h2>
                      </div>
                      {data.wonLots.length === 0 ? (
                        <EmptyState message="No won lots yet" link="/" linkText="Start Bidding" />
                      ) : (
                        data.wonLots.map((lot) => (
                          <AuctionRow 
                            key={lot.id} 
                            auction={lot} 
                            bidAmount={lot.current_price} 
                            isWon 
                            status="sold"
                          />
                        ))
                      )}
                    </div>
                  )}

                  {activeTab === 'invoices' && (
                    <div className="space-y-4">
                      <div className="mb-4 flex items-center gap-3 border-b border-zinc-200 pb-4">
                        <FileText size={20} className="text-primary" />
                        <h2 className="text-2xl font-bold font-display text-secondary">Invoices &amp; Billing</h2>
                      </div>
                      {data.invoices.length === 0 ? (
                        <EmptyState message="No invoices yet" link="/" linkText="Browse Auctions" />
                      ) : (
                        data.invoices.map((sale) => (
                          <AcquisitionRow 
                            key={sale.id} 
                            sale={sale}
                          />
                        ))
                      )}
                    </div>
                  )}

                  {activeTab === 'watchlist' && (
                    <div className="space-y-4">
                      <div className="mb-4 flex items-center gap-3 border-b border-zinc-200 pb-4">
                        <Star size={20} className="text-primary" />
                        <h2 className="text-2xl font-bold font-display text-secondary">Watchlist</h2>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {data.watchlist.length === 0 ? (
                          <div className="col-span-full"><EmptyState message="Your watchlist is empty" link="/" linkText="Browse Auctions" /></div>
                        ) : (
                          data.watchlist.map((auction) => (
                            <div key={auction.id} className="bg-white border border-zinc-200/80 p-4 rounded-2xl group hover:border-primary/30 transition-all hover:shadow-md">
                                <div className="relative aspect-video mb-4 overflow-hidden rounded-xl border border-zinc-100">
                                    <Image src={getOptimizedImageUrl(auction.image_url || auction.auction_images?.[0]?.url || "/images/placeholder.jpg", { width: 400 })} alt={auction.title} fill className="object-cover group-hover:scale-105 transition-transform duration-500" sizes="400px" />
                                </div>
                                <Link href={`/auctions/${auction.slug || auction.id}`}>
                                    <h3 className="font-bold text-base mb-3 line-clamp-1 text-secondary font-display group-hover:text-primary transition-colors">{auction.title}</h3>
                                </Link>
                                <div className="flex justify-between items-center pt-3 border-t border-zinc-100">
                                    <span className="text-xl font-bold text-secondary font-display tabular-nums">${auction.current_price?.toLocaleString()}</span>
                                    <Link href={`/auctions/${auction.slug || auction.id}`} className="bg-zinc-50 text-zinc-500 p-2.5 rounded-xl hover:bg-primary hover:text-white transition-all border border-zinc-200/80">
                                        <ArrowRight size={16} />
                                    </Link>
                                </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {activeTab === 'security' && (
                    <div className="space-y-5">
                      <div className="border-b border-zinc-200 pb-4">
                          <h2 className="text-2xl font-bold tracking-tight font-display text-secondary">Account Security</h2>
                          <p className="text-xs text-zinc-500 mt-0.5">Manage your email, password, and account settings</p>
                      </div>
                      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
                          <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xs">
                              <h3 className="mb-4 border-b border-zinc-100 pb-3 text-base font-bold font-display text-secondary">Change Email</h3>
                              <form onSubmit={handleEmailChange} className="space-y-4">
                                  <div>
                                      <label className={labelClasses}>Current Email Address</label>
                                      <input disabled defaultValue={user?.email} className="w-full bg-zinc-50 border border-zinc-200 rounded-xl py-3 px-4 text-sm font-medium text-zinc-400 cursor-not-allowed" />
                                  </div>
                                  <div>
                                      <label className={labelClasses}>New Email Address</label>
                                      <input name="email" type="email" required placeholder="you@example.com" className={inputClasses} />
                                  </div>
                                  <button disabled={emailLoading} className="w-full bg-secondary text-white py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-primary transition-all active:scale-[0.99] shadow-sm">
                                      {emailLoading ? <Loader2 size={16} className="animate-spin mx-auto" /> : "Update Email"}
                                  </button>
                              </form>
                          </div>
                          <div className="space-y-5">
                              <div className="relative overflow-hidden rounded-3xl bg-secondary p-6 text-white shadow-md">
                                  <h3 className="text-base font-bold font-display mb-2">Change Password</h3>
                                  <p className="text-xs text-white/70 leading-relaxed mb-6">Reset your password securely using a verification code sent to your email address.</p>
                                  <Link href="/auth/forgot-password" className="inline-flex items-center gap-2 bg-white/10 text-white px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-white/20 transition-all border border-white/15">
                                      Reset Password <ArrowRight size={14} />
                                  </Link>
                              </div>
                              <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6">
                                  <h3 className="text-base font-bold font-display text-rose-700 mb-2">Delete Account</h3>
                                  <p className="text-xs text-rose-600/80 leading-relaxed mb-5">Permanently delete your account and associated data. This action cannot be undone.</p>
                                  <button onClick={handleDeleteAccount} className="text-xs font-bold uppercase tracking-wider text-rose-600 border-b-2 border-rose-300 hover:border-rose-600 transition-colors pb-0.5">
                                      Delete Account
                                  </button>
                              </div>
                          </div>
                      </div>
                    </div>
                  )}
                </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function AcquisitionRow({ sale }: { sale: any }) {
  const activeItems = (sale.sale_items || []).filter((i: any) => i.status !== 'refunded');
  const lotCount = activeItems.length || sale.sale_items?.length || 0;
  const firstItem = activeItems[0]?.auction || sale.sale_items?.[0]?.auction;
  const imgUrl = firstItem?.image_url || firstItem?.auction_images?.[0]?.url || "/images/placeholder.jpg";
  const totalAmount = Number(sale.total_amount || 0);
  const refundedAmount = Number(sale.refunded_amount || 0);
  const isVoid = sale.status === 'refunded' || sale.status === 'cancelled';
  const netAmount = isVoid ? 0 : Math.max(0, totalAmount - refundedAmount);
  const canShowPass = sale.status === 'paid' && netAmount > 0;

  return (
    <div className={cn(
      "group flex flex-col items-center gap-5 rounded-2xl border border-zinc-200/80 bg-white p-5 transition-all hover:border-primary/30 hover:shadow-md md:flex-row",
      isVoid && "opacity-75"
    )}>
      <div className="relative h-24 w-full md:w-36 shrink-0 overflow-hidden rounded-xl border border-zinc-100 bg-zinc-50 flex items-center justify-center">
        {lotCount > 0 ? (
            <>
                <Image src={getOptimizedImageUrl(imgUrl, { width: 200 })} alt="Invoice lot" fill className="object-cover group-hover:scale-105 transition-transform duration-500" sizes="200px" />
                <div className="absolute inset-0 bg-zinc-900/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="text-white text-xs font-bold">{lotCount} {lotCount === 1 ? "Lot" : "Lots"}</span>
                </div>
            </>
        ) : (
            <Package size={28} className="text-zinc-300" />
        )}
      </div>
      
      <div className="flex-1 min-w-0 text-center md:text-left">
        <div className="flex items-center justify-center md:justify-start gap-2 mb-1">
          <span className="text-xs font-semibold text-zinc-500">Invoice #{sale.invoice_number}</span>
          <span className={cn(
              "text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border",
              sale.status === 'paid'
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : sale.status === 'refunded'
                  ? "bg-rose-50 text-rose-700 border-rose-200"
                  : sale.status === 'cancelled'
                    ? "bg-zinc-100 text-zinc-600 border-zinc-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
          )}>{sale.status}</span>
        </div>
        <h3 className="text-lg font-bold text-secondary truncate group-hover:text-primary transition-colors font-display leading-snug">
            {(sale.event as any)?.title || 'Auction Event'}
        </h3>
        <div className="mt-1.5 flex flex-wrap justify-center gap-4 md:justify-start">
            <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Package size={13} className="text-primary" /> {lotCount} {lotCount === 1 ? "Lot" : "Lots"} Included
            </div>
            <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Calendar size={13} className="text-primary" /> Issued {formatEventDate(sale.created_at)}
            </div>
        </div>
      </div>

      <div className="flex flex-col items-center md:items-end gap-1.5 shrink-0">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          {isVoid ? (sale.status === 'refunded' ? 'Refunded' : 'Cancelled') : refundedAmount > 0 ? 'Net Paid' : 'Invoice Total'}
        </p>
        <div className="flex items-baseline gap-2">
          {isVoid && totalAmount > 0 && (
            <span className="text-sm font-semibold text-zinc-400 line-through tabular-nums">
              ${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          )}
          <div className={cn(
            "text-2xl font-bold font-display tabular-nums leading-none",
            isVoid ? "text-zinc-400" : "text-secondary"
          )}>
            ${netAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
        {!isVoid && refundedAmount > 0 && (
          <span className="text-[11px] font-semibold text-rose-600">
            -${refundedAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} refunded
          </span>
        )}
        
        <div className="mt-2 flex gap-2">
            <Link 
              href={`/invoices/${sale.id}`}
              className="flex items-center gap-1.5 bg-secondary text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-primary transition-all"
            >
              <FileText size={13} /> Invoice
            </Link>
            {canShowPass && (
            <Link 
                href={`/gate-pass/${sale.id}`}
                target="_blank"
                className="flex items-center gap-1.5 bg-emerald-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-emerald-700 transition-all"
            >
                <Truck size={13} /> Gate Pass
            </Link>
            )}
        </div>
      </div>

      <Link href={`/invoices/${sale.id}`} className="hidden md:flex rounded-xl border border-zinc-200/80 bg-zinc-50 p-3 text-zinc-400 transition-all hover:bg-primary hover:text-white hover:border-primary">
        <ArrowRight size={18} />
      </Link>
    </div>
  )
}

function AuctionRow({ auction, bidAmount, maxBid, status, isWon, saleId, currentUserId }: { auction: any, bidAmount: number, maxBid?: number, status?: string, isWon?: boolean, saleId?: string, currentUserId?: string }) {
  const isWinning = currentUserId ? (auction.winner_id === currentUserId) : (status === 'active');
  const imgUrl = auction.image_url || auction.auction_images?.[0]?.url || "/images/placeholder.jpg";

  return (
    <div className="group flex flex-col items-center gap-5 rounded-2xl border border-zinc-200/80 bg-white p-5 transition-all hover:border-primary/30 hover:shadow-md md:flex-row">
      <div className="relative h-24 w-full md:w-36 shrink-0 overflow-hidden rounded-xl border border-zinc-100">
        <Image src={getOptimizedImageUrl(imgUrl, { width: 200 })} alt={auction.title} fill className="object-cover group-hover:scale-105 transition-transform duration-500" sizes="200px" />
      </div>
      
      <div className="flex-1 min-w-0 text-center md:text-left">
        <div className="flex items-center justify-center md:justify-start gap-2 mb-1">
          <span className="text-xs font-semibold text-zinc-500">Lot #{auction.lot_number ?? auction.id.slice(0,8)}</span>
          {auction.auction_events?.title && (
            <>
              <span className="h-1 w-1 rounded-full bg-zinc-300" />
              <span className="text-xs font-semibold text-primary truncate">{auction.auction_events.title}</span>
            </>
          )}
        </div>
        <h3 className="text-lg font-bold text-secondary truncate group-hover:text-primary transition-colors font-display leading-snug">{auction.title}</h3>
        <div className="mt-1.5 flex flex-wrap justify-center gap-3 md:justify-start">
            <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Clock size={13} className="text-primary" /> Ends {formatEventDate(auction.ends_at)}
            </div>
            {isWon && (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    <Package size={12} /> Won
                </div>
            )}
        </div>
      </div>

      <div className="flex flex-col items-center md:items-end gap-1.5 shrink-0">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{isWon ? 'Winning Bid' : 'Current Bid'}</p>
        <div className="text-2xl font-bold text-secondary font-display tabular-nums leading-none">${bidAmount?.toLocaleString()}</div>
        
        {/* Proxy Bid Indicator */}
        {isWinning && maxBid && maxBid > bidAmount && (
            <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                <Zap size={11} className="fill-current" /> Max: ${maxBid.toLocaleString()}
            </div>
        )}

        {!isWon ? (
            <div className={cn(
                "text-[11px] font-bold uppercase tracking-wider px-3 py-0.5 rounded-full border mt-1",
                isWinning ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"
            )}>
                {isWinning ? "Leading" : "Outbid"}
            </div>
        ) : (
          saleId && (
            <div className="mt-2 flex gap-2">
              <Link 
                href={`/invoices/${saleId}`}
                className="flex items-center gap-1.5 bg-secondary text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-primary transition-all"
              >
                <FileText size={13} /> Invoice
              </Link>
              {isWon && status === 'paid' && (
                <Link 
                  href={`/gate-pass/${saleId}`}
                  target="_blank"
                  className="flex items-center gap-1.5 bg-emerald-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-emerald-700 transition-all"
                >
                  <Truck size={13} /> Gate Pass
                </Link>
              )}
            </div>
          )
        )}
      </div>

      <Link href={`/auctions/${auction.slug || auction.id}`} className="hidden md:flex rounded-xl border border-zinc-200/80 bg-zinc-50 p-3 text-zinc-400 transition-all hover:bg-primary hover:text-white hover:border-primary">
        <ArrowRight size={18} />
      </Link>
    </div>
  )
}

function EmptyState({ message, link, linkText }: { message: string, link: string, linkText: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-zinc-200/80 bg-white py-14 text-center px-6">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-100 bg-zinc-50 text-zinc-300">
        <Package size={30} strokeWidth={1.5} />
      </div>
      <h3 className="mb-4 text-xl font-bold text-secondary font-display">{message}</h3>
      <Link href={link} className="rounded-xl bg-secondary px-6 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition-all hover:bg-primary">
        {linkText}
      </Link>
    </div>
  )
}
