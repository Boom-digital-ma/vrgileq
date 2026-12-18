"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, User } from "lucide-react";
import SLIDES from "@/data/slides.json";

interface HeroSliderProps {
  isAuthenticated?: boolean;
}

export default function HeroSlider({ isAuthenticated = false }: HeroSliderProps) {
  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const nextSlide = useCallback(() => {
    setCurrent((prev) => (prev + 1) % SLIDES.length);
  }, []);

  const prevSlide = useCallback(() => {
    setCurrent((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
  }, []);

  useEffect(() => {
    if (isPaused || SLIDES.length <= 1) return;
    const timer = setInterval(nextSlide, 6500);
    return () => clearInterval(timer);
  }, [isPaused, nextSlide]);

  return (
    <section
      className="group relative h-[270px] w-full overflow-hidden bg-zinc-950 md:h-[330px]"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {SLIDES.map((slide, index) => {
        const isActive = index === current;
        return (
          <div
            key={slide.id}
            aria-hidden={!isActive}
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${
              isActive ? "z-10 opacity-100" : "pointer-events-none z-0 opacity-0"
            }`}
          >
            {/* Background Image with neutral charcoal gradient */}
            <div className="absolute inset-0 z-0">
              <Image
                src={slide.image}
                alt={slide.title}
                fill
                className="object-cover opacity-55"
                priority={index === 0}
                suppressHydrationWarning
              />
              <div className="absolute inset-0 bg-gradient-to-r from-zinc-950/90 via-zinc-950/65 to-zinc-900/35" />
            </div>

            {/* Content */}
            <div
              className="relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-center px-6"
              suppressHydrationWarning
            >
              <div className="max-w-4xl">
                <div className="mb-3 flex items-center gap-3">
                  <div className="h-[1px] w-10 bg-primary" />
                  <span className="text-[10px] font-bold uppercase tracking-[0.35em] text-primary">
                    {slide.welcome}
                  </span>
                </div>

                {index === 0 ? (
                  <h1 className="mb-3 text-2xl font-bold leading-[1.08] tracking-tight text-white font-display md:mb-3.5 md:text-4xl lg:text-[44px]">
                    {slide.title.split(" ").map((word, i, words) => (
                      <span key={i} className={i === 1 ? "text-primary" : ""}>
                        {word}
                        {i < words.length - 1 && " "}
                      </span>
                    ))}
                  </h1>
                ) : (
                  <h2 className="mb-3 text-2xl font-bold leading-[1.08] tracking-tight text-white font-display md:mb-3.5 md:text-4xl lg:text-[44px]">
                    {slide.title.split(" ").map((word, i, words) => (
                      <span key={i} className={i === 1 ? "text-primary" : ""}>
                        {word}
                        {i < words.length - 1 && " "}
                      </span>
                    ))}
                  </h2>
                )}

                <p className="mb-5 max-w-xl text-sm font-medium leading-relaxed text-white/80 md:mb-6 md:text-base">
                  {slide.description}
                </p>

                <div className="flex flex-wrap items-center gap-3 md:gap-4">
                  <Link
                    href={slide.link || "/#events"}
                    className="group/cta inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-xl shadow-primary/20 transition-all hover:bg-white hover:text-secondary md:gap-2.5 md:rounded-2xl md:px-7 md:py-3.5"
                    suppressHydrationWarning
                  >
                    {slide.cta}
                    <ArrowRight
                      size={16}
                      className="transition-transform group-hover/cta:translate-x-1"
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
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* Navigation Arrows & Slide Indicators */}
      {SLIDES.length > 1 && (
        <>
          <button
            type="button"
            onClick={prevSlide}
            aria-label="Previous slide"
            className="absolute left-3 top-1/2 z-20 hidden -translate-y-1/2 h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-zinc-950/50 text-white/80 backdrop-blur-md transition-all hover:border-primary hover:bg-primary hover:text-white md:flex md:opacity-0 md:group-hover:opacity-100"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={nextSlide}
            aria-label="Next slide"
            className="absolute right-3 top-1/2 z-20 hidden -translate-y-1/2 h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-zinc-950/50 text-white/80 backdrop-blur-md transition-all hover:border-primary hover:bg-primary hover:text-white md:flex md:opacity-0 md:group-hover:opacity-100"
          >
            <ChevronRight size={18} />
          </button>

          <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
            {SLIDES.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setCurrent(idx)}
                aria-label={`Go to slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === current
                    ? "w-7 bg-primary"
                    : "w-2 bg-white/35 hover:bg-white/60"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
