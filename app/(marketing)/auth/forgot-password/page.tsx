'use client'

import { useState } from 'react'
import { requestPasswordReset } from '@/app/actions/auth'
import Link from 'next/link'
import { KeyRound, Loader2, AlertCircle, ArrowLeft } from 'lucide-react'
import { useRouter } from 'next/navigation'

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function handleSubmit(formData: FormData) {
    setLoading(true)
    setError(null)
    const email = formData.get('email') as string
    const result = await requestPasswordReset(email)

    if (result?.error) {
      setError(result.error)
      setLoading(false)
    } else {
      router.push(`/auth/verify?email=${encodeURIComponent(email)}&type=recovery`)
    }
  }

  const labelClasses = "block text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1 mb-1.5"
  const inputClasses =
    "w-full bg-zinc-50 border border-zinc-200 rounded-xl py-3 px-4 text-sm font-medium text-secondary placeholder:text-zinc-400 focus:outline-none focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10 transition-all [&:-webkit-autofill]:[-webkit-text-fill-color:#0B2B53] [&:-webkit-autofill]:[box-shadow:0_0_0_1000px_#fafafa_inset]"

  return (
    <div className="flex w-full items-center justify-center bg-zinc-50 px-4 py-10 font-sans text-secondary">
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xl shadow-secondary/5 md:p-8">

        <div className="relative z-10 mb-6 flex flex-col items-center text-center">
          <Link
            href="/auth/signin"
            className="group mb-5 flex self-start items-center gap-1.5 text-xs font-semibold text-zinc-500 transition-colors hover:text-primary"
          >
            <ArrowLeft size={14} className="group-hover:-translate-x-0.5 transition-transform" /> Back to Sign In
          </Link>
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <KeyRound size={22} />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-secondary font-display leading-tight">
            Reset <span className="text-primary">Password.</span>
          </h1>
          <p className="mt-1.5 text-xs font-medium text-zinc-500">
            Enter your email address and we&apos;ll send you a verification code
          </p>
        </div>

        {error && (
          <div className="relative z-10 mb-5 flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form action={handleSubmit} className="relative z-10 space-y-4">
          <div>
            <label className={labelClasses}>Email Address</label>
            <input
              name="email"
              type="email"
              required
              className={`${inputClasses} ${error ? 'border-rose-400' : ''}`}
              placeholder="you@example.com"
              onChange={() => setError(null)}
            />
          </div>

          <button
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-2.5 rounded-xl bg-secondary py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-secondary/10 transition-all hover:bg-primary active:scale-[0.99] disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loading ? 'Sending Code...' : 'Send Reset Code'}
          </button>
        </form>

        <div className="relative z-10 mt-6 border-t border-zinc-100 pt-5 text-center">
          <p className="text-xs font-medium text-zinc-400">Virginia Liquidation</p>
        </div>

        <div className="absolute -bottom-24 -left-24 h-64 w-64 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
      </div>
    </div>
  )
}
