'use client'

import { useState, useEffect } from 'react'
import { registerForEvent, checkRegistration } from '@/app/actions/registrations'
import { getPaymentMethods } from '@/app/actions/payment'
import { updateProfile } from '@/app/actions/users'
import { Loader2, ShieldCheck, AlertCircle, CreditCard, Plus, ChevronRight, Lock, MapPin, Phone, User } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { loadStripe } from '@stripe/stripe-js'
import { Elements } from '@stripe/react-stripe-js'
import CardValidation from '@/components/auth/CardValidation'
import { Modal } from '@/components/admin/Modal'
import { cn } from '@/lib/utils'

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!)

type RegistrationStep = 'idle' | 'profile' | 'payment_selector' | 'payment_add'

export default function RegistrationButton({ 
    eventId, 
    depositAmount,
    isUpcoming = false
}: { 
    eventId: string, 
    depositAmount: number,
    isUpcoming?: boolean 
}) {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [registering, setRegistering] = useState(false)
  const [status, setStatus] = useState<{ registered: boolean, status?: string }>({ registered: false })
  const [cards, setCards] = useState<any[]>([])
  const [profile, setProfile] = useState<any>(null)
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  
  const [currentStep, setCurrentStep] = useState<RegistrationStep>('idle')
  const [error, setError] = useState<string | null>(null)
  const [user, setUser] = useState<any>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  
  // Profile Form State
  const [profileData, setProfileData] = useState({
    fullName: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    zip: '',
    country: 'USA'
  })

  const supabase = createClient()
  const router = useRouter()

  const isProfileComplete = (p: any) => {
    return p?.phone && p?.address_line && p?.city && p?.zip_code && p?.full_name;
  }

  useEffect(() => {
    setMounted(true)
    let isMounted = true;
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!isMounted) return;
      setUser(user)
      if (user) {
        try {
            const [regRes, cardsRes, profileRes] = await Promise.all([
                checkRegistration(eventId),
                getPaymentMethods(),
                supabase.from('profiles').select('*').eq('id', user.id).single()
            ])
            if (isMounted) {
                setStatus(regRes)
                setCards(cardsRes)
                setProfile(profileRes.data)
                setIsAdmin(profileRes.data?.role === 'admin')
                
                if (profileRes.data) {
                    setProfileData({
                        fullName: profileRes.data.full_name || '',
                        phone: profileRes.data.phone || '',
                        address: profileRes.data.address_line || '',
                        city: profileRes.data.city || '',
                        state: profileRes.data.state || '',
                        zip: profileRes.data.zip_code || '',
                        country: profileRes.data.country || 'USA'
                    })
                }

                if (profileRes.data?.default_payment_method_id) {
                    setSelectedCardId(profileRes.data.default_payment_method_id)
                } else if (cardsRes.length > 0) {
                    setSelectedCardId(cardsRes[0].id)
                }
            }
        } catch (err) {
            console.error("Init aborted", err);
        }
      }
      if (isMounted) setLoading(false)
    }
    init()
    return () => { isMounted = false };
  }, [eventId, supabase])

  const handleInitialClick = () => {
    if (!user) {
        router.push('/auth/signin')
        return
    }

    if (!isProfileComplete(profile)) {
        setCurrentStep('profile')
    } else if (cards.length === 0) {
        setCurrentStep('payment_add')
    } else if (cards.length === 1) {
        handleRegister(cards[0].id)
    } else {
        setCurrentStep('payment_selector')
    }
  }

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setRegistering(true)
    setError(null)

    const formData = new FormData()
    Object.entries(profileData).forEach(([key, value]) => formData.append(key, value))

    const res = await updateProfile(formData)
    if (res.success) {
        // Refresh profile locally
        const { data: updatedProfile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
        setProfile(updatedProfile)
        
        // Move to next step
        if (cards.length === 0) {
            setCurrentStep('payment_add')
        } else if (cards.length === 1) {
            handleRegister(cards[0].id)
        } else {
            setCurrentStep('payment_selector')
        }
    } else {
        setError(res.error || 'Failed to update profile')
    }
    setRegistering(false)
  }

  const handleRegister = async (pmId: string) => {
    setRegistering(true)
    setError(null)

    const res = await registerForEvent(eventId, pmId)

    if (res.success) {
      setStatus({ registered: true, status: 'authorized' })
      setCurrentStep('idle')
    } else if (res.error) {
      setError(res.error)
    }
    setRegistering(false)
  }

  // Prevent Hydration Mismatch
  if (!mounted) return null

  if (loading) return (
    <button disabled className="w-full bg-white/10 border border-white/15 py-3.5 px-4 rounded-xl text-zinc-400 font-semibold text-xs flex items-center justify-center gap-2.5 animate-pulse">
      <Loader2 className="h-4 w-4 animate-spin" /> Checking status...
    </button>
  )

  if (status.registered) {
    return (
      <div className="bg-emerald-50 border border-emerald-200 px-4 py-3 rounded-xl flex items-center gap-3 text-emerald-700 shadow-xs">
        <div className="bg-white p-1.5 rounded-full shadow-xs shrink-0">
            <ShieldCheck size={18} />
        </div>
        <div>
            <p className="font-bold text-xs leading-tight">Authorized to Bid</p>
            <p className="text-[11px] font-medium text-emerald-600 mt-0.5">Ready for this event</p>
        </div>
      </div>
    )
  }

  if (isAdmin) {
    return (
      <div className="bg-zinc-900 border border-white/10 px-4 py-3 rounded-xl flex items-center gap-3 text-white shadow-sm">
        <div className="bg-white/10 p-1.5 rounded-full shrink-0">
            <User size={18} className="text-primary" />
        </div>
        <div>
            <p className="font-bold text-xs leading-tight">Admin Preview</p>
            <p className="text-[11px] font-medium text-white/60 mt-0.5">Buyer registration required</p>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="space-y-3">
        {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium flex items-center gap-2.5">
                <AlertCircle size={15} className="shrink-0" /> {error}
            </div>
        )}
        
        <button 
          onClick={handleInitialClick}
          disabled={registering || isUpcoming}
          className={cn(
            "w-full py-3.5 px-5 rounded-xl font-bold uppercase text-xs tracking-wider transition-all active:scale-[0.99] flex items-center justify-center gap-2.5",
            isUpcoming 
                ? "bg-zinc-200 text-zinc-500 cursor-not-allowed border border-zinc-300" 
                : "bg-primary text-white hover:bg-white hover:text-secondary shadow-lg shadow-primary/20"
          )}
        >
          {registering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock size={14} />}
          {isUpcoming ? "Registration Pending" : "Authorize Bidding"}
        </button>
      </div>

      <Modal 
        isOpen={currentStep !== 'idle'} 
        onClose={() => setCurrentStep('idle')} 
        title={
            currentStep === 'profile' ? "Complete Your Profile" :
            currentStep === 'payment_add' ? "Add Payment Method" : "Confirm Bidding Hold"
        } 
        maxWidth="max-w-md"
      >
        <div className="p-6 sm:p-7 space-y-5 font-sans text-secondary">
            {/* STEP: PROFILE */}
            {currentStep === 'profile' && (
                <form onSubmit={handleProfileSubmit} className="space-y-5">
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-primary">
                            <User size={15} />
                            <span className="text-[11px] font-bold uppercase tracking-wider">Profile Verification</span>
                        </div>
                        <p className="text-xs text-zinc-500 leading-relaxed">
                            Please complete your contact and address details before authorizing your bidding access.
                        </p>
                    </div>

                    <div className="space-y-3.5">
                        <div className="grid grid-cols-1 gap-3.5">
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1">Full Name</label>
                                <input 
                                    required
                                    value={profileData.fullName}
                                    onChange={e => setProfileData({...profileData, fullName: e.target.value})}
                                    className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-secondary placeholder:text-zinc-400 focus:bg-white focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                                    placeholder="Enter your full name"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1">Mobile Phone</label>
                                <div className="relative">
                                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
                                    <input 
                                        required
                                        type="tel"
                                        pattern="[+]?[0-9\s\-()]{10,20}"
                                        value={profileData.phone}
                                        onChange={e => setProfileData({...profileData, phone: e.target.value})}
                                        className="w-full bg-zinc-50 border border-zinc-200 rounded-xl py-2.5 pr-3.5 pl-10 text-sm font-medium text-secondary placeholder:text-zinc-400 focus:bg-white focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                                        placeholder="+1 (555) 000-0000"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1">Street Address</label>
                            <div className="relative">
                                <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
                                <input 
                                    required
                                    value={profileData.address}
                                    onChange={e => setProfileData({...profileData, address: e.target.value})}
                                    className="w-full bg-zinc-50 border border-zinc-200 rounded-xl py-2.5 pr-3.5 pl-10 text-sm font-medium text-secondary placeholder:text-zinc-400 focus:bg-white focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                                    placeholder="123 Main St"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3.5">
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1">City</label>
                                <input 
                                    required
                                    value={profileData.city}
                                    onChange={e => setProfileData({...profileData, city: e.target.value})}
                                    className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-secondary placeholder:text-zinc-400 focus:bg-white focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                                    placeholder="Beltsville"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1">Zip Code</label>
                                <input 
                                    required
                                    value={profileData.zip}
                                    onChange={e => setProfileData({...profileData, zip: e.target.value})}
                                    className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-secondary placeholder:text-zinc-400 focus:bg-white focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                                    placeholder="20705"
                                />
                            </div>
                        </div>
                    </div>

                    <button 
                        type="submit"
                        disabled={registering}
                        className="w-full bg-secondary text-white py-3.5 rounded-xl font-bold uppercase text-xs tracking-wider flex items-center justify-center gap-2 hover:bg-primary transition-all active:scale-[0.99] shadow-lg shadow-secondary/10"
                    >
                        {registering ? <Loader2 size={16} className="animate-spin" /> : <>Continue to Payment <ChevronRight size={15} /></>}
                    </button>
                </form>
            )}

            {/* STEP: PAYMENT ADD */}
            {currentStep === 'payment_add' && (
                <div className="space-y-5">
                    <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2 text-primary">
                            <CreditCard size={16} />
                            <span className="text-[11px] font-bold uppercase tracking-wider">Payment Setup</span>
                        </div>
                        <div className="flex items-center gap-3">
                            {!isProfileComplete(profile) && (
                                <button 
                                    onClick={() => setCurrentStep('profile')}
                                    className="text-xs font-semibold text-zinc-500 hover:text-primary transition-colors"
                                >
                                    Back
                                </button>
                            )}
                            {cards.length > 0 && (
                                <button 
                                    onClick={() => setCurrentStep('payment_selector')}
                                    className="text-xs font-semibold text-secondary hover:text-primary transition-colors underline underline-offset-4 decoration-secondary/25"
                                >
                                    Switch Card
                                </button>
                            )}
                        </div>
                    </div>

                    <p className="text-xs text-zinc-500 leading-relaxed">
                        A valid credit or debit card is required to authorize your refundable bidding hold.
                    </p>

                    <Elements stripe={stripePromise} options={{ locale: 'en' }}>
                        <CardValidation hideHeader onOptionalSuccess={async () => {
                            const newCards = await getPaymentMethods()
                            setCards(newCards)
                            if (newCards.length > 0) handleRegister(newCards[0].id)
                        }} />
                    </Elements>
                </div>
            )}

            {/* STEP: PAYMENT SELECTOR */}
            {currentStep === 'payment_selector' && (
                <div className="space-y-6">
                    <div className="space-y-1">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">Select Payment Card</h4>
                        <p className="text-xs text-zinc-500 leading-relaxed">Choose a card for the ${depositAmount.toLocaleString()} refundable authorization hold.</p>
                    </div>
                    
                    <div className="space-y-2.5">
                        {cards.map((card) => {
                            const isDefault = card.id === profile?.default_payment_method_id;
                            const isSelected = selectedCardId === card.id;
                            
                            return (
                                <button 
                                    key={card.id}
                                    onClick={() => setSelectedCardId(card.id)}
                                    className={cn(
                                        "w-full p-4 rounded-xl border transition-all flex items-center justify-between group",
                                        isSelected 
                                            ? "bg-secondary border-secondary shadow-md text-white" 
                                            : "bg-zinc-50 border-zinc-200 text-zinc-600 hover:border-zinc-300"
                                    )}
                                >
                                    <div className="flex items-center gap-3 text-left">
                                        <div className={cn(
                                            "p-2 rounded-lg transition-colors",
                                            isSelected ? "bg-white/10 text-white" : "bg-white border border-zinc-200 text-zinc-500"
                                        )}>
                                            <CreditCard size={16} />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <p className="text-sm font-bold capitalize">{card.brand} •••• {card.last4}</p>
                                                {isDefault && (
                                                    <span className={cn(
                                                        "text-[10px] font-bold uppercase px-1.5 py-0.5 rounded",
                                                        isSelected ? "bg-primary text-white" : "bg-secondary text-white"
                                                    )}>Primary</span>
                                                )}
                                            </div>
                                            <p className={cn("text-xs mt-0.5", isSelected ? "text-white/70" : "text-zinc-400")}>Expires {card.exp_month}/{card.exp_year}</p>
                                        </div>
                                    </div>
                                    {isSelected && <ShieldCheck size={18} className="text-primary" />}
                                </button>
                            );
                        })}
                    </div>

                    <div className="space-y-3">
                        <button 
                            onClick={() => setCurrentStep('payment_add')}
                            className="w-full py-2 text-xs font-semibold text-zinc-500 hover:text-primary transition-all flex items-center justify-center gap-1.5"
                        >
                            <Plus size={14} /> Add Another Card
                        </button>

                        <button 
                            onClick={() => handleRegister(selectedCardId!)}
                            disabled={registering || !selectedCardId}
                            className="w-full bg-primary text-white py-3.5 rounded-xl font-bold uppercase text-xs tracking-wider flex items-center justify-center gap-2 hover:bg-secondary transition-all active:scale-[0.99] shadow-lg shadow-primary/20 disabled:opacity-50"
                        >
                            {registering ? <Loader2 size={16} className="animate-spin" /> : <>Confirm Authorization <ChevronRight size={15} /></>}
                        </button>
                    </div>
                </div>
            )}
        </div>
      </Modal>
    </>
  )
}

