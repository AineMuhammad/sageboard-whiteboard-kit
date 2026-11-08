import Link from "next/link";
import { BRAND } from "@/lib/brand";

export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--brand)" />
      <rect x="7" y="8" width="11" height="11" rx="2.5" fill="#DCE8D6" />
      <path d="M14 23.5c3.5-1 7-4 9.5-9.5" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <circle cx="23.5" cy="11" r="2.2" fill="#F6EBBF" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2 rounded-lg font-semibold tracking-tight text-ink">
      <LogoMark />
      <span className={compact ? "sr-only" : ""}>{BRAND.name}</span>
    </Link>
  );
}
