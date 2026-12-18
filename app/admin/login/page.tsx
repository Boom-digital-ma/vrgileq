'use client'

import { useState } from 'react'
import { login } from '@/app/actions/auth'
import { Lock, Mail, ArrowLeft, Loader2, AlertCircle, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'

export default function AdminLoginPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const formData = new FormData(e.currentTarget)
    const result = await login(formData)

    if (result?.error) {
      setError(result.error)
      setLoading(false)
    } else if (result?.success) {
      window.location.href = '/admin'
    }
  }

  const labelClasses = "block text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1 mb-1.5"
  const inputClasses =
    "w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl pl-10 pr-4 text-sm font-medium text-secondary placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all"

  return (
    <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6 font-sans antialiased text-secondary">
      <div className="w-full max-w-[440px]">
        {/* Brand & Back link */}
        <div className="mb-7 flex justify-between items-center">
          <Link href="/" className="flex items-center">
            <Image
              src="/images/logo-virginia-transparent.png"
              alt="Virginia Liquidation"
              width={156}
              height={42}
              className="h-9 w-auto object-contain"
              priority
            />
          </Link>
          <Link
            href="/"
            className="text-zinc-500 hover:text-secondary transition-colors text-xs font-semibold flex items-center gap-1.5 group"
          >
            <ArrowLeft size={14} className="group-hover:-translate-x-0.5 transition-transform" />
            Public site
          </Link>
        </div>

        {/* Login Card */}
        <div className="bg-white border border-zinc-200/80 rounded-3xl shadow-xl shadow-secondary/5 p-7 md:p-9">
          <div className="mb-7">
            <p className="text-[11px] font-bold uppercase tracking-wider text-primary mb-1.5">
              Staff Console
            </p>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-secondary font-display leading-tight mb-1.5">
              Admin <span className="text-primary">Sign In.</span>
            </h1>
            <p className="text-zinc-500 text-sm">
              Enter your administrator credentials to access the dashboard.
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <p className="font-medium">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className={labelClasses}>Administrator Email</label>
              <div className="relative group">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 group-focus-within:text-primary transition-colors" />
                <input
                  name="email"
                  type="email"
                  required
                  autoFocus
                  className={inputClasses}
                  placeholder="name@company.com"
                  onChange={() => setError(null)}
                />
              </div>
            </div>

            <div>
              <label className={labelClasses}>Password</label>
              <div className="relative group">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 group-focus-within:text-primary transition-colors" />
                <input
                  name="password"
                  type="password"
                  required
                  className={inputClasses}
                  placeholder="••••••••••••"
                  onChange={() => setError(null)}
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                disabled={loading}
                className="w-full bg-secondary h-11 text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-primary transition-all active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-secondary/10"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    Sign In
                    <ChevronRight size={15} />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Footer info */}
        <p className="mt-7 text-center text-zinc-400 text-xs leading-relaxed">
          © {new Date().getFullYear()} Virginia Liquidation LLC.<br />
          Authorized personnel access only.
        </p>
      </div>
    </div>
  )
}
