"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  submitInvestorLead,
  type InvestorLeadInput,
} from "@/app/actions/submit-investor-lead";
import { GlowButton } from "@/components/ui/GlowButton";
import { cn } from "@/lib/cn";

const formSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email address"),
  phone: z.string().min(7, "Please enter a valid phone number"),
  message: z.string().min(10, "Message must be at least 10 characters"),
});

type FormData = z.infer<typeof formSchema>;

export function InvestorForm() {
  const [deckUrl, setDeckUrl] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<FormData>({
    resolver: zodResolver(formSchema),
  });

  const onSubmit = async (data: FormData) => {
    setServerError(null);
    const result = await submitInvestorLead(data as InvestorLeadInput);

    if (!result.success) {
      Object.entries(result.errors).forEach(([field, messages]) => {
        if (messages?.[0]) {
          setError(field as keyof FormData, { message: messages[0] });
        }
      });
      return;
    }

    setDeckUrl(result.deckUrl);
  };

  if (deckUrl) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="text-center"
      >
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full border border-emerald/40 bg-emerald/10">
          <span className="text-2xl text-emerald">✓</span>
        </div>
        <h3 className="font-display text-2xl tracking-wide text-white">
          Briefing Request Received
        </h3>
        <p className="mt-3 text-muted">
          Your investor deck is ready. We&apos;ll be in touch within 48 hours.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <GlowButton href={deckUrl}>View Investor Deck</GlowButton>
        </div>
      </motion.div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {serverError && (
        <div className="glass-hud border-red-500/30 px-4 py-3 text-sm text-red-400">
          {serverError}
        </div>
      )}

      <Field label="Full Name" error={errors.name?.message}>
        <input
          {...register("name")}
          className={inputClass(errors.name)}
          placeholder="Your name"
          autoComplete="name"
        />
      </Field>

      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Email" error={errors.email?.message}>
          <input
            {...register("email")}
            type="email"
            className={inputClass(errors.email)}
            placeholder="you@firm.com"
            autoComplete="email"
          />
        </Field>
        <Field label="Phone" error={errors.phone?.message}>
          <input
            {...register("phone")}
            type="tel"
            className={inputClass(errors.phone)}
            placeholder="+1 (555) 000-0000"
            autoComplete="tel"
          />
        </Field>
      </div>

      <Field label="Message" error={errors.message?.message}>
        <textarea
          {...register("message")}
          rows={4}
          className={cn(inputClass(errors.message), "resize-none")}
          placeholder="Tell us about your investment focus and timeline..."
        />
      </Field>

      <GlowButton type="submit" disabled={isSubmitting} className="w-full md:w-auto">
        {isSubmitting ? "Submitting..." : "Request Investor Deck"}
      </GlowButton>
    </form>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-2 block font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
        {label}
      </label>
      {children}
      {error && <p className="mt-1.5 text-xs text-red-400">{error}</p>}
    </div>
  );
}

function inputClass(hasError: unknown) {
  return cn(
    "w-full border bg-white/[0.03] px-4 py-3 font-hud text-sm text-white placeholder:text-muted/60 outline-none transition-colors focus:border-gold/50",
    hasError ? "border-red-500/50" : "border-white/10",
  );
}
