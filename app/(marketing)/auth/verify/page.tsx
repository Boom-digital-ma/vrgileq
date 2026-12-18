'use client'

import { useState, Suspense } from 'react'
import { verifyOTP, resendOTP } from '@/app/actions/auth'
import { useRouter, useSearchParams } from 'next/navigation'
import { ShieldCheck, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react'

function VerifyContent() {
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const router = useRouter()
  const searchParams = useSearchParams()

  const email = searchParams.get('email') || ''
  const type = (searchParams.get('type') as 'signup' | 'recovery') || 'signup'

  async function handleSubmit(formData: FormData) {
    setLoading(true)
    setError(null)
    setSuccess(null)
    const otp = formData.get('otp') as string
    const result = await verifyOTP(email, otp, type)
    if (result?.error) {
      setError(result.error)
      setLoading(false)
    } else {
      if (type === 'recovery') {
        router.push('/auth/reset-password')
      } else {
        window.location.href = '/?verified=true'
      }
    }
  }

  async function handleResend() {
    setResending(true)
    setError(null)
    setSuccess(null)
    const result = await resendOTP(email, type)
    if (result?.error) {
      setError(result.error)
    } else {
      setSuccess('Verification code sent successfully.')
    }
    setResending(false)
  }

  return (
    <div className="flex w-full items-center justify-center bg-zinc-50 px-4 py-10 font-sans text-secondary">
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xl shadow-secondary/5 md:p-8">

        <div className="relative z-10 mb-6 flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <ShieldCheck size={22} />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-secondary font-display leading-tight">
            Verify Your <span className="text-primary">Email.</span>
          </h1>
          <p className="mt-2 max-w-xs text-xs font-medium leading-relaxed text-zinc-500">
            Enter the verification code sent to{' '}
            <span className="font-semibold text-secondary">{email || 'your email'}</span>
          </p>
        </div>

        {error && (
          <div className="relative z-10 mb-5 flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="relative z-10 mb-5 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <form action={handleSubmit} className="relative z-10 space-y-5">
          <div>
            <label htmlFor="verification-code" className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1 mb-1.5 text-center">
              Verification Code
            </label>
            <input
              id="verification-code"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={8}
              className="w-full bg-zinc-50 border border-zinc-200 rounded-xl py-4 px-4 text-center font-mono text-2xl font-bold tracking-[0.35em] text-secondary placeholder:text-zinc-300 focus:outline-none focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10 transition-all"
              placeholder="000000"
              onChange={() => setError(null)}
            />
          </div>

          <button
            disabled={loading}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-secondary py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-secondary/10 transition-all hover:bg-primary active:scale-[0.99] disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loading ? 'Verifying...' : 'Verify Code'}
          </button>
        </form>

        <div className="relative z-10 mt-6 border-t border-zinc-100 pt-5 text-center">
          <p className="text-xs text-zinc-500">
            Didn&apos;t receive the code?{' '}
            <button
              type="button"
              onClick={handleResend}
              disabled={resending}
              className="font-semibold text-primary hover:text-secondary transition-colors underline underline-offset-4 decoration-primary/30 disabled:opacity-50"
            >
              {resending ? 'Sending...' : 'Resend code'}
            </button>
          </p>
        </div>

        <div className="absolute -bottom-24 -left-24 h-64 w-64 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
      </div>
    </div>
  )
}

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="flex w-full items-center justify-center bg-zinc-50 py-20 text-xs font-medium text-zinc-400">
          Loading...
        </div>
      }
    >
      <VerifyContent />
    </Suspense>
  )
}
