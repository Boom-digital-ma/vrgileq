"use client";

import { useState } from "react";
import { ChevronDown, LucideIcon, Zap, Package, ShieldCheck, Eye, MapPin, Truck, History, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

const ICON_MAP: Record<string, LucideIcon> = {
  Zap,
  Package,
  ShieldCheck,
  Eye,
  MapPin,
  Truck,
  History,
  TrendingUp
};

interface FAQItem {
  q: string;
  a: string;
  iconName: string;
}

interface FAQAccordionProps {
  items: FAQItem[];
}

export default function FAQAccordion({ items }: FAQAccordionProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const toggle = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <div className="grid grid-cols-1 gap-2.5">
      {items.map((item, i) => {
        const Icon = ICON_MAP[item.iconName] || Package;
        const isOpen = openIndex === i;
        return (
          <div 
            key={i} 
            className={cn(
              "group bg-white border border-zinc-200/80 rounded-2xl transition-all duration-300 overflow-hidden",
              isOpen ? "shadow-md shadow-secondary/5 border-primary/30" : "hover:border-zinc-300"
            )}
          >
            <button 
              type="button"
              onClick={() => toggle(i)}
              className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors"
            >
              <div className={cn(
                "h-10 w-10 rounded-xl flex items-center justify-center border transition-all shrink-0",
                isOpen ? "bg-primary/10 border-primary/20 text-primary" : "bg-white border-zinc-200/70 text-zinc-400 group-hover:text-primary"
              )}>
                <Icon size={18} />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className={cn(
                  "text-sm sm:text-base font-bold text-secondary tracking-tight transition-colors",
                  isOpen ? "text-primary" : "group-hover:text-primary"
                )}>
                  {item.q}
                </h4>
              </div>
              <ChevronDown 
                  size={18} 
                  className={cn(
                      "text-zinc-400 transition-transform duration-300 shrink-0",
                      isOpen ? "rotate-180 text-primary" : "group-hover:text-primary"
                  )} 
              />
            </button>
            
            <div 
              className={cn(
                  "transition-all duration-300 ease-in-out",
                  isOpen ? "max-h-[500px] px-5 pb-5 sm:pl-[76px] opacity-100" : "max-h-0 pointer-events-none opacity-0"
              )}
            >
              <div className="text-sm font-normal leading-relaxed whitespace-pre-line text-zinc-600">
                {item.a}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
