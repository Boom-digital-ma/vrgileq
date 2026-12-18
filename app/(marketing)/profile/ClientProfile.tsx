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

  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary italic">
      {/* Admin Mode Indicator */}
      {isAdminViewing && (
        <div className="bg-secondary text-white py-2.5 px-6 text-[10px] font-black uppercase tracking-[0.2em] flex flex-wrap items-center justify-between gap-3 border-b border-primary/30">
          <div className="flex items-center gap-2">
            <ShieldCheck size={14} className="text-primary" />
            <span>Client View (Admin Read-Only): {data.profile?.full_name || 'Customer'}</span>
          </div>
          <Link
            href={`/admin/users/${targetUserId}`}
            className="px-3 py-1 rounded-lg bg-white/10 hover:bg-primary text-white transition-colors"
          >
            ← Back to Admin Dossier
          </Link>
        </div>
      )}
      {/* SaaS Premium Header */}
      <div className="relative overflow-hidden border-b border-zinc-100 bg-white px-6 py-10 md:py-12">
        <div className="relative z-10 mx-auto flex max-w-7xl flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <div className="flex items-center gap-2 mb-4">
                <div className="h-1 w-8 bg-primary rounded-full" />
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Bidder Dashboard</span>
            </div>
            <h1 className="text-4xl font-bold leading-none tracking-tight text-secondary font-display uppercase">
              {data.profile?.full_name?.split(' ')[0] || user?.user_metadata?.full_name?.split(' ')[0] || 'My Account'}.
            </h1>
            <div className="flex items-center gap-3 mt-4">
                {data.profile?.is_verified && (
                    <div className="bg-emerald-50 text-emerald-600 px-3 py-1 rounded-full text-[9px] font-bold uppercase tracking-widest border border-emerald-100 flex items-center gap-1.5">
                        <ShieldCheck size={12} /> Verified Member
                    </div>
                )}
                <span className="text-zinc-300 text-[10px] font-bold uppercase tracking-widest">
                  {isAdminViewing ? (data.profile?.email || '') : user?.email}
                </span>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="min-w-[120px] rounded-2xl border border-zinc-100 bg-zinc-50 p-4 shadow-sm">
                <div className="text-[9px] font-bold uppercase text-zinc-400 tracking-widest mb-1">Active Bids</div>
                <div className="text-3xl font-bold text-secondary font-display tabular-nums leading-none">{loading ? '---' : data.bids.length}</div>
            </div>
            <div className="min-w-[120px] rounded-2xl bg-secondary p-4 text-white italic shadow-xl shadow-secondary/10">
                <div className="text-[9px] font-bold uppercase text-white/40 tracking-widest mb-1">Lots Won</div>
                <div className="text-3xl font-bold font-display tabular-nums leading-none">{loading ? '---' : data.wonLots.length}</div>
            </div>
          </div>
        </div>
        <div className="absolute top-0 right-0 w-1/3 h-full bg-gradient-to-l from-primary/5 to-transparent opacity-50" />
      </div>

      <div className="mx-auto max-w-7xl px-6 py-8 md:py-10">
        <div className="flex flex-col gap-7 lg:flex-row">
          {/* SaaS Sidebar Nav */}
          <aside className="lg:w-64 shrink-0">
            <nav className="flex flex-col gap-1.5 sticky top-32">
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
                    "flex items-center justify-between px-5 py-3 text-[11px] font-bold uppercase tracking-tight transition-all rounded-xl border",
                    activeTab === tab.id 
                    ? "bg-secondary text-white border-secondary shadow-lg shadow-secondary/10" 
                    : "bg-white text-zinc-500 border-zinc-100 hover:border-zinc-300 hover:text-secondary"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <tab.icon size={16} strokeWidth={activeTab === tab.id ? 2.5 : 2} />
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
                <div className="py-14 text-center">
                    <Loader2 size={32} className="mx-auto text-primary animate-spin mb-4" />
                    <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-300">Loading your account...</p>
                </div>
            ) : (
                <div className="space-y-5 animate-in fade-in duration-700">
                  
                  {activeTab === 'payment' && (
                    <div className="space-y-5">
                      <div className="flex items-end justify-between border-b border-zinc-100 pb-4">
                          <div>
                              <h2 className="text-2xl font-bold uppercase tracking-tight font-display text-secondary">Payment Methods</h2>
                              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mt-1">Manage your saved cards</p>
                          </div>
                          {!showAddCard && (
                              <button 
                                  onClick={() => setShowAddCard(true)}
                                  className="bg-primary text-white px-6 py-2.5 rounded-xl font-bold uppercase text-[10px] tracking-widest hover:bg-secondary transition-all shadow-lg shadow-primary/20 flex items-center gap-2"
                              >
                                  <Plus size={14} /> Register New Card
                              </button>
                          )}
                      </div>

                      {showAddCard ? (
                          <div className="max-w-2xl rounded-[32px] border border-zinc-100 bg-white p-6 shadow-sm animate-in slide-in-from-top-4 duration-500">
                              <div className="mb-6 flex items-center justify-between">
                                  <div className="flex items-center gap-2 text-primary">
                                    <Lock size={16} />
                                    <span className="text-[10px] font-bold uppercase tracking-widest">Encrypted Card Entry</span>
                                  </div>
                                  <button onClick={() => setShowAddCard(false)} className="text-[10px] font-bold uppercase text-zinc-300 hover:text-rose-500 transition-colors">Discard</button>
                              </div>
                              <Elements stripe={stripePromise} options={{ locale: 'en' }}>
                                  <CardValidation onOptionalSuccess={() => { fetchData(); setShowAddCard(false); }} />
                              </Elements>
                          </div>
                      ) : (
                          <div className="grid grid-cols-1 gap-4">
                              {data.cards.map((card) => (
                                <div key={card.id} className="bg-white border border-zinc-100 p-6 rounded-[32px] flex items-center justify-between group hover:border-primary/20 transition-all hover:shadow-xl hover:shadow-secondary/5">
                                    <div className="flex items-center gap-5">
                                        <div className="h-14 w-14 bg-zinc-50 rounded-[20px] flex items-center justify-center text-zinc-400 group-hover:text-primary transition-colors border border-zinc-50">
                                            <CreditCard size={24} strokeWidth={1.5} />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-3 mb-1">
                                                <p className="font-bold text-secondary uppercase text-sm tracking-tight">{card.brand} •••• {card.last4}</p>
                                                <span className="bg-emerald-50 text-emerald-600 text-[8px] font-bold uppercase px-2 py-0.5 rounded-full border border-emerald-100">Verified</span>
                                            </div>
                                            <p className="text-[10px] font-bold text-zinc-300 uppercase tracking-widest">Expires {card.exp_month}/{card.exp_year}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4 px-4">
                                        {card.id === data.profile?.default_payment_method_id ? (
                                            <div className="text-right">
                                                <span className="bg-secondary text-white text-[8px] font-bold uppercase px-3 py-1 rounded-lg shadow-sm">Primary Account</span>
                                            </div>
                                        ) : (
                                            <button onClick={() => handleSetDefault(card.id)} className="text-[10px] font-bold uppercase text-zinc-300 hover:text-primary transition-all">Set Primary</button>
                                        )}
                                        <button onClick={() => handleDeleteCard(card.id)} className="p-2.5 bg-rose-50 text-rose-400 hover:text-rose-600 hover:bg-rose-100 rounded-xl transition-all"><Trash2 size={16} /></button>
                                    </div>
                                </div>
                              ))}
                              {data.cards.length === 0 && (
                                  <div className="rounded-[32px] border border-dashed border-zinc-100 bg-white py-12 text-center shadow-sm">
                                      <ShieldAlert size={48} className="mx-auto text-zinc-100 mb-4" />
                                      <p className="text-[10px] font-bold text-zinc-300 uppercase tracking-widest">No payment methods registered</p>
                                  </div>
                              )}
                          </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'info' && (
                    <div className="space-y-5">
                      <div className="border-b border-zinc-100 pb-4">
                          <h2 className="text-2xl font-bold uppercase tracking-tight font-display text-secondary">Profile Information</h2>
                          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mt-1">Your contact details &amp; address</p>
                      </div>

                      <form onSubmit={handleProfileUpdate} className="space-y-5">
                          <div className="space-y-5 rounded-[32px] border border-zinc-100 bg-white p-6 shadow-sm">
                              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                                  <div className="space-y-2">
                                      <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 ml-4">Full Name</label>
                                      <input disabled={isAdminViewing} name="fullName" type="text" defaultValue={data.profile?.full_name} className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl py-4 px-6 text-sm font-bold text-secondary focus:outline-none focus:border-primary/20 focus:bg-white transition-all italic outline-none disabled:opacity-50" />
                                  </div>
                                  <div className="space-y-2">
                                      <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 ml-4">Phone Number</label>
                                      <input disabled={isAdminViewing} name="phone" type="tel" defaultValue={data.profile?.phone} className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl py-4 px-6 text-sm font-bold text-secondary focus:outline-none focus:border-primary/20 focus:bg-white transition-all italic outline-none disabled:opacity-50" />
                                  </div>
                              </div>
                              <div className="space-y-2">
                                  <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 ml-4">Street Address</label>
                                  <input disabled={isAdminViewing} name="address" type="text" defaultValue={data.profile?.address_line} className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl py-4 px-6 text-sm font-bold text-secondary focus:outline-none focus:border-primary/20 focus:bg-white transition-all italic outline-none disabled:opacity-50" />
                              </div>
                              <div className="grid grid-cols-2 gap-5 md:grid-cols-3">
                                  <div className="space-y-2">
                                      <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 ml-4">City</label>
                                      <input disabled={isAdminViewing} name="city" type="text" defaultValue={data.profile?.city} className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl py-4 px-6 text-sm font-bold text-secondary focus:outline-none focus:border-primary/20 focus:bg-white transition-all italic outline-none disabled:opacity-50" />
                                  </div>
                                  <div className="space-y-2">
                                      <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 ml-4">State</label>
                                      <input disabled={isAdminViewing} name="state" type="text" defaultValue={data.profile?.state} className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl py-4 px-6 text-sm font-bold text-secondary focus:outline-none focus:border-primary/20 focus:bg-white transition-all italic outline-none disabled:opacity-50" />
                                  </div>
                                  <div className="space-y-2">
                                      <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 ml-4">ZIP</label>
                                      <input disabled={isAdminViewing} name="zip" type="text" defaultValue={data.profile?.zip_code} className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl py-4 px-6 text-sm font-bold text-secondary focus:outline-none focus:border-primary/20 focus:bg-white transition-all italic outline-none disabled:opacity-50" />
                                  </div>
                              </div>
                          </div>
                          {!isAdminViewing && (
                            <button disabled={profileLoading} className="flex w-full items-center justify-center gap-3 rounded-2xl bg-secondary py-4 text-sm font-bold uppercase tracking-widest text-white italic shadow-2xl shadow-secondary/10 transition-all hover:bg-primary active:scale-[0.98] disabled:opacity-50">
                                {profileLoading ? <Loader2 size={18} className="animate-spin" /> : <Settings size={18} />} Save Changes
                            </button>
                          )}
                      </form>
                    </div>
                  )}

                  {activeTab === 'bids' && (
                    <div className="space-y-4">
                      <div className="mb-5 flex items-center gap-3 border-b border-zinc-100 pb-4">
                        <Gavel size={20} className="text-primary" />
                        <h2 className="text-2xl font-bold uppercase font-display text-secondary italic">My Live Bids</h2>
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
                      <div className="mb-5 flex items-center gap-3 border-b border-zinc-100 pb-4">
                        <Trophy size={20} className="text-primary" />
                        <h2 className="text-2xl font-bold uppercase font-display text-secondary italic">Won Lots</h2>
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
                      <div className="mb-5 flex items-center gap-3 border-b border-zinc-100 pb-4">
                        <FileText size={20} className="text-primary" />
                        <h2 className="text-2xl font-bold uppercase font-display text-secondary italic">Billing</h2>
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
                    <div className="space-y-5">
                      <div className="mb-5 flex items-center gap-3 border-b border-zinc-100 pb-4">
                        <Star size={20} className="text-primary" />
                        <h2 className="text-2xl font-bold uppercase font-display text-secondary italic">Saved for Review</h2>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {data.watchlist.length === 0 ? (
                          <div className="col-span-full"><EmptyState message="Your watchlist is empty" link="/" linkText="Browse Auctions" /></div>
                        ) : (
                          data.watchlist.map((auction) => (
                            <div key={auction.id} className="bg-white border border-zinc-100 p-5 rounded-[32px] group hover:border-primary/20 transition-all hover:shadow-xl hover:shadow-secondary/5 italic">
                                <div className="relative aspect-video mb-6 overflow-hidden rounded-2xl border border-zinc-50">
                                    <Image src={getOptimizedImageUrl(auction.image_url || auction.auction_images?.[0]?.url || "/images/placeholder.jpg", { width: 400 })} alt={auction.title} fill className="object-cover group-hover:scale-110 transition-transform duration-700" sizes="400px" />
                                </div>
                                <Link href={`/auctions/${auction.slug || auction.id}`}>
                                    <h3 className="font-bold uppercase text-sm mb-4 line-clamp-1 text-secondary group-hover:text-primary transition-colors">{auction.title}</h3>
                                </Link>
                                <div className="flex justify-between items-center pt-4 border-t border-zinc-50">
                                    <span className="text-xl font-bold text-secondary font-display">${auction.current_price?.toLocaleString()}</span>
                                    <Link href={`/auctions/${auction.slug || auction.id}`} className="bg-zinc-50 text-zinc-400 p-3 rounded-xl hover:bg-primary hover:text-white transition-all border border-zinc-100">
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
                      <div className="border-b border-zinc-100 pb-4">
                          <h2 className="text-2xl font-bold uppercase tracking-tight font-display text-secondary">Account Security</h2>
                          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mt-1">Manage your email, password, and account</p>
                      </div>
                      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
                          <div className="rounded-[32px] border border-zinc-100 bg-white p-6 shadow-sm">
                              <h3 className="mb-5 border-b border-zinc-50 pb-3 text-sm font-bold uppercase tracking-widest text-secondary">Change Email</h3>
                              <form onSubmit={handleEmailChange} className="space-y-4">
                                  <div className="space-y-2">
                                      <label className="text-[9px] font-bold uppercase tracking-widest text-zinc-300 ml-4">Current Email Address</label>
                                      <input disabled defaultValue={user?.email} className="w-full bg-zinc-50/50 border-2 border-zinc-100 rounded-2xl py-4 px-6 text-sm font-bold text-zinc-300 italic cursor-not-allowed" />
                                  </div>
                                  <div className="space-y-2">
                                      <label className="text-[9px] font-bold uppercase tracking-widest text-zinc-400 ml-4">New Email Address</label>
                                      <input name="email" type="email" required placeholder="you@example.com" className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl py-4 px-6 text-sm font-bold text-secondary focus:outline-none focus:border-primary/20 focus:bg-white transition-all italic outline-none" />
                                  </div>
                                  <button disabled={emailLoading} className="w-full bg-secondary text-white py-5 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-primary transition-all active:scale-[0.98] shadow-lg shadow-secondary/10">
                                      {emailLoading ? <Loader2 size={16} className="animate-spin mx-auto" /> : "Change Email"}
                                  </button>
                              </form>
                          </div>
                          <div className="space-y-5">
                              <div className="relative overflow-hidden rounded-[32px] bg-secondary p-6 text-white shadow-2xl shadow-secondary/20">
                                  <h3 className="text-sm font-bold uppercase tracking-widest mb-4">Change Password</h3>
                                  <p className="text-xs text-white/40 leading-relaxed uppercase mb-8">Reset your password securely using your email address.</p>
                                  <Link href="/auth/forgot-password" className="inline-flex items-center gap-3 bg-white/10 backdrop-blur-md text-white px-6 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-white/20 transition-all border border-white/10">
                                      Reset Password <ArrowRight size={14} />
                                  </Link>
                                  <div className="absolute -bottom-8 -right-8 h-32 w-32 bg-primary/10 blur-2xl rounded-full" />
                              </div>
                              <div className="rounded-[32px] border border-rose-100 bg-rose-50 p-6">
                                  <h3 className="text-sm font-bold uppercase tracking-widest text-rose-600 mb-4">Delete Account</h3>
                                  <p className="text-xs text-rose-400 leading-relaxed uppercase mb-8">Permanently delete your account and account data. This cannot be undone.</p>
                                  <button onClick={handleDeleteAccount} className="text-[10px] font-bold uppercase tracking-widest text-rose-600 border-b-2 border-rose-200 hover:border-rose-600 transition-all pb-1">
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
      "group flex flex-col items-center gap-5 rounded-[28px] border border-zinc-100 bg-white p-5 italic transition-all hover:border-primary/20 hover:shadow-xl hover:shadow-secondary/5 md:flex-row",
      isVoid && "opacity-75"
    )}>
      <div className="relative h-24 w-full md:w-40 shrink-0 overflow-hidden rounded-2xl border border-zinc-50 bg-zinc-50 flex items-center justify-center">
        {lotCount > 0 ? (
            <>
                <Image src={getOptimizedImageUrl(imgUrl, { width: 200 })} alt="Invoice lot" fill className="object-cover group-hover:scale-110 transition-transform duration-700" sizes="200px" />
                <div className="absolute inset-0 bg-zinc-900/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="text-white text-[10px] font-black uppercase tracking-widest">{lotCount} Items</span>
                </div>
            </>
        ) : (
            <Package size={32} className="text-zinc-200" />
        )}
      </div>
      
      <div className="flex-1 min-w-0 text-center md:text-left">
        <div className="flex items-center justify-center md:justify-start gap-2 mb-1">
          <span className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest">Invoice #{sale.invoice_number}</span>
          <span className={cn(
              "text-[8px] font-black uppercase px-2 py-0.5 rounded border",
              sale.status === 'paid'
                ? "bg-emerald-50 text-emerald-600 border-emerald-100"
                : sale.status === 'refunded'
                  ? "bg-rose-50 text-rose-600 border-rose-100"
                  : sale.status === 'cancelled'
                    ? "bg-zinc-100 text-zinc-500 border-zinc-200"
                    : "bg-amber-50 text-amber-600 border-amber-100"
          )}>{sale.status}</span>
        </div>
        <h3 className="text-xl font-bold text-secondary uppercase truncate group-hover:text-primary transition-colors font-display leading-tight">
            {(sale.event as any)?.title || 'Auction Event'}
        </h3>
        <div className="mt-2 flex flex-wrap justify-center gap-4 md:justify-start">
            <div className="flex items-center gap-2 text-[9px] font-bold uppercase text-zinc-400">
                <Package size={12} className="text-primary" /> {lotCount} Lots Included
            </div>
            <div className="flex items-center gap-2 text-[9px] font-bold uppercase text-zinc-400">
                <Calendar size={12} className="text-primary" /> Issued {formatEventDate(sale.created_at)}
            </div>
        </div>
      </div>

      <div className="flex flex-col items-center md:items-end gap-2 shrink-0">
        <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest">
          {isVoid ? (sale.status === 'refunded' ? 'Refunded' : 'Cancelled') : refundedAmount > 0 ? 'Net Paid' : 'Invoice Total'}
        </p>
        <div className="flex items-baseline gap-2">
          {isVoid && totalAmount > 0 && (
            <span className="text-sm font-bold text-zinc-300 line-through tabular-nums">
              ${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          )}
          <div className={cn(
            "text-2xl font-bold font-display tabular-nums italic leading-none",
            isVoid ? "text-zinc-400" : "text-secondary"
          )}>
            ${netAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
        {!isVoid && refundedAmount > 0 && (
          <span className="text-[9px] font-bold text-rose-500 uppercase tracking-wider">
            -${refundedAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} refunded
          </span>
        )}
        
        <div className="mt-2 flex gap-2">
            <Link 
            href={`/invoices/${sale.id}`}
            className="flex items-center gap-2 bg-zinc-900 text-white px-4 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-widest hover:bg-primary transition-all shadow-md"
            >
            <FileText size={12} /> Details
            </Link>
            {canShowPass && (
            <Link 
                href={`/gate-pass/${sale.id}`}
                target="_blank"
                className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-md"
            >
                <Truck size={12} /> Pass
            </Link>
            )}
        </div>
      </div>

      <Link href={`/invoices/${sale.id}`} className="rounded-[20px] border border-zinc-100 bg-zinc-50 p-4 text-zinc-400 transition-all hover:bg-primary hover:text-white group-hover:border-primary">
        <ArrowRight size={24} />
      </Link>
    </div>
  )
}

function AuctionRow({ auction, bidAmount, maxBid, status, isWon, saleId, currentUserId }: { auction: any, bidAmount: number, maxBid?: number, status?: string, isWon?: boolean, saleId?: string, currentUserId?: string }) {
  const isWinning = currentUserId ? (auction.winner_id === currentUserId) : (status === 'active');
  const imgUrl = auction.image_url || auction.auction_images?.[0]?.url || "/images/placeholder.jpg";

  return (
    <div className="group flex flex-col items-center gap-5 rounded-[28px] border border-zinc-100 bg-white p-5 italic transition-all hover:border-primary/20 hover:shadow-xl hover:shadow-secondary/5 md:flex-row">
      <div className="relative h-24 w-full md:w-40 shrink-0 overflow-hidden rounded-2xl border border-zinc-50">
        <Image src={getOptimizedImageUrl(imgUrl, { width: 200 })} alt={auction.title} fill className="object-cover group-hover:scale-110 transition-transform duration-700" sizes="200px" />
      </div>
      
      <div className="flex-1 min-w-0 text-center md:text-left">
        <div className="flex items-center justify-center md:justify-start gap-2 mb-1">
          <span className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest">Lot #{auction.lot_number ?? auction.id.slice(0,8)}</span>
          {auction.auction_events?.title && (
            <>
              <span className="h-1 w-1 rounded-full bg-zinc-200" />
              <span className="text-[9px] font-bold text-primary uppercase tracking-widest">{auction.auction_events.title}</span>
            </>
          )}
        </div>
        <h3 className="text-xl font-bold text-secondary uppercase truncate group-hover:text-primary transition-colors font-display leading-tight">{auction.title}</h3>
        <div className="mt-2 flex flex-wrap justify-center gap-4 md:justify-start">
            <div className="flex items-center gap-2 text-[9px] font-bold uppercase text-zinc-400">
                <Clock size={12} className="text-primary" /> Ends {formatEventDate(auction.ends_at)}
            </div>
            {isWon && (
                <div className="flex items-center gap-2 text-[9px] font-bold uppercase text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
                    <Package size={12} /> Ready for Pickup
                </div>
            )}
        </div>
      </div>

      <div className="flex flex-col items-center md:items-end gap-2 shrink-0">
        <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest">{isWon ? 'Winning Bid' : 'Current Bid'}</p>
        <div className="text-2xl font-bold text-secondary font-display tabular-nums italic leading-none">${bidAmount?.toLocaleString()}</div>
        
        {/* Proxy Bid Indicator */}
        {isWinning && maxBid && maxBid > bidAmount && (
            <div className="flex items-center gap-1.5 text-[9px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 uppercase tracking-widest">
                <Zap size={10} className="fill-current" /> Max: ${maxBid.toLocaleString()}
            </div>
        )}

        {!isWon ? (
            <div className={cn(
                "text-[9px] font-bold uppercase tracking-widest px-3 py-1 rounded-full border mt-2",
                isWinning ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-rose-50 text-rose-600 border-rose-100 animate-pulse"
            )}>
                {isWinning ? "Leading" : "Outbid"}
            </div>
        ) : (
          saleId && (
            <div className="mt-2 flex gap-2">
              <Link 
                href={`/invoices/${saleId}`}
                className="flex items-center gap-2 bg-zinc-900 text-white px-4 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-widest hover:bg-primary transition-all shadow-md"
              >
                <FileText size={12} /> Invoice
              </Link>
              {isWon && status === 'paid' && (
                <Link 
                  href={`/gate-pass/${saleId}`}
                  target="_blank"
                  className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-md"
                >
                  <Truck size={12} /> Gate Pass
                </Link>
              )}
            </div>
          )
        )}
      </div>

      <Link href={`/auctions/${auction.slug || auction.id}`} className="rounded-[20px] border border-zinc-100 bg-zinc-50 p-4 text-zinc-400 transition-all hover:bg-primary hover:text-white group-hover:border-primary">
        <ArrowRight size={24} />
      </Link>
    </div>
  )
}

function EmptyState({ message, link, linkText }: { message: string, link: string, linkText: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[32px] border border-zinc-100 bg-white py-14 text-center italic shadow-sm">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-[24px] border border-zinc-50 bg-zinc-50 text-zinc-100">
        <Package size={40} strokeWidth={1} />
      </div>
      <h3 className="mb-5 text-2xl font-bold tracking-tighter text-zinc-200 font-display uppercase">{message}</h3>
      <Link href={link} className="rounded-2xl bg-secondary px-8 py-3 text-[10px] font-bold uppercase tracking-widest text-white shadow-xl shadow-secondary/10 transition-all hover:bg-primary">
        {linkText}
      </Link>
    </div>
  )
}
