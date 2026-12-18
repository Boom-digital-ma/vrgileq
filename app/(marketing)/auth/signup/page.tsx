'use client'

import { useState } from 'react'
import { checkSignupEmail, signup } from '@/app/actions/auth'
import Link from 'next/link'
import { Loader2, CreditCard, ArrowRight, ArrowLeft, MapPin, User, FileText, CheckCircle2 } from 'lucide-react'
import { Elements } from '@stripe/react-stripe-js'
import { loadStripe } from '@stripe/stripe-js'
import CardValidation from '@/components/auth/CardValidation'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'

const stripeKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || ''
const stripePromise = stripeKey ? loadStripe(stripeKey) : null

const US_STATES = [
    "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Florida", "Georgia",
    "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland",
    "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey",
    "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina",
    "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming"
]

export default function SignUpPage() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [loading, setLoading] = useState(false)
  const [checkingEmail, setCheckingEmail] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [emailError, setEmailError] = useState<string | null>(null)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const router = useRouter()

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    address: '',
    country: 'USA',
    state: 'Maryland',
    city: '',
    zip: '',
    paymentMethodId: ''
  })

  const updateForm = (fields: Partial<typeof formData>) => {
    setFormData(prev => ({ ...prev, ...fields }))
  }

  const clearFieldError = (field: string) => {
    setFieldErrors(prev => {
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  const validateSignupEmail = async () => {
    if (!formData.email) {
      return false
    }

    setCheckingEmail(true)
    setEmailError(null)

    const result = await checkSignupEmail(formData.email)
    setCheckingEmail(false)

    if (!result.available) {
      setEmailError(result.error || "This email is unavailable.")
      return false
    }

    return true
  }

  const nextStep = async () => {
    if (step === 1) {
        const errors: Record<string, string> = {}
        if (!formData.firstName) errors.firstName = "Required"
        if (!formData.lastName) errors.lastName = "Required"
        if (!formData.email) errors.email = "Required"
        if (!formData.phone) errors.phone = "Required"
        if (!formData.password) errors.password = "Required"
        if (!formData.confirmPassword) errors.confirmPassword = "Required"
        if (formData.password && formData.confirmPassword && formData.password !== formData.confirmPassword) {
            errors.confirmPassword = "Passwords do not match"
        }
        const phoneRegex = /[+]?[0-9\s\-()]{10,20}/
        if (formData.phone && !phoneRegex.test(formData.phone)) {
            errors.phone = "Invalid phone number"
        }
        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors)
            return
        }
        if (!await validateSignupEmail()) {
            return
        }
    }
    if (step === 2) {
        const errors: Record<string, string> = {}
        if (!formData.address) errors.address = "Required"
        if (!formData.city) errors.city = "Required"
        if (!formData.zip) errors.zip = "Required"
        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors)
            return
        }
    }
    setFieldErrors({})
    setStep((currentStep) => Math.min(currentStep + 1, 4) as 1 | 2 | 3 | 4)
  }
  const prevStep = () => {
    setFieldErrors({})
    setStep((currentStep) => Math.max(currentStep - 1, 1) as 1 | 2 | 3 | 4)
  }

  const skipPayment = () => {
    updateForm({ paymentMethodId: '' })
    nextStep()
  }

  const handleFinalSignup = async () => {
    setLoading(true)
    setSubmitError(null)

    const fd = new FormData()
    fd.append('email', formData.email)
    fd.append('password', formData.password)
    fd.append('fullName', `${formData.firstName} ${formData.lastName}`)
    fd.append('phone', formData.phone)
    fd.append('address', formData.address)
    fd.append('city', formData.city)
    fd.append('state', formData.state)
    fd.append('zip', formData.zip)
    fd.append('country', formData.country)

    try {
      const res = await signup(fd, formData.paymentMethodId)
      if (res.error) {
        setSubmitError(res.error)
      } else {
        router.push(`/auth/verify?email=${encodeURIComponent(formData.email)}&type=signup`)
      }
    } catch {
      setSubmitError("Network or system error. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  const labelClasses = "block text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1 mb-1.5"
  const inputClasses =
    "w-full bg-zinc-50 border border-zinc-200 rounded-xl py-3 px-4 text-sm font-medium text-secondary placeholder:text-zinc-400 focus:outline-none focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10 transition-all [&:-webkit-autofill]:[-webkit-text-fill-color:#0B2B53] [&:-webkit-autofill]:[box-shadow:0_0_0_1000px_#fafafa_inset]"
  const errorInputClasses = "border-rose-400"
  const errorTextClasses = "ml-1 mt-1 text-xs font-medium text-rose-600"

  return (
    <div className="flex w-full items-center justify-center bg-zinc-50 px-4 py-8 font-sans text-secondary sm:py-10">
      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xl shadow-secondary/5 sm:p-8">

        {/* Step Indicator */}
        <div className="relative z-10 mb-6 flex justify-center">
            <div className="flex items-center gap-2 sm:gap-3">
                {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="flex items-center gap-2 sm:gap-3">
                        <div className={cn(
                            "h-2.5 w-2.5 rounded-full transition-all duration-300",
                            step === i ? "bg-primary scale-125 shadow-[0_0_10px_rgba(4,154,158,0.45)]" : (step > i ? "bg-secondary" : "bg-zinc-200")
                        )} />
                        {i < 4 && <div className={cn("h-[2px] w-6 sm:w-10 rounded-full bg-zinc-100", step > i && "bg-secondary/30")} />}
                    </div>
                ))}
            </div>
        </div>

        {/* STEP 1: ACCOUNT */}
        {step === 1 && (
          <div className="relative z-10">
            <div className="mb-6 flex flex-col items-center gap-3 text-center">
                <div className="h-12 w-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary shrink-0">
                    <User size={22} />
                </div>
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-secondary font-display leading-tight">
                        Create <span className="text-primary">Account.</span>
                    </h1>
                    <p className="text-xs font-medium text-zinc-500 mt-1">
                        Step 1 of 4 — Enter your personal details
                    </p>
                    <Link href="/auth/signin" className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-primary">
                        <span>Already have an account?</span>
                        <span className="font-bold text-primary">Sign In</span>
                        <ArrowRight size={13} />
                    </Link>
                </div>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                    <label className={labelClasses}>First Name</label>
                    <input type="text" value={formData.firstName} onChange={e => { updateForm({ firstName: e.target.value }); clearFieldError('firstName') }} className={cn(inputClasses, fieldErrors.firstName && errorInputClasses)} placeholder="John" />
                    {fieldErrors.firstName && <p className={errorTextClasses}>{fieldErrors.firstName}</p>}
                </div>
                <div>
                    <label className={labelClasses}>Last Name</label>
                    <input type="text" value={formData.lastName} onChange={e => { updateForm({ lastName: e.target.value }); clearFieldError('lastName') }} className={cn(inputClasses, fieldErrors.lastName && errorInputClasses)} placeholder="Doe" />
                    {fieldErrors.lastName && <p className={errorTextClasses}>{fieldErrors.lastName}</p>}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className={labelClasses}>Email Address</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={e => {
                      updateForm({ email: e.target.value })
                      setEmailError(null)
                      clearFieldError('email')
                    }}
                    onBlur={() => { void validateSignupEmail() }}
                    className={cn(inputClasses, (fieldErrors.email || emailError) && errorInputClasses)}
                    placeholder="you@example.com"
                  />
                  {checkingEmail && <p className="ml-1 mt-1 text-xs font-medium text-zinc-400">Checking email...</p>}
                  {emailError && <p className={errorTextClasses}>{emailError}</p>}
                  {fieldErrors.email && <p className={errorTextClasses}>{fieldErrors.email}</p>}
                </div>
                <div>
                    <label className={labelClasses}>Phone Number</label>
                    <input type="tel" value={formData.phone} onChange={e => { updateForm({ phone: e.target.value }); clearFieldError('phone') }} className={cn(inputClasses, fieldErrors.phone && errorInputClasses)} placeholder="(703) 000-0000" />
                    {fieldErrors.phone && <p className={errorTextClasses}>{fieldErrors.phone}</p>}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                    <label className={labelClasses}>Password</label>
                    <input type="password" value={formData.password} onChange={e => { updateForm({ password: e.target.value }); clearFieldError('password') }} className={cn(inputClasses, fieldErrors.password && errorInputClasses)} placeholder="••••••••" />
                    {fieldErrors.password && <p className={errorTextClasses}>{fieldErrors.password}</p>}
                </div>
                <div>
                    <label className={labelClasses}>Confirm Password</label>
                    <input type="password" value={formData.confirmPassword} onChange={e => { updateForm({ confirmPassword: e.target.value }); clearFieldError('confirmPassword') }} className={cn(inputClasses, fieldErrors.confirmPassword && errorInputClasses)} placeholder="••••••••" />
                    {fieldErrors.confirmPassword && <p className={errorTextClasses}>{fieldErrors.confirmPassword}</p>}
                </div>
              </div>

              <button type="button" onClick={nextStep} className="mt-2 flex w-full items-center justify-center gap-2.5 rounded-xl bg-secondary py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-secondary/10 transition-all hover:bg-primary active:scale-[0.99]">
                Next: Address Details <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: ADDRESS */}
        {step === 2 && (
          <div className="relative z-10">
            <div className="mb-6 flex items-center gap-4">
                <div className="h-12 w-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary shrink-0">
                    <MapPin size={22} />
                </div>
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-secondary font-display leading-tight">
                        Billing <span className="text-primary">Address.</span>
                    </h1>
                    <p className="text-xs font-medium text-zinc-500 mt-0.5">Step 2 of 4 — Required for invoicing</p>
                </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className={labelClasses}>Street Address</label>
                <input type="text" value={formData.address} onChange={e => { updateForm({ address: e.target.value }); clearFieldError('address') }} className={cn(inputClasses, fieldErrors.address && errorInputClasses)} placeholder="123 Main Street" />
                {fieldErrors.address && <p className={errorTextClasses}>{fieldErrors.address}</p>}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label className={labelClasses}>Country</label>
                    <select value={formData.country} onChange={e => updateForm({ country: e.target.value })} className={inputClasses}>
                        <option value="USA">United States</option>
                        <option value="CAN">Canada</option>
                    </select>
                </div>
                <div>
                    <label className={labelClasses}>State / Province</label>
                    <select value={formData.state} onChange={e => updateForm({ state: e.target.value })} className={inputClasses}>
                        {US_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                    <label className={labelClasses}>City</label>
                    <input type="text" value={formData.city} onChange={e => { updateForm({ city: e.target.value }); clearFieldError('city') }} className={cn(inputClasses, fieldErrors.city && errorInputClasses)} placeholder="Beltsville" />
                    {fieldErrors.city && <p className={errorTextClasses}>{fieldErrors.city}</p>}
                </div>
                <div>
                    <label className={labelClasses}>ZIP Code</label>
                    <input type="text" value={formData.zip} onChange={e => { updateForm({ zip: e.target.value }); clearFieldError('zip') }} className={cn(inputClasses, fieldErrors.zip && errorInputClasses)} placeholder="20705" />
                    {fieldErrors.zip && <p className={errorTextClasses}>{fieldErrors.zip}</p>}
                </div>
              </div>

              <div className="flex gap-3 pt-1">
                <button type="button" onClick={prevStep} className="flex items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 px-5 py-3.5 text-zinc-500 transition-all hover:bg-white hover:text-secondary">
                    <ArrowLeft size={16} />
                </button>
                <button type="button" onClick={nextStep} className="flex flex-1 items-center justify-center gap-2.5 rounded-xl bg-secondary py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-secondary/10 transition-all hover:bg-primary active:scale-[0.99]">
                    Next: Payment Method <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: PAYMENT */}
        {step === 3 && (
          <div className="relative z-30">
            <div className="mb-6 flex items-center gap-4">
                <div className="h-12 w-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary shrink-0">
                    <CreditCard size={22} />
                </div>
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-secondary font-display leading-tight">
                        Payment <span className="text-primary">Method.</span>
                    </h1>
                    <p className="text-xs font-medium text-zinc-500 mt-0.5">Step 3 of 4 — Save a card to start bidding right away</p>
                </div>
            </div>

            <div className="relative z-40 mb-5 rounded-2xl border border-primary/20 bg-white p-5 shadow-sm">
                {stripePromise ? (
                    <Elements key="stripe-signup" stripe={stripePromise} options={{ locale: 'en' }}>
                        <CardValidation hideHeader onPaymentMethodCreated={(id) => {
                            updateForm({ paymentMethodId: id })
                            nextStep()
                        }} />
                    </Elements>
                ) : (
                    <div className="p-6 text-center text-rose-600 font-semibold text-xs">
                        Stripe payment system is not configured.
                    </div>
                )}
            </div>

            <div className="flex flex-col gap-2.5">
              <button type="button" onClick={skipPayment} className="w-full bg-zinc-50 border border-zinc-200 py-3 rounded-xl font-bold text-xs uppercase tracking-wider text-zinc-500 hover:bg-white hover:text-secondary transition-all">
                  Add Card Later
              </button>
              <button type="button" onClick={prevStep} className="w-full text-zinc-400 hover:text-primary py-2 font-semibold text-xs transition-all flex items-center justify-center gap-2">
                  <ArrowLeft size={14} /> Back to Address
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: TERMS & SUBMIT */}
        {step === 4 && (
          <div className="relative z-10">
            <div className="mb-5 flex items-center gap-4">
                <div className="h-12 w-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary shrink-0">
                    <FileText size={22} />
                </div>
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-secondary font-display leading-tight">
                        Terms &amp; <span className="text-primary">Conditions.</span>
                    </h1>
                    <p className="text-xs font-medium text-zinc-500 mt-0.5">Step 4 of 4 — Review and finish registration</p>
                </div>
            </div>

            <div className="mb-4 h-48 overflow-y-auto rounded-2xl border border-zinc-200/80 bg-zinc-50 p-5 text-xs leading-relaxed text-zinc-600 whitespace-pre-wrap sm:h-56">
{`1. Acceptance of Terms
By placing a bid on VirginiaLiquidation.com, you agree to pay for all items won, comply with Auction Terms & Conditions, and follow all payment and pickup instructions.

2. Binding Agreement
A successful bid constitutes a legally binding agreement between you and Cannella Pan LLC, doing business as VirginiaLiquidation.com ("VirginiaLiquidation.com"). You are responsible for all bids placed through your account.

3. Payment Terms
Payment is processed via your card on file after the auction closes. Items cannot be released until payment is completed.

4. Item Condition & As-Is Sale
Items are sold "as-is, where-is". Photos and descriptions provide accurate information to the best of our knowledge. No warranty, express or implied, is provided.

5. Pickup Obligations
Schedule your pickup within the invoice timeframe and bring a valid photo ID and your Gate Pass. Failure to pick up on time may result in forfeiture.

6. Returns & Refund Policy
Refunds are available at management discretion for materially misdescribed items when requested within 48 hours of pickup.

7. Indemnification
You agree to indemnify and hold harmless Cannella Pan LLC (VirginiaLiquidation.com) and its owners, employees, and affiliates from claims arising from your breach of these terms or misuse of the service.

8. Contact & Support
Email: support@virginialiquidation.com • Phone: +1 (703) 869-1965`}
            </div>
            <Link href="/bid-terms" target="_blank" className="mb-5 inline-flex text-xs font-bold text-primary transition-colors hover:text-secondary">
                Read Full Bid Terms →
            </Link>

            <label className={cn(
                "group mb-5 flex cursor-pointer items-center gap-3.5 rounded-2xl border p-4 transition-all",
                acceptedTerms ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-zinc-50 border-zinc-200 text-zinc-600 hover:border-primary/40"
            )}>
                <div className={cn(
                    "h-5 w-5 rounded-md border-2 flex items-center justify-center transition-all shrink-0",
                    acceptedTerms ? "bg-emerald-500 border-emerald-500 text-white" : "border-zinc-300 group-hover:border-primary bg-white"
                )}>
                    {acceptedTerms && <CheckCircle2 size={13} strokeWidth={3} />}
                </div>
                <input type="checkbox" checked={acceptedTerms} onChange={e => setAcceptedTerms(e.target.checked)} className="hidden" />
                <span className="text-xs font-semibold">I agree to the Terms &amp; Conditions and Bid Terms</span>
            </label>

            {submitError && (
              <p className="mb-4 ml-1 text-xs font-medium text-rose-600">{submitError}</p>
            )}

            <div className="flex gap-3">
                <button type="button" onClick={prevStep} disabled={loading} className="rounded-xl border border-zinc-200 bg-zinc-50 px-5 py-3.5 text-zinc-500 transition-all hover:bg-white hover:text-secondary disabled:opacity-50">
                    <ArrowLeft size={16} />
                </button>
                <button
                    type="button"
                    onClick={handleFinalSignup}
                    disabled={loading || !acceptedTerms}
                    className="flex flex-1 items-center justify-center gap-2.5 rounded-xl bg-secondary py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-secondary/10 transition-all hover:bg-primary active:scale-[0.99] disabled:opacity-50"
                >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><CheckCircle2 size={16} /> Create Account</>}
                </button>
            </div>
          </div>
        )}

        <div className="relative z-10 mt-6 border-t border-zinc-100 pt-4 text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-zinc-400">Virginia Liquidation</p>
        </div>

        <div className="absolute -bottom-24 -left-24 h-64 w-64 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
      </div>
    </div>
  )
}
