import { CreditCard, FileText, Gavel, MapPin, Scale, ShieldAlert } from "lucide-react";
import Link from "next/link";
import LegalNavigation from "@/components/legal/LegalNavigation";

const terms = [
  {
    number: "1",
    title: "Acceptance of Terms",
    content: "By placing a bid on VirginiaLiquidation.com, you agree to pay for all items won and comply with all auction, payment, and pickup instructions.",
    icon: Gavel,
  },
  {
    number: "2",
    title: "Binding Agreement",
    content: 'A successful bid constitutes a legally binding agreement between you and Cannella Pan LLC, doing business as VirginiaLiquidation.com ("VirginiaLiquidation.com"). You are responsible for all bids placed through your account, whether placed personally or by anyone accessing your account with your authorization.',
    icon: CreditCard,
  },
  {
    number: "3",
    title: "Payment, Buyer's Premium & Sales Tax",
    content: "Winning bids are charged to the payment method on file after the auction closes. The buyer's premium and applicable sales tax shown on each lot are added to the winning bid, and items cannot be released until payment is complete.",
    icon: CreditCard,
  },
  {
    number: "4",
    title: "Item Condition",
    content: "All items are sold as-is and where-is. Review photos, descriptions, and condition details before placing a bid.",
    icon: ShieldAlert,
  },
  {
    number: "5",
    title: "Pickup",
    content: "Schedule pickup within the timeframe listed on your invoice. Bring your gate pass and the identification required for collection.",
    icon: MapPin,
  },
  {
    number: "6",
    title: "Returns and Refunds",
    content: "All sales are final unless Virginia Liquidation determines otherwise under its return and refund policy.",
    icon: FileText,
  },
];

export default function BidTermsPage() {
  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary">
      {/* Page Header (White) */}
      <section className="relative overflow-hidden border-b border-zinc-200/70 bg-white py-12 text-center md:py-14">
        <div className="relative z-10 mx-auto max-w-7xl px-6">
          <div className="mb-3 flex items-center justify-center gap-2.5">
            <div className="h-[1px] w-7 bg-primary" />
            <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Auction Rules</span>
            <div className="h-[1px] w-7 bg-primary" />
          </div>
          <h1 className="mb-3 font-display text-4xl font-bold leading-tight tracking-tight md:text-5xl">
            Bid <span className="text-primary">Terms.</span>
          </h1>
          <p className="mx-auto max-w-xl text-base leading-relaxed text-zinc-500 md:text-lg">
            Important rules for bidding, payment, and pickup at Virginia Liquidation.
          </p>
        </div>
        <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-primary/5 blur-[100px] pointer-events-none" />
      </section>

      <div className="border-b border-zinc-200/70 bg-white py-4">
        <div className="mx-auto max-w-7xl px-6">
          <LegalNavigation current="bid-terms" />
        </div>
      </div>

      {/* Terms Cards (Soft Gray) */}
      <section className="bg-zinc-50 py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {terms.map((term) => (
              <article key={term.number} className="flex gap-4 rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-sm">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
                  <term.icon size={20} />
                </div>
                <div>
                  <h2 className="mb-1.5 font-display text-lg font-bold tracking-tight text-secondary">
                    <span className="mr-1.5 text-primary">{term.number}.</span>{term.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-zinc-600">{term.content}</p>
                </div>
              </article>
            ))}
          </div>

          <article className="rounded-3xl border border-secondary/10 bg-secondary p-6 text-white shadow-xl shadow-secondary/15 md:p-8">
            <div className="mb-4 flex items-center gap-3 text-primary">
              <Scale size={20} />
              <h2 className="font-display text-xl font-bold tracking-tight text-white">
                <span className="mr-2 text-primary">7.</span>Indemnification
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-white/80">
              You agree to indemnify and hold harmless Cannella Pan LLC, doing business as VirginiaLiquidation.com, and its owners, officers, employees, agents, contractors, and affiliates from and against any claims, losses, liabilities, damages, costs, or expenses, including reasonable attorneys&apos; fees, arising out of or relating to:
            </p>
            <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-white/75">
              <li>Your breach of these Terms and Conditions;</li>
              <li>Your misuse of the VirginiaLiquidation.com website or auction services;</li>
              <li>Your violation of any applicable law or regulation; or</li>
              <li>Your violation of the rights of any third party.</li>
            </ul>
          </article>

          <div className="pt-6 text-center">
            <h2 className="mb-4 font-display text-2xl font-bold text-secondary">Ready to bid?</h2>
            <Link href="/#events" className="inline-flex items-center gap-2.5 rounded-xl bg-primary px-7 py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-primary/20 transition-all hover:bg-secondary">
              Browse Auctions <Gavel size={15} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
