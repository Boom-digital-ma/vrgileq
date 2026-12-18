'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Search, Loader2, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SearchBarProps {
  className?: string
}

export default function SearchBar({ className }: SearchBarProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [query, setQuery] = useState(searchParams.get('q') || '')
  const [isSearching, setIsSearching] = useState(false)

  const handleSearch = (e?: React.FormEvent) => {
    e?.preventDefault()
    setIsSearching(true)
    if (query.trim()) {
      router.push(`/?q=${encodeURIComponent(query.trim())}`)
    } else {
      router.push('/')
    }
    // Simple timeout to reset loader if navigation is fast
    setTimeout(() => setIsSearching(false), 800)
  }

  return (
    <form 
      onSubmit={handleSearch}
      className={cn(
        "flex items-center bg-white rounded-2xl p-1.5 border border-zinc-200 shadow-xl shadow-secondary/5 focus-within:border-primary/30 focus-within:ring-4 focus-within:ring-primary/5 transition-all duration-300",
        className
      )}
    >
      <div className="flex flex-1 items-center px-3.5 min-w-0">
        <Search className="mr-2.5 h-4 w-4 text-zinc-400 shrink-0" />
        <input 
          type="text" 
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search items, models, or manufacturers..." 
          className="w-full py-2.5 text-sm font-medium outline-none text-secondary placeholder:text-zinc-400 bg-transparent"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              if (searchParams.get('q')) router.push('/')
            }}
            aria-label="Clear search"
            className="p-1 text-zinc-400 hover:text-zinc-700 transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <button 
        type="submit"
        disabled={isSearching}
        className="bg-secondary text-white px-6 py-2.5 rounded-xl text-xs font-bold tracking-wide hover:bg-primary transition-all active:scale-95 flex items-center gap-2 shadow-sm shrink-0"
      >
        {isSearching ? <Loader2 size={14} className="animate-spin" /> : "Search"}
      </button>
    </form>
  )
}
