"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, User } from "lucide-react";
import SLIDES from "@/data/slides.json";

interface HeroSliderProps {
  isAuthenticated?: boolean;
}

export default function HeroSlider({ isAuthenticated = false }: HeroSliderProps) {
  const hero = SLIDES[0];

  return (
    <section className="relative h-[260px] w-full overflow-hidden bg-secondary md:h-[320px]">
      {/* Background Image with clean overlay */}
      <div className="absolute inset-0 z-0">
        <Image
          src={hero.image}
          alt={hero.title}
          fill
          className="object-cover opacity-45"
          priority
          suppressHydrationWarning
        />
        <div className="absolute inset-0 bg-gradient-to-r from-secondary/95 via-secondary/75 to-secondary/50" />
      </div>

      {/* Content */}
      <div className="relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-center px-6" suppressHydrationWarning>
        <div className="max-w-4xl">
          <div className="mb-3 flex items-center gap-3">
            <div className="h-[1px] w-10 bg-primary" />
            <span className="text-[10px] font-bold uppercase tracking-[0.35em] text-primary">
              {hero.welcome}
            </span>
          </div>

          <h1 className="mb-3 text-2xl font-bold leading-[1.02] tracking-tight text-white font-display uppercase md:mb-3.5 md:text-4xl lg:text-[44px]">
            {hero.title.split(" ").map((word, i, words) => (
              <span key={i} className={i === 1 ? "text-primary" : ""}>
                {word}
                {i < words.length - 1 && " "}
              </span>
            ))}
          </h1>

          <p className="mb-5 max-w-xl text-sm font-medium leading-relaxed text-white/80 md:mb-6 md:text-base">
            {hero.description}
          </p>

          <div className="flex flex-wrap items-center gap-3 md:gap-4">
            <Link
              href={hero.link || "/#events"}
              className="group inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-xl shadow-primary/20 transition-all hover:bg-white hover:text-secondary md:gap-2.5 md:rounded-2xl md:px-7 md:py-3.5 md:text-xs"
              suppressHydrationWarning
            >
              {hero.cta}
              <ArrowRight
                size={16}
                className="group-hover:translate-x-1 transition-transform"
                suppressHydrationWarning
              />
            </Link>

            {isAuthenticated ? (
              <Link
                href="/profile"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-5 py-3 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-md transition-all hover:bg-white/20 md:rounded-2xl md:px-6 md:py-3.5"
              >
                <User size={15} />
                My Account
              </Link>
            ) : (
              <Link
                href="/auth/signup"
                className="rounded-xl border border-white/15 bg-white/10 px-5 py-3 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-md transition-all hover:bg-white/20 md:rounded-2xl md:px-6 md:py-3.5"
              >
                Register Free
              </Link>
            )}

            <Link
              href="/sellers"
              className="hidden sm:inline-flex items-center gap-1 ml-2 text-xs font-semibold text-white/60 hover:text-primary transition-colors"
            >
              Selling surplus inventory? →
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
