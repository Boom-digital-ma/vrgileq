'use client'

import { useState } from 'react'
import { Calendar, Clock, CheckCircle2, Loader2, AlertCircle, MapPin, ChevronRight, Truck } from 'lucide-react'
import { cn, formatEventDate, formatEventTime, formatEventDateShort } from '@/lib/utils'
import { bookPickupSlot } from '@/app/actions/sales'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { Modal } from '@/components/admin/Modal'

interface Slot {
  id: string
  start_at: string
  end_at: string
  max_capacity: number
  booking_count: number
}

interface PickupSchedulerProps {
  saleId: string
  eventId: string
  currentSlotId?: string
  slots: Slot[]
  isPaid: boolean
  isCollected?: boolean
  onSuccess?: () => void
}

export default function PickupScheduler({ saleId, eventId, currentSlotId, slots, isPaid, isCollected, onSuccess }: PickupSchedulerProps) {
  const [loading, setLoading] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const router = useRouter()
  const currentSlot = slots.find(s => s.id === currentSlotId)

  const handleBook = async (slotId: string) => {
    setLoading(true)
    const res = await bookPickupSlot(saleId, slotId)
    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Pickup scheduled successfully')
      setIsModalOpen(false)
      router.refresh()
      if (onSuccess) onSuccess()
    }
    setLoading(false)
  }

  return (
    <>
      <div className="bg-white border border-zinc-200/80 rounded-2xl overflow-hidden shadow-xs font-sans text-secondary">
        <div className="px-6 py-4 border-b border-zinc-100 bg-zinc-50/50 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
                <Calendar className={currentSlot ? "text-emerald-600" : "text-primary"} size={17} />
                <h3 className="text-xs font-bold uppercase tracking-wider text-secondary">Pickup Scheduling</h3>
            </div>
            {isCollected ? (
                <span className="bg-secondary text-white px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5">
                    <CheckCircle2 size={12} className="text-primary" /> Collected
                </span>
            ) : currentSlot && (
                <span className="bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border border-emerald-200">
                    Appointment Set
                </span>
            )}
        </div>

        <div className="p-6">
            {isCollected ? (
                 <div className="flex flex-col md:flex-row justify-between items-center gap-5">
                    <div className="flex items-center gap-4">
                        <div className="h-12 w-12 bg-secondary rounded-xl flex items-center justify-center text-primary shrink-0">
                            <Truck size={22} />
                        </div>
                        <div>
                            <p className="text-lg font-bold text-secondary font-display">
                                Pickup Completed
                            </p>
                            <p className="text-sm text-zinc-500">
                                Your lots have been verified and released from our warehouse.
                            </p>
                        </div>
                    </div>
                </div>
            ) : currentSlot ? (
                <div className="flex flex-col md:flex-row justify-between items-center gap-5">
                    <div className="flex items-center gap-4">
                        <div className="h-12 w-12 bg-emerald-600 rounded-xl flex items-center justify-center text-white shrink-0">
                            <Clock size={22} />
                        </div>
                        <div>
                            <p className="text-lg font-bold text-secondary font-display">
                                {new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: '2-digit' }).format(new Date(currentSlot.start_at))}
                            </p>
                            <p className="text-sm font-semibold text-emerald-600">
                                {formatEventTime(currentSlot.start_at)} - {formatEventTime(currentSlot.end_at)}
                            </p>
                        </div>
                    </div>
                    <button 
                        onClick={() => setIsModalOpen(true)}
                        className="bg-white border border-zinc-200 px-5 py-2.5 rounded-xl text-xs font-semibold text-secondary hover:border-primary hover:text-primary transition-all active:scale-[0.98]"
                    >
                        Change Appointment
                    </button>
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center py-3 text-center">
                    <div className="h-14 w-14 bg-zinc-50 rounded-2xl flex items-center justify-center text-zinc-300 mb-3 border border-dashed border-zinc-200">
                        <MapPin size={26} strokeWidth={1.5} />
                    </div>
                    <p className="text-zinc-500 text-sm mb-5">No pickup appointment has been scheduled yet.</p>
                    <button 
                        onClick={() => setIsModalOpen(true)}
                        className="bg-secondary text-white px-7 py-3 rounded-xl font-bold uppercase text-xs tracking-wider shadow-sm hover:bg-primary transition-all active:scale-[0.98] flex items-center gap-2"
                    >
                        Schedule Pickup <ChevronRight size={15} />
                    </button>
                </div>
            )}
        </div>
      </div>

      <Modal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        title="Schedule Pickup"
        maxWidth="max-w-3xl"
      >
        <div className="p-6 sm:p-8 space-y-6 font-sans text-secondary">
            <div className="space-y-1.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-primary">Available Time Slots</h4>
                <p className="text-sm text-zinc-500 leading-relaxed">
                    Select a 15-minute window to pick up your items at our Beltsville warehouse.
                </p>
            </div>

            {!isPaid && (
                <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 flex gap-3 text-amber-800 text-xs font-medium">
                    <AlertCircle className="shrink-0 mt-0.5" size={16} />
                    <p>Payment is required before pickup. Your appointment can be confirmed once your invoice is marked as paid.</p>
                </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {slots.length === 0 ? (
                    <div className="col-span-full py-16 text-center bg-zinc-50 rounded-2xl border border-dashed border-zinc-200">
                        <p className="text-zinc-400 font-medium text-sm">No pickup slots available for this event yet.</p>
                    </div>
                ) : (
                    slots.map((slot) => {
                        const isFull = slot.booking_count >= slot.max_capacity
                        const slotDate = slot.start_at ? new Date(slot.start_at) : null;
                        const isValid = slotDate && !isNaN(slotDate.getTime());
                        const isSelected = slot.id === currentSlotId;

                        return (
                            <button
                                key={slot.id}
                                disabled={loading || isFull || !isValid || isSelected}
                                onClick={() => handleBook(slot.id)}
                                className={cn(
                                    "p-4 rounded-xl border transition-all text-center flex flex-col gap-1",
                                    isSelected ? "bg-emerald-50 border-emerald-500 text-emerald-700 shadow-xs" :
                                    isFull || !isValid 
                                        ? "bg-zinc-50 border-zinc-100 text-zinc-300 cursor-not-allowed" 
                                        : "bg-white border-zinc-200 hover:border-primary hover:shadow-sm text-secondary group"
                                )}
                            >
                                <span className="text-[11px] font-semibold text-zinc-400">
                                    {isValid ? formatEventDateShort(slotDate) : '---'}
                                </span>
                                <span className="font-bold text-sm font-display">{isValid ? formatEventTime(slotDate) : '--:--'}</span>
                                <span className={cn(
                                    "text-[10px] font-semibold mt-0.5",
                                    isSelected ? "text-emerald-600" : "text-zinc-400 group-hover:text-primary"
                                )}>
                                    {isSelected ? 'Confirmed' : (isFull ? 'Full' : `${slot.max_capacity - slot.booking_count} spots left`)}
                                </span>
                            </button>
                        )
                    })
                )}
            </div>

            {loading && (
                <div className="flex flex-col items-center justify-center gap-2.5 py-3">
                    <Loader2 className="animate-spin text-primary" size={22} />
                    <p className="text-xs font-medium text-zinc-400">Confirming pickup window...</p>
                </div>
            )}
        </div>
      </Modal>
    </>
  )
}
