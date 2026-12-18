import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function formatEventDate(date: string | Date | number) {
  if (!date) return ""
  const d = new Date(date)
  const datePart = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: '2-digit',
    day: '2-digit',
    year: 'numeric'
  }).format(d)
  
  const timePart = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(d)

  return `${datePart} @ ${timePart}`
}

export function formatEventDateShort(date: string | Date | number) {
  if (!date) return ""
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: '2-digit'
  }).format(new Date(date))
}

export function formatEventTime(date: string | Date | number) {
  if (!date) return ""
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(new Date(date))
}

/**
 * Formats a date for <input type="datetime-local"> specifically in New York Time
 */
export function formatDateForInput(date: string | Date | number | null | undefined) {
  if (!date) return ""
  const d = new Date(date)
  
  // Create a formatter for New York
  const formatter = new Intl.DateTimeFormat('en-CA', { // en-CA gives YYYY-MM-DD
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })

  const parts = formatter.formatToParts(d)
  const getPart = (type: string) => parts.find(p => p.type === type)?.value
  
  // Format: YYYY-MM-DDTHH:mm
  return `${getPart('year')}-${getPart('month')}-${getPart('day')}T${getPart('hour')}:${getPart('minute')}`
}

/**
 * Takes a local date string (e.g. "YYYY-MM-DDTHH:mm") from an input and treats it as New York time,
 * returning an absolute ISO string (UTC) to send to the database.
 */
export function parseNYTimeToUTC(localString: string): string | null {
  if (!localString) return null;
  
  // Create a UTC date just to ask the formatter what the NY offset was at that specific moment.
  const tempDate = new Date(localString + "Z"); 
  
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    timeZoneName: 'shortOffset',
  });
  
  const parts = formatter.formatToParts(tempDate);
  const tzName = parts.find(p => p.type === 'timeZoneName')?.value;
  
  if (!tzName) return new Date(localString).toISOString(); // fallback
  
  let isoOffset = "+00:00";
  const match = tzName.match(/([+-])(\d+)(?::(\d+))?/);
  if (match) {
    const sign = match[1];
    const hours = match[2].padStart(2, '0');
    const minutes = match[3] || '00';
    isoOffset = `${sign}${hours}:${minutes}`;
  }
  
  return new Date(localString + isoOffset).toISOString();
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getOptimizedImageUrl(url: string, { width = 800, quality = 80 }: { width?: number, quality?: number } = {}) {
  if (!url) return "/images/placeholder.jpg"
  
  // Only apply optimization to Supabase Storage URLs
  if (url.includes('supabase.co/storage/v1/object/public/')) {
    // Check if URL already has params
    const separator = url.includes('?') ? '&' : '?'
    return `${url}${separator}width=${width}&quality=${quality}&resize=contain`
  }
  
  return url
}

/**
 * Calculates the next required increment based on current price and configurable floor.
 */
export function calculateNextIncrement(price: number, minIncrementFloor?: number): number {
  const p = Number(price) || 0;
  const floor =
    minIncrementFloor != null && Number.isFinite(Number(minIncrementFloor)) && Number(minIncrementFloor) > 0
      ? Number(minIncrementFloor)
      : 0.50;

  let step: number;
  if (p < 3) step = floor;           // Configurable floor for < $3.00 (default $0.50)
  else if (p < 10) step = 1.00;      // $3 – $9.99 is $1.00 increment
  else if (p < 25) step = 2.00;
  else if (p < 50) step = 2.50;
  else if (p < 100) step = 5.00;
  else if (p < 150) step = 7.50;
  else if (p < 200) step = 10.00;
  else if (p < 500) step = 15.00;
  else if (p < 550) step = 25.00;
  else if (p < 600) step = 30.00;
  else if (p < 2000) step = 50.00;   // Merges $600-$799.99 ($50) and $800-$1,999.99 ($50)
  else if (p < 30000) step = 100.00; // Merges $2000-$9,999.99 ($100) and $10,000-$29,999.99 ($100)
  else if (p < 40000) step = 300.00;
  else if (p < 50000) step = 400.00;
  else if (p < 100000) step = 500.00;
  else if (p < 150000) step = 1000.00;
  else if (p < 200000) step = 1500.00;
  else if (p < 250000) step = 2000.00;
  else if (p < 300000) step = 2500.00;
  else if (p < 350000) step = 3000.00;
  else step = 3500.00;               // Merges $350,000+ ($3500)

  return Math.max(step, floor);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): boolean {
  if (!value) return false;
  return UUID_REGEX.test(value.trim());
}

export function slugifyText(input: string, maxLen = 70): string {
  const cleaned = (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (cleaned.length <= maxLen) return cleaned;
  return cleaned.slice(0, maxLen).replace(/-+$/g, '');
}

export function getEventPath(event: { id: string; slug?: string | null }): string {
  return `/events/${event.slug || event.id}`;
}

export function getAuctionPath(auction: { id: string; slug?: string | null }): string {
  return `/auctions/${auction.slug || auction.id}`;
}
