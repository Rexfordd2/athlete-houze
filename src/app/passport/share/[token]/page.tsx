import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db, withDbTimeout } from "@/db/client";
import { PublicPassportShareDocument } from "@/components/passport/PublicPassportShareDocument";
import { getPassportByShareToken } from "@/lib/passport";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Athlete Passport — Shared View",
};

export const dynamic = "force-dynamic";

interface SharePageProps {
  params: Promise<{ token: string }>;
}

export default async function PassportSharePage({ params }: SharePageProps) {
  const { token } = await params;
  const result = await withDbTimeout(
    getPassportByShareToken(db, token, { incrementAccess: true }),
    6_000,
    "passport share lookup",
  ).catch(() => ({ found: false as const, passport: null, audience: undefined }));

  if (!result.found || !result.passport) {
    notFound();
  }

  return (
    <PublicPassportShareDocument
      audience={result.audience}
      passport={result.passport}
    />
  );
}
