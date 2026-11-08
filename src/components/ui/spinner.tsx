import { LoaderCircle } from "lucide-react";

export function Spinner({ className = "size-4", label }: { className?: string; label?: string }) {
  return (
    <>
      <LoaderCircle className={`animate-spin ${className}`} aria-hidden />
      {label && <span className="sr-only">{label}</span>}
    </>
  );
}
