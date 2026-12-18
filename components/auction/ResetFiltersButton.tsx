"use client"

import { cn } from "@/lib/utils"
import Link from "next/link"

export default function ResetFiltersButton({ id, isActive }: { id: string, isActive: boolean }) {
    return (
        <Link 
            href={`/events/${id}`}
            onClick={() => {
                window.dispatchEvent(new Event('reset-auction-grid'));
            }}
            className={cn(
                "px-4 py-2 text-xs font-semibold border rounded-xl transition-all whitespace-nowrap",
                isActive ? "bg-secondary text-white border-secondary shadow-sm" : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300 hover:text-secondary"
            )}
        >
            All Items
        </Link>
    )
}
