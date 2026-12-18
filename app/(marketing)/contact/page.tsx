"use client";

import { useState } from "react";
import { Mail, Phone, MapPin, Send, MessageSquare, Clock, ShieldCheck, Loader2, ArrowRight } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { submitContactMessage } from "@/app/actions/contact";

type ContactField = "name" | "email" | "subject" | "message";

export default function ContactPage() {
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<ContactField, string>>>({});

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get("name") || "").trim();
    const email = String(formData.get("email") || "").trim();
    const subject = String(formData.get("subject") || "");
    const message = String(formData.get("message") || "").trim();
    const nextErrors: Partial<Record<ContactField, string>> = {};

    if (!name) nextErrors.name = "Please enter your full name.";
    if (!email) {
      nextErrors.email = "Please enter your email address.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (!subject) nextErrors.subject = "Please select a subject.";
    if (!message) nextErrors.message = "Please enter a message.";

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      const firstInvalidField = Object.keys(nextErrors)[0] as ContactField;
      form.querySelector<HTMLElement>(`[name="${firstInvalidField}"]`)?.focus();
      return;
    }

    setLoading(true);
    try {
      const website = String(formData.get("website") || "");
      const res = await submitContactMessage({ name, email, subject, message, website });
      if (!res.success) {
        toast.error(res.error || "Unable to send your message. Please try again.");
      } else {
        toast.success("Message sent!", {
          description: "Our support team will reply within 24 business hours.",
        });
        form.reset();
      }
    } catch {
      toast.error("Unable to send your message. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const clearError = (field: ContactField) => {
    setErrors((currentErrors) => ({ ...currentErrors, [field]: undefined }));
  };

  const contactInfo = [
    { label: "Email Support", value: "support@virginialiquidation.com", href: "mailto:support@virginialiquidation.com", icon: Mail },
    { label: "Direct Phone", value: "+1 (703) 869-1965", href: "tel:+17038691965", icon: Phone },
    { label: "Warehouse Location", value: "6415 Virginia Manor Rd, Beltsville, MD 20705", icon: MapPin },
    { label: "Support Hours", value: "Tue – Sat, 11:00 AM – 5:00 PM EST", icon: Clock },
  ];

  const inputClasses =
    "w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm font-medium text-secondary placeholder:text-zinc-400 outline-none transition-all focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10 aria-[invalid=true]:border-rose-400";

  return (
    <div className="bg-zinc-50 font-sans antialiased text-secondary">
      {/* Page Header (White) */}
      <section className="relative overflow-hidden border-b border-zinc-200/70 bg-white py-12 md:py-14">
        <div className="relative z-10 mx-auto max-w-7xl px-6 text-center">
            <div className="mb-3 flex items-center justify-center gap-2.5">
                <div className="h-[1px] w-7 bg-primary" />
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">Customer Support</span>
                <div className="h-[1px] w-7 bg-primary" />
            </div>
            <h1 className="mb-3 text-4xl font-bold leading-tight tracking-tight text-secondary font-display md:text-5xl">
                Get in <span className="text-primary">Touch.</span>
            </h1>
            <p className="max-w-xl mx-auto text-zinc-500 text-base md:text-lg leading-relaxed">
                Questions about bidding, pickup scheduling, or selling surplus inventory? Our Beltsville team is ready to help.
            </p>
        </div>
        <div className="absolute -top-24 -left-24 h-64 w-64 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
      </section>

      {/* Main Grid: Form & Info (Soft Gray) */}
      <section className="bg-zinc-50 py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-6">
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1.5fr_1fr]">

                {/* Contact Form */}
                <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-sm md:p-9">
                    <div className="mb-6 flex items-center gap-3">
                        <div className="h-10 w-10 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
                            <MessageSquare size={20} />
                        </div>
                        <h2 className="text-2xl font-bold font-display text-secondary">Send a Message</h2>
                    </div>

                    <form noValidate onSubmit={handleSubmit} className="space-y-5">
                        {/* Honeypot field for spam bots */}
                        <input
                          type="text"
                          name="website"
                          tabIndex={-1}
                          autoComplete="off"
                          className="hidden"
                          aria-hidden="true"
                        />
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1 block">Full Name</label>
                                <input name="name" type="text" placeholder="Your full name" onChange={() => clearError("name")} aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-error" : undefined} className={inputClasses} />
                                {errors.name && <p id="name-error" className="ml-1 text-xs font-medium text-rose-600">{errors.name}</p>}
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1 block">Email Address</label>
                                <input name="email" type="email" placeholder="you@example.com" onChange={() => clearError("email")} aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-error" : undefined} className={inputClasses} />
                                {errors.email && <p id="email-error" className="ml-1 text-xs font-medium text-rose-600">{errors.email}</p>}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1 block">Subject</label>
                            <select name="subject" defaultValue="" onChange={() => clearError("subject")} aria-invalid={!!errors.subject} aria-describedby={errors.subject ? "subject-error" : undefined} className={inputClasses}>
                                <option value="" disabled>Select a subject</option>
                                <option value="Bidding Help">Bidding Help</option>
                                <option value="Pickup & Scheduling">Pickup &amp; Scheduling</option>
                                <option value="Seller Services">Seller Services</option>
                                <option value="Technical Support">Technical Support</option>
                                <option value="Other">Other</option>
                            </select>
                            {errors.subject && <p id="subject-error" className="ml-1 text-xs font-medium text-rose-600">{errors.subject}</p>}
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 ml-1 block">Message</label>
                            <textarea name="message" rows={4} placeholder="How can we help?" onChange={() => clearError("message")} aria-invalid={!!errors.message} aria-describedby={errors.message ? "message-error" : undefined} className={`${inputClasses} resize-none`}></textarea>
                            {errors.message && <p id="message-error" className="ml-1 text-xs font-medium text-rose-600">{errors.message}</p>}
                        </div>

                        <button
                            disabled={loading}
                            type="submit"
                            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-secondary py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-secondary/10 transition-all hover:bg-primary active:scale-[0.99] disabled:opacity-50"
                        >
                            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send size={15} />}
                            {loading ? "Sending..." : "Send Message"}
                        </button>
                    </form>
                </div>

                {/* Sidebar Info */}
                <div className="space-y-5">
                    <div className="rounded-3xl border border-zinc-200/80 bg-white p-7 shadow-sm">
                        <h3 className="mb-5 border-b border-zinc-100 pb-3 text-xs font-bold uppercase tracking-widest text-zinc-900">Contact Information</h3>
                        <div className="space-y-5">
                            {contactInfo.map((info, i) => (
                                <div key={i} className="group flex items-start gap-3.5">
                                    <div className="rounded-xl border border-zinc-200/70 bg-zinc-50 p-2.5 text-zinc-400 transition-all group-hover:bg-primary/10 group-hover:text-primary shrink-0">
                                        <info.icon size={18} />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-0.5">{info.label}</p>
                                        {info.href ? (
                                          <a href={info.href} className="text-sm font-semibold text-secondary hover:text-primary transition-colors break-all">
                                            {info.value}
                                          </a>
                                        ) : (
                                          <p className="text-sm font-semibold text-secondary">{info.value}</p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="relative overflow-hidden rounded-3xl bg-secondary p-7 text-white shadow-xl shadow-secondary/15">
                        <div className="relative z-10">
                            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-primary/25 bg-primary/20 text-primary">
                                <ShieldCheck size={22} />
                            </div>
                            <h4 className="mb-2 text-xl font-bold font-display">Business &amp; Seller Services</h4>
                            <p className="text-sm text-white/70 leading-relaxed mb-4">
                                Talk with our team about liquidating surplus equipment, retail overstock, or business inventory.
                            </p>
                            <Link href="/sellers" className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary hover:text-white transition-colors">
                                Learn how selling works <ArrowRight size={14} />
                            </Link>
                        </div>
                        <div className="absolute -bottom-8 -right-8 h-32 w-32 bg-primary/15 blur-2xl rounded-full pointer-events-none" />
                    </div>
                </div>

            </div>
        </div>
      </section>
    </div>
  );
}
