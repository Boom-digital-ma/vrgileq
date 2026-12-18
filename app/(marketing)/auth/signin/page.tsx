'use client'

import { useState, useRef } from 'react'
import { login } from '@/app/actions/auth'
import Link from 'next/link'
import { Gavel, Loader2, User, ArrowRight, Terminal, AlertCircle } from 'lucide-react'

export default function SignInPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  async function handleSubmit(formData: FormData) {
    setLoading(true)
    setError(null)
    const result = await login(formData)

    if (result?.error) {
      setError(result.error)
      setLoading(false)
    } else if (result?.success) {
      // Force full reload to ensure header updates
      if (result.role === 'admin' || result.role === 'moderator') {
        window.location.href = '/admin'
      } else {
        window.location.href = '/'
      }
    }
  }

  const handleQuickLogin = (email: string) => {
    if (formRef.current) {
      const emailInput = formRef.current.querySelector('input[name="email"]') as HTMLInputElement
      const passwordInput = formRef.current.querySelector('input[name="password"]') as HTMLInputElement

      if (emailInput && passwordInput) {
        emailInput.value = email
        passwordInput.value = "Pass'121"
        formRef.current.requestSubmit()
      }
    }
  }

  const labelClasses = "block text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1 mb-1.5"
  const inputClasses =
    "w-full bg-zinc-50 border border-zinc-200 rounded-xl py-3 px-4 text-sm font-medium text-secondary placeholder:text-zinc-400 focus:outline-none focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10 transition-all [&:-webkit-autofill]:[-webkit-text-fill-color:#0B2B53] [&:-webkit-autofill]:[box-shadow:0_0_0_1000px_#fafafa_inset]"

  return (
    <div className="flex w-full items-center justify-center bg-zinc-50 px-4 py-10 font-sans text-secondary">
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xl shadow-secondary/5 md:p-8">

        <div className="relative z-10 mb-6 flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <User size={22} />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-secondary font-display leading-tight">
            Sign <span className="text-primary">In.</span>
          </h1>
          <p className="mt-1.5 text-xs font-medium text-zinc-500">Access your bidder account</p>
        </div>

        {error && (
          <div className="relative z-10 mb-5 flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form ref={formRef} action={handleSubmit} className="relative z-10 space-y-4">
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

          <div>
            <div className="flex justify-between items-center mb-1.5 px-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">Password</label>
              <Link href="/auth/forgot-password" className="text-xs font-semibold text-primary hover:text-secondary transition-colors">
                Forgot password?
              </Link>
            </div>
            <input
              name="password"
              type="password"
              required
              className={`${inputClasses} ${error ? 'border-rose-400' : ''}`}
              placeholder="••••••••"
              onChange={() => setError(null)}
            />
          </div>

          <button
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-2.5 rounded-xl bg-secondary py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-secondary/10 transition-all hover:bg-primary active:scale-[0.99] disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gavel size={16} />}
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        {process.env.NODE_ENV !== 'production' && (
          <div className="relative z-10 mt-6 border-t border-zinc-100 pt-5">
            <p className="mb-2.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              <Terminal size={12} /> Dev Quick Access
            </p>
            <div className="space-y-1.5">
              {['doigrouyokixe-9365@yopmail.com', 'jegramuyatru-1717@yopmail.com', 'mijahoiwowi-2691@yopmail.com'].map(email => (
                <button
                  key={email}
                  type="button"
                  onClick={() => handleQuickLogin(email)}
                  disabled={loading}
                  className="w-full text-left px-3.5 py-2 rounded-xl bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-600 hover:text-secondary transition-all truncate border border-zinc-200/60"
                >
                  {email}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="relative z-10 mt-6 border-t border-zinc-100 pt-5 text-center">
          <p className="mb-2 text-xs text-zinc-500">New to Virginia Liquidation?</p>
          <Link href="/auth/signup" className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:text-secondary transition-colors group">
            Create Free Account <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>

        <div className="absolute -bottom-24 -left-24 h-64 w-64 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
      </div>
    </div>
  )
}
