'use client'

import React from 'react'
import { cn } from '@/lib/utils'

interface HolidayGarlandProps {
  variant?: 'header' | 'email'
  className?: string
}

type BaubleTone = 'gold' | 'navy' | 'teal' | 'burgundy'

interface HangingItem {
  rx: number
  len: number
  kind: 'bauble' | 'diamond' | 'star' | 'microstar'
  tone?: BaubleTone
  size: number
  sway?: boolean
  band?: boolean
}

const BLOCK_ITEMS: HangingItem[] = [
  { rx: 0.05, len: 13, kind: 'star', size: 5.5, sway: true },
  { rx: 0.13, len: 22, kind: 'bauble', tone: 'gold', size: 7.2, band: true, sway: true },
  { rx: 0.21, len: 10, kind: 'microstar', size: 3.2 },
  { rx: 0.29, len: 17, kind: 'diamond', tone: 'teal', size: 6.2, sway: true },
  { rx: 0.38, len: 24, kind: 'bauble', tone: 'navy', size: 7.8, band: true },
  { rx: 0.47, len: 12, kind: 'star', size: 5.0 },
  { rx: 0.55, len: 19, kind: 'bauble', tone: 'burgundy', size: 6.6, sway: true },
  { rx: 0.64, len: 11, kind: 'microstar', size: 3.4 },
  { rx: 0.72, len: 23, kind: 'diamond', tone: 'gold', size: 6.4 },
  { rx: 0.81, len: 15, kind: 'bauble', tone: 'teal', size: 6.8, band: true, sway: true },
  { rx: 0.90, len: 20, kind: 'star', size: 5.8 },
  { rx: 0.96, len: 10, kind: 'microstar', size: 2.8 },
]

/**
 * Design A — Luxury Nordic Hanging Baubles & Gold Stars.
 * Delicate asymmetric gold threads with glossy gradient baubles (Gold, Navy, Teal, Burgundy),
 * faceted diamonds, and warm-gold 4-point/8-point stars with ultra-gentle pendulum sway.
 */
export function HolidayGarland({ variant = 'header', className }: HolidayGarlandProps) {
  const isEmail = variant === 'email'
  const totalWidth = isEmail ? 600 : 1920
  const blockSpan = isEmail ? 300 : 320
  const numBlocks = Math.ceil(totalWidth / blockSpan)
  const idPrefix = `vl-nordic-${variant}`

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none select-none w-full overflow-hidden',
        isEmail ? 'h-11' : 'absolute inset-x-0 top-0 h-10 z-20',
        className
      )}
    >
      <svg
        viewBox={`0 0 ${totalWidth} 44`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block"
        preserveAspectRatio={isEmail ? 'xMidYMin meet' : 'xMidYMin slice'}
      >
        <defs>
          <style>{`
            @keyframes vlNordicSway {
              0%, 100% { transform: rotate(-1.8deg); }
              50% { transform: rotate(1.8deg); }
            }
            .vl-sway {
              transform-box: view-box;
              animation: vlNordicSway 5.6s ease-in-out infinite;
            }
            .vl-sway-alt {
              transform-box: view-box;
              animation: vlNordicSway 6.8s ease-in-out infinite reverse;
            }
          `}</style>

          <radialGradient id={`${idPrefix}-gold`} cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="28%" stopColor="#F3D478" />
            <stop offset="72%" stopColor="#C99B3B" />
            <stop offset="100%" stopColor="#8F671B" />
          </radialGradient>

          <radialGradient id={`${idPrefix}-navy`} cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#5C85B8" />
            <stop offset="30%" stopColor="#164278" />
            <stop offset="75%" stopColor="#0B2B53" />
            <stop offset="100%" stopColor="#05162E" />
          </radialGradient>

          <radialGradient id={`${idPrefix}-teal`} cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#99F6E4" />
            <stop offset="32%" stopColor="#14B8A6" />
            <stop offset="75%" stopColor="#049A9E" />
            <stop offset="100%" stopColor="#035F63" />
          </radialGradient>

          <radialGradient id={`${idPrefix}-burgundy`} cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#FDA4AF" />
            <stop offset="30%" stopColor="#BE123C" />
            <stop offset="75%" stopColor="#881337" />
            <stop offset="100%" stopColor="#4C0519" />
          </radialGradient>

          <linearGradient id={`${idPrefix}-toptrim`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.25" />
            <stop offset="25%" stopColor="#D4AF37" stopOpacity="0.7" />
            <stop offset="50%" stopColor="#F3D478" stopOpacity="0.9" />
            <stop offset="75%" stopColor="#D4AF37" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.25" />
          </linearGradient>

          <filter id={`${idPrefix}-shadow`} x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="1.5" stdDeviation="1.2" floodColor="#0B2B53" floodOpacity="0.14" />
          </filter>
        </defs>

        <rect x="0" y="0" width={totalWidth} height="1.5" fill={`url(#${idPrefix}-toptrim)`} />

        {Array.from({ length: numBlocks }).map((_, bIdx) => {
          const ox = bIdx * blockSpan
          return (
            <path
              key={`arc-${bIdx}`}
              d={`M ${ox} 1.5 Q ${ox + blockSpan * 0.25} 8 ${ox + blockSpan * 0.5} 1.5 Q ${ox + blockSpan * 0.75} 8 ${ox + blockSpan} 1.5`}
              stroke="#D4AF37"
              strokeWidth="0.6"
              fill="none"
              opacity="0.35"
            />
          )
        })}

        {Array.from({ length: numBlocks }).map((_, bIdx) => {
          const ox = bIdx * blockSpan
          return BLOCK_ITEMS.map((item, idx) => {
            const x = ox + item.rx * blockSpan
            const yEnd = item.len
            const swayClass = item.sway
              ? (bIdx + idx) % 2 === 0
                ? 'vl-sway'
                : 'vl-sway-alt'
              : undefined

            return (
              <g
                key={`${bIdx}-${idx}`}
                className={swayClass}
                style={item.sway ? { transformOrigin: `${x}px 1px` } : undefined}
              >
                <line
                  x1={x}
                  y1={1}
                  x2={x}
                  y2={yEnd}
                  stroke="#C9A24B"
                  strokeWidth="0.75"
                  opacity="0.72"
                />

                {item.kind === 'bauble' && item.tone && (
                  <g filter={`url(#${idPrefix}-shadow)`}>
                    <circle
                      cx={x}
                      cy={yEnd + 0.5}
                      r={1.3}
                      stroke="#D4AF37"
                      strokeWidth="0.7"
                      fill="none"
                    />
                    <rect
                      x={x - 2.2}
                      y={yEnd + 1.4}
                      width={4.4}
                      height={2.2}
                      rx={0.7}
                      fill="#D4AF37"
                    />
                    <circle
                      cx={x}
                      cy={yEnd + 3.2 + item.size}
                      r={item.size}
                      fill={`url(#${idPrefix}-${item.tone})`}
                    />
                    {item.band && (
                      <line
                        x1={x - item.size + 0.6}
                        y1={yEnd + 3.2 + item.size}
                        x2={x + item.size - 0.6}
                        y2={yEnd + 3.2 + item.size}
                        stroke="#FDE68A"
                        strokeWidth="0.75"
                        opacity="0.65"
                      />
                    )}
                    <ellipse
                      cx={x - item.size * 0.34}
                      cy={yEnd + 3.2 + item.size * 0.66}
                      rx={item.size * 0.22}
                      ry={item.size * 0.34}
                      transform={`rotate(-25 ${x - item.size * 0.34} ${yEnd + 3.2 + item.size * 0.66})`}
                      fill="#FFFFFF"
                      opacity="0.48"
                    />
                  </g>
                )}

                {item.kind === 'diamond' && item.tone && (
                  <g filter={`url(#${idPrefix}-shadow)`}>
                    <rect
                      x={x - 1.7}
                      y={yEnd}
                      width={3.4}
                      height={1.8}
                      rx={0.5}
                      fill="#D4AF37"
                    />
                    <polygon
                      points={`${x},${yEnd + 1.5} ${x + item.size * 0.72},${yEnd + 1.5 + item.size} ${x},${yEnd + 1.5 + item.size * 2.15} ${x - item.size * 0.72},${yEnd + 1.5 + item.size}`}
                      fill={`url(#${idPrefix}-${item.tone})`}
                    />
                    <polygon
                      points={`${x},${yEnd + 1.5} ${x},${yEnd + 1.5 + item.size * 2.15} ${x - item.size * 0.72},${yEnd + 1.5 + item.size}`}
                      fill="#FFFFFF"
                      opacity="0.16"
                    />
                    <line
                      x1={x - item.size * 0.68}
                      y1={yEnd + 1.5 + item.size}
                      x2={x + item.size * 0.68}
                      y2={yEnd + 1.5 + item.size}
                      stroke="#FEF3C7"
                      strokeWidth="0.6"
                      opacity="0.55"
                    />
                  </g>
                )}

                {item.kind === 'star' && (
                  <g
                    transform={`translate(${x}, ${yEnd + item.size})`}
                    filter={`url(#${idPrefix}-shadow)`}
                  >
                    <path
                      d={`M 0 ${-item.size} L ${item.size * 0.24} ${-item.size * 0.24} L ${item.size} 0 L ${item.size * 0.24} ${item.size * 0.24} L 0 ${item.size} L ${-item.size * 0.24} ${item.size * 0.24} L ${-item.size} 0 L ${-item.size * 0.24} ${-item.size * 0.24} Z`}
                      fill={`url(#${idPrefix}-gold)`}
                    />
                    <path
                      d={`M ${-item.size * 0.45} ${-item.size * 0.45} L ${item.size * 0.45} ${item.size * 0.45} M ${item.size * 0.45} ${-item.size * 0.45} L ${-item.size * 0.45} ${item.size * 0.45}`}
                      stroke="#E5C158"
                      strokeWidth="0.65"
                      opacity="0.7"
                    />
                    <circle cx={0} cy={0} r={1.1} fill="#FFFBEB" />
                  </g>
                )}

                {item.kind === 'microstar' && (
                  <g transform={`translate(${x}, ${yEnd + item.size})`}>
                    <path
                      d={`M 0 ${-item.size} L ${item.size * 0.28} ${-item.size * 0.28} L ${item.size} 0 L ${item.size * 0.28} ${item.size * 0.28} L 0 ${item.size} L ${-item.size * 0.28} ${item.size * 0.28} L ${-item.size} 0 L ${-item.size * 0.28} ${-item.size * 0.28} Z`}
                      fill="#D4AF37"
                      opacity="0.85"
                    />
                  </g>
                )}
              </g>
            )
          })
        })}
      </svg>
    </div>
  )
}
