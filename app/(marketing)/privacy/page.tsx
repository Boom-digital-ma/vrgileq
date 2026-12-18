import { Lock, Eye, UserCheck, ShieldCheck, Mail, Phone, MapPin } from "lucide-react";
import LegalNavigation from "@/components/legal/LegalNavigation";

export default function PrivacyPage() {
  const principles = [
    { title: "Data Security", icon: Lock, desc: "Technical, administrative, and physical safeguards designed to protect Personal Data." },
    { title: "Transparency", icon: Eye, desc: "Clear disclosure of all data collected during registration and bidding." },
    { title: "Compliance", icon: ShieldCheck, desc: "Adherence to VCDPA (Virginia), GDPR (EEA/UK), and CCPA/CPRA standards." },
    { title: "User Rights", icon: UserCheck, desc: "Rights to access, correction, deletion, and portability of your information." }
  ];

  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary">
      {/* Page Header (White) */}
      <section className="relative overflow-hidden border-b border-zinc-200/70 bg-white py-12 md:py-14">
        <div className="relative z-10 mx-auto max-w-7xl px-6 text-center">
            <div className="mb-3 flex items-center justify-center gap-2.5">
                <div className="h-[1px] w-7 bg-primary" />
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Legal &amp; Privacy</span>
                <div className="h-[1px] w-7 bg-primary" />
            </div>
            <h1 className="mb-3 text-4xl font-bold leading-tight tracking-tight text-secondary font-display md:text-5xl">
                Privacy <span className="text-primary">Policy.</span>
            </h1>
            <p className="max-w-xl mx-auto text-zinc-500 text-base md:text-lg leading-relaxed">
                Effective date: April 11, 2024. Operated by Cannella Pan LLC.
            </p>
        </div>
      </section>

      <div className="border-b border-zinc-200/70 bg-white py-4">
        <div className="mx-auto max-w-7xl px-6">
          <LegalNavigation current="privacy" />
        </div>
      </div>

      {/* Principles + Policy Text (Soft Gray) */}
      <section className="bg-zinc-50 py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-6 space-y-8">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {principles.map((p, i) => (
                    <div key={i} className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm transition-all hover:border-primary/25">
                        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                            <p.icon size={19} />
                        </div>
                        <h3 className="text-base font-bold text-secondary font-display mb-1.5">{p.title}</h3>
                        <p className="text-zinc-500 text-xs sm:text-sm leading-relaxed">{p.desc}</p>
                    </div>
                ))}
            </div>

            {/* Comprehensive Legal Text */}
            <div className="space-y-8 rounded-3xl border border-zinc-200/80 bg-white p-6 text-sm leading-relaxed text-zinc-600 shadow-sm md:p-10">

                <div className="space-y-3">
                    <h2 className="border-b border-zinc-100 pb-3 text-xl font-bold text-secondary font-display">Privacy Policy</h2>
                    <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Effective date: April 11, 2024</p>
                    <p>Virginialiquidation.com (&ldquo;Virginialiquidation.com&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;, or &ldquo;our&rdquo;) is operated by Cannella Pan LLC (&ldquo;Cannella Pan&rdquo;). This Privacy Policy describes how we collect, use, disclose, and protect information about you when you use our website at www.virginialiquidation.com (the &ldquo;Service&rdquo;).</p>
                    <p>By accessing or using the Service, you acknowledge that you have read and understood this Privacy Policy. If you do not agree, please do not use the Service.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">1. Definitions</h2>
                    <p><strong className="text-secondary">Service</strong> means the website www.virginialiquidation.com and any related online services operated by Cannella Pan LLC.</p>
                    <p><strong className="text-secondary">Personal Data</strong> means information relating to an identified or identifiable natural person (for example, a name, email address, or other identifier).</p>
                    <p><strong className="text-secondary">Usage Data</strong> means information collected automatically through the Service, such as IP address, browser type, and pages visited.</p>
                    <p><strong className="text-secondary">Cookies</strong> means small text files placed on your device to store information and recognize your browser.</p>
                    <p><strong className="text-secondary">Data Controller</strong> means the person or entity that determines the purposes and means of processing Personal Data. For the purposes of this Privacy Policy, Cannella Pan LLC is the Data Controller of your Personal Data.</p>
                    <p><strong className="text-secondary">Data Processor or Service Provider</strong> means any person or entity that processes Personal Data on behalf of the Data Controller.</p>
                    <p><strong className="text-secondary">Data Subject or User</strong> means any individual using the Service and whose Personal Data is processed.</p>
                </div>

                <div className="space-y-3">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">2. Information We Collect</h2>
                    <div className="space-y-3">
                        <h3 className="text-sm font-bold text-primary">2.1 Personal Data</h3>
                        <p>We may collect the following categories of Personal Data when you use the Service, register an account, place bids, purchase goods, or contact us:</p>
                        <ul className="list-disc list-inside space-y-1 ml-2">
                            <li>First and last name</li>
                            <li>Email address and telephone number</li>
                            <li>Billing and shipping address (including city, state, postal code, and country)</li>
                            <li>Account credentials (such as username and password)</li>
                            <li>Payment-related information (processed by third-party payment processors)</li>
                            <li>Any other information you choose to provide to us in forms, emails, or communications</li>
                        </ul>
                        <p>We ask you not to provide sensitive Personal Data (such as social security numbers, financial account login credentials, medical information, or information relating to racial or ethnic origin, political opinions, or religious beliefs) unless strictly necessary and requested.</p>

                        <h3 className="pt-2 text-sm font-bold text-primary">2.2 Usage Data</h3>
                        <p>When you access the Service, we may automatically collect certain Usage Data, including IP address, browser type and version, device type and operating system, referring/exit pages, pages and items viewed, dates and times of visits, and diagnostic data.</p>

                        <h3 className="pt-2 text-sm font-bold text-primary">2.3 Location Data</h3>
                        <p>With your consent, we may collect and process approximate or precise location information derived from your device or IP address in order to display relevant sales, auctions, or services in your area. You can control collection of location data through your device or browser settings, but some features may not function properly without it.</p>

                        <h3 className="pt-2 text-sm font-bold text-primary">2.4 Cookies and Similar Technologies</h3>
                        <p>We use Cookies and similar tracking technologies (such as pixels, tags, and scripts) to operate and secure the Service, remember your preferences and settings, analyze how the Service is used, and support advertising and marketing efforts.</p>
                        <p>You can instruct your browser to refuse Cookies or to indicate when a Cookie is being sent. If you disable Cookies, some portions of the Service may not function properly.</p>
                        <p>Types of Cookies we use include: Session Cookies, Preference Cookies, Security Cookies, and Analytics/Advertising Cookies.</p>
                    </div>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">3. How We Use Your Information</h2>
                    <p>We use Personal Data and Usage Data for the following purposes:</p>
                    <p><strong className="text-secondary">Providing the Service:</strong> To create and manage your account, enable bidding, purchasing, payment, and order fulfillment, and administer auctions and sales.</p>
                    <p><strong className="text-secondary">Customer Service and Communications:</strong> To respond to inquiries, provide customer support, and send confirmations, invoices, security alerts, and administrative messages.</p>
                    <p><strong className="text-secondary">Improving and Securing the Service:</strong> To monitor usage and performance, develop new features, and detect, prevent, and address fraud, abuse, and technical issues.</p>
                    <p><strong className="text-secondary">Marketing and Promotions:</strong> To send newsletters and information about auctions and events. You may opt out of marketing emails at any time via the unsubscribe link or by contacting us.</p>
                    <p><strong className="text-secondary">Legal and Compliance:</strong> To comply with applicable laws, enforce our Terms and Conditions, and protect our rights, property, and safety.</p>
                    <p>We will only process your Personal Data where we have a lawful basis to do so, including your consent, performance of a contract, legitimate interests, and compliance with legal obligations.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">4. Legal Bases for Processing (EEA/UK Users)</h2>
                    <p>If you are located in the European Economic Area (EEA) or the United Kingdom, our legal bases for processing your Personal Data may include Consent, Contract, Legitimate Interests, Legal Obligation, and Payment Processing.</p>
                    <p>You are not required to provide Personal Data unrelated to the functionality of the Service. However, choosing not to provide certain information may prevent access to some features or services.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">5. Data Retention</h2>
                    <p>We retain Personal Data only for as long as reasonably necessary to provide the Service, complete transactions, comply with legal and accounting obligations, resolve disputes, and enforce our agreements.</p>
                    <p>Usage Data is generally retained for a shorter period unless needed for security, fraud prevention, or legal compliance. When Personal Data is no longer necessary, we delete or anonymize it subject to applicable law.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">6. International Transfers of Data</h2>
                    <p>Our Service is operated in the United States. If you access the Service from outside the United States, your information may be transferred to, stored, and processed in the United States or other jurisdictions where data protection laws may differ from those in your location.</p>
                    <p>By using the Service and providing information to us, you consent to the transfer of your Personal Data to the United States and other countries where we or our Service Providers operate, subject to appropriate safeguards required by applicable law.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">7. Disclosure of Personal Data</h2>
                    <p>We may disclose Personal Data in the following circumstances: Service Providers, Business Transfers, Legal and Compliance, and With Your Consent.</p>
                    <p>We do not sell Personal Data in the sense of &ldquo;sale&rdquo; under the California Consumer Privacy Act (CCPA) and similar laws. If this changes, we will update this Privacy Policy and provide required opt-out mechanisms.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">8. Security of Your Information</h2>
                    <p>We implement commercially reasonable technical, administrative, and physical safeguards designed to protect Personal Data from unauthorized access, disclosure, alteration, or destruction. However, no method of transmission over the Internet or electronic storage is completely secure.</p>
                    <p>You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">9. &ldquo;Do Not Track&rdquo; Signals (CalOPPA)</h2>
                    <p>Some web browsers incorporate a &ldquo;Do Not Track&rdquo; feature that signals websites you visit that you do not want your online activity tracked. At this time, we do not respond to &ldquo;Do Not Track&rdquo; signals. You may manage tracking preferences through your browser and Cookie settings.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">10. Your Privacy Rights</h2>
                    <p><strong className="text-secondary">10.1 EEA/UK Residents (GDPR):</strong> Rights to Access, Rectification, Erasure, Restriction, Portability, Objection, and Withdrawal of Consent.</p>
                    <p><strong className="text-secondary">10.2 Virginia Residents (VCDPA):</strong> Rights to Confirm processing, Correct inaccuracies, Delete Personal Data, Obtain a copy, and Opt out of targeted advertising.</p>
                    <p><strong className="text-secondary">10.3 California Residents (CCPA/CPRA):</strong> Rights to Know, Delete, Correct, Non-Discrimination, and Opt Out.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">11. Email Communications and CAN-SPAM</h2>
                    <p>We may use your email address to send account, transaction, and promotional communications about auctions and events.</p>
                    <p>In compliance with the CAN-SPAM Act, we identify commercial messages where required, include our physical address, provide a clear unsubscribe link, and honor opt-out requests promptly.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">12. Children&apos;s Privacy</h2>
                    <p>The Service is not directed to individuals under 18 years of age, and we do not knowingly collect Personal Data from anyone under 18 without verifiable parental consent.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">13. Third-Party Links and Services</h2>
                    <p>The Service may contain links to third-party websites or services that we do not operate or control. This Privacy Policy does not apply to those third parties.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">14. Payment Processing</h2>
                    <p>We use trusted third-party payment processors (such as Stripe) to process payments securely. We do not store your full payment card details; payment credentials are submitted directly to our PCI-compliant payment processor.</p>
                </div>

                <div className="space-y-2.5">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">15. Changes to This Privacy Policy</h2>
                    <p>We may update this Privacy Policy from time to time by posting the revised policy on this page and updating the effective date above. Continued use of the Service after changes take effect constitutes acceptance of the revised policy.</p>
                </div>

                <div className="space-y-4">
                    <h2 className="border-b border-zinc-100 pb-2.5 text-base font-bold text-secondary font-display">16. Contact Us</h2>
                    <div className="grid grid-cols-1 gap-5 pt-2 text-sm md:grid-cols-3">
                        <div className="space-y-1.5">
                            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                                <MapPin size={14} /> Office
                            </div>
                            <p className="text-zinc-600">Cannella Pan LLC<br/>Attn: Privacy Officer<br/>6415 Virginia Manor Rd<br/>Beltsville, MD 20705</p>
                        </div>
                        <div className="space-y-1.5">
                            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                                <Mail size={14} /> Email
                            </div>
                            <a href="mailto:support@virginialiquidation.com" className="font-semibold text-secondary hover:text-primary transition-colors">
                                support@virginialiquidation.com
                            </a>
                        </div>
                        <div className="space-y-1.5">
                            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                                <Phone size={14} /> Phone
                            </div>
                            <a href="tel:+17038691965" className="font-semibold text-secondary hover:text-primary transition-colors">
                                +1 (703) 869-1965
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        </div>
      </section>
    </div>
  );
}
