import { ShieldAlert, Gavel, Clock, CreditCard } from "lucide-react";
import LegalNavigation from "@/components/legal/LegalNavigation";

export default function TermsPage() {
  const highlights = [
    { title: "As-Is Policy", desc: "All items are sold without warranty or guarantee of any kind.", icon: ShieldAlert },
    { title: "Final Sales", desc: "All bids are binding and sales are final once confirmed.", icon: Gavel },
    { title: "Payment", desc: "Cards on file are charged automatically after auction close.", icon: CreditCard },
    { title: "Pickup Window", desc: "Items must be collected during scheduled pickup hours.", icon: Clock }
  ];

  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary">
      {/* Page Header (White) */}
      <section className="relative overflow-hidden border-b border-zinc-200/70 bg-white py-12 md:py-14">
        <div className="relative z-10 mx-auto max-w-7xl px-6 text-center">
            <div className="mb-3 flex items-center justify-center gap-2.5">
                <div className="h-[1px] w-7 bg-primary" />
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Legal &amp; Terms</span>
                <div className="h-[1px] w-7 bg-primary" />
            </div>
            <h1 className="mb-3 text-4xl font-bold leading-tight tracking-tight text-secondary font-display md:text-5xl">
                Terms of <span className="text-primary">Service.</span>
            </h1>
            <p className="max-w-xl mx-auto text-zinc-500 text-base md:text-lg leading-relaxed">
                Contractual terms governing access and use of Virginia Liquidation.
            </p>
        </div>
      </section>

      <div className="border-b border-zinc-200/70 bg-white py-4">
        <div className="mx-auto max-w-7xl px-6">
          <LegalNavigation current="terms" />
        </div>
      </div>

      {/* Highlights + Legal Text (Soft Gray) */}
      <section className="bg-zinc-50 py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-6 space-y-8">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {highlights.map((h, i) => (
                    <div key={i} className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm transition-all hover:border-primary/25">
                        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                            <h.icon size={19} />
                        </div>
                        <h3 className="text-base font-bold text-secondary font-display mb-1.5">{h.title}</h3>
                        <p className="text-zinc-500 text-xs sm:text-sm leading-relaxed">{h.desc}</p>
                    </div>
                ))}
            </div>

            {/* Official Legal Text Block */}
            <div className="space-y-8 rounded-3xl border border-zinc-200/80 bg-white p-6 text-sm leading-relaxed text-zinc-600 shadow-sm md:p-10">

              {/* Introduction */}
              <div className="space-y-3">
                <h2 className="text-xl font-bold tracking-tight text-secondary font-display md:text-2xl">
                  End User License Agreement (EULA)
                </h2>
                <div className="h-[1px] w-12 bg-primary/30" />
                <p>This End User License Agreement (&ldquo;Agreement&rdquo;) governs the use of the website Virginialiquidation.com; any third-party materials made available in connection with it; and any associated media, content, or documentation (collectively, the &ldquo;Website&rdquo;).</p>
                <p>This Agreement is entered into by and between VirginiaLiquidation.com, a Cannella Pan Company (&ldquo;Licensor&rdquo;), and any individual or entity accessing or using the Website (&ldquo;User&rdquo;) (each a &ldquo;Party&rdquo; and collectively, the &ldquo;Parties&rdquo;).</p>
                <p>By accessing, browsing, or using the Website, the User agrees to be bound by this Agreement. If the User does not agree, the Website must not be used.</p>
              </div>

              {/* Sections */}
              <div className="space-y-7">
                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">1.</span> Grant of License</h3>
                  <p>Licensor grants the User a limited, non-exclusive, revocable, non-transferable, and non-sublicensable license to access and use the Website for personal or business purposes in accordance with this Agreement.</p>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">2.</span> Scope of License</h3>
                  <p>The User may only use the Website as expressly permitted. All rights not granted are reserved.</p>
                  <p className="font-semibold text-secondary">The User agrees NOT to:</p>
                  <ul className="list-disc list-inside space-y-1.5 ml-2 text-zinc-600">
                    <li>Modify, reverse engineer, decompile, or create derivative works from the Website</li>
                    <li>Remove or alter any copyright, trademark, or proprietary notices</li>
                    <li>Use the Website for unlawful purposes or in violation of applicable laws</li>
                    <li>Interfere with or disrupt the Website or its servers</li>
                    <li>Circumvent security features or access restrictions</li>
                    <li>Provide false, inaccurate, or misleading information</li>
                    <li>Assist or encourage others to engage in prohibited activities</li>
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">3.</span> Ownership Rights</h3>
                  <p>The Website and all associated intellectual property rights are owned exclusively by Licensor. This Agreement does not grant the User any ownership rights.</p>
                </div>

                <div className="space-y-3">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">4.</span> Disclaimers and Limitation of Liability</h3>
                  <div className="pl-4 border-l-2 border-zinc-100 space-y-3">
                    <div>
                      <h4 className="font-semibold text-secondary">A. No Warranty</h4>
                      <p>The Website is provided &ldquo;as-is&rdquo; and &ldquo;as-available&rdquo; without warranties of any kind, express or implied, including merchantability, fitness for a particular purpose, or non-infringement.</p>
                    </div>
                    <div>
                      <h4 className="font-semibold text-secondary">B. No Responsibility</h4>
                      <p>Licensor does not guarantee uninterrupted service and is not responsible for errors, omissions, or service interruptions.</p>
                    </div>
                    <div>
                      <h4 className="font-semibold text-secondary">C. Limitation of Liability</h4>
                      <p>To the fullest extent permitted by law: Licensor shall not be liable for indirect, incidental, or consequential damages. Total liability shall not exceed the amount paid by the User to Licensor. Some jurisdictions may not allow limitations, so certain provisions may not apply.</p>
                    </div>
                    <div>
                      <h4 className="font-semibold text-secondary">D. Third-Party Content</h4>
                      <p>The Website may include third-party content. Licensor is not responsible for its accuracy, legality, or reliability.</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">5.</span> Indemnification</h3>
                  <p>The User agrees to indemnify and hold harmless Licensor, its affiliates, employees, and agents from any claims, damages, or expenses arising from:</p>
                  <ul className="list-disc list-inside space-y-1.5 ml-2 text-zinc-600">
                    <li>Use of the Website</li>
                    <li>Violation of this Agreement</li>
                    <li>Violation of applicable laws or third-party rights</li>
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">6.</span> Dispute Resolution</h3>
                  <p>This Agreement is governed by the laws of the Commonwealth of Virginia.</p>
                  <p>All disputes shall be resolved exclusively in:</p>
                  <ul className="list-disc list-inside space-y-1.5 ml-2 text-zinc-600">
                    <li>State courts located in Fairfax County, Virginia, or</li>
                    <li>The U.S. District Court for the Eastern District of Virginia (Alexandria Division)</li>
                  </ul>
                  <p className="pt-2 font-semibold text-secondary">The Parties:</p>
                  <ul className="list-disc list-inside space-y-1.5 ml-2 text-zinc-600">
                    <li>Consent to jurisdiction in these courts</li>
                    <li>Waive objections to venue</li>
                    <li>Agree to no jury trial</li>
                    <li>Agree to no class actions</li>
                  </ul>
                  <p className="pt-1">The prevailing party may recover legal fees and costs.</p>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">7.</span> Notices</h3>
                  <p>All notices must be in writing and may be delivered via:</p>
                  <ul className="list-disc list-inside space-y-1.5 ml-2 text-zinc-600">
                    <li>Email</li>
                    <li>Courier</li>
                    <li>Certified or registered mail</li>
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">8.</span> Amendments</h3>
                  <p>Licensor may update this Agreement at any time. Updates become effective upon posting. Continued use of the Website constitutes acceptance of changes.</p>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">9.</span> Assignment</h3>
                  <p>The User may not assign rights under this Agreement without written consent from Licensor.</p>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">10.</span> Waiver</h3>
                  <p>Failure to enforce any provision does not constitute a waiver of that provision or any other rights.</p>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">11.</span> Severability &amp; Survival</h3>
                  <p>If any provision is found invalid, the remaining provisions remain enforceable. All provisions intended to survive termination shall remain in effect.</p>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">12.</span> Entire Agreement</h3>
                  <p>This Agreement represents the entire understanding between the Parties and supersedes all prior agreements.</p>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">13.</span> Additional Assurances</h3>
                  <p>The Parties agree to take reasonable actions necessary to enforce this Agreement.</p>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-base font-bold text-secondary font-display flex items-center gap-2"><span className="text-primary">14.</span> SMS/MMS Terms &amp; Conditions</h3>
                  <p>By providing your phone number, you consent to receive SMS/MMS communications from VirginiaLiquidation.com, a Cannella Pan Company, including:</p>
                  <ul className="list-disc list-inside space-y-1.5 ml-2 text-zinc-600">
                    <li>Auction reminders</li>
                    <li>Marketing messages</li>
                    <li>Account notifications</li>
                  </ul>
                  <p className="pt-1 text-zinc-500">Message frequency may vary. Message and data rates may apply. You may opt out at any time by replying STOP.</p>
                </div>
              </div>
            </div>
        </div>
      </section>
    </div>
  );
}
