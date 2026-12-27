import Image from "next/image";
import { hueFromString } from "@/lib/format";

const SUPABASE_HOST = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return null;
  }
})();

/** Only Supabase Storage URLs are whitelisted in next.config.ts; admins may paste other URLs manually. */
function isOptimizable(url: string): boolean {
  try {
    const u = new URL(url);
    return Boolean(SUPABASE_HOST) && u.hostname === SUPABASE_HOST && u.pathname.startsWith("/storage/v1/object/public/");
  } catch {
    return false;
  }
}

interface Props {
  name: string;
  /** Stable seed for color (slug). */
  seed: string;
  imageUrl?: string | null;
  className?: string;
  /** Mark above-the-fold images to preload instead of lazy-loading. */
  priority?: boolean;
  sizes?: string;
  fit?: "cover" | "contain";
}

/** Brand-tinted thumbnail tile. Uses the uploaded image when available, otherwise a generated monogram. */
export function ProductThumb({
  name,
  seed,
  imageUrl,
  className = "",
  priority = false,
  sizes = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw",
  fit = "cover",
}: Props) {
  const fitClass = fit === "contain" ? "object-contain rounded-lg" : "object-cover";
  if (imageUrl) {
    if (!isOptimizable(imageUrl)) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={name}
          width={400}
          height={400}
          decoding="async"
          loading={priority ? "eager" : "lazy"}
          className={`${fitClass} ${className}`}
        />
      );
    }
    return (
      <Image
        src={imageUrl}
        alt={name}
        width={400}
        height={400}
        sizes={sizes}
        priority={priority}
        className={`${fitClass} ${className}`}
      />
    );
  }
  const h = hueFromString(seed);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <div
      role="img"
      aria-label={name}
      className={`relative grid place-items-center overflow-hidden text-white ${className}`}
      style={{ background: `linear-gradient(135deg, oklch(0.62 0.2 ${h}), oklch(0.42 0.18 ${(h + 40) % 360}))` }}
    >
      <span className="absolute -right-4 -top-4 size-1/2 rounded-full bg-white/15" />
      <span className="absolute -bottom-6 -left-2 size-2/3 rounded-full bg-white/10" />
      <span className="relative text-[clamp(1rem,3.2vw,1.9rem)] font-bold tracking-tight drop-shadow-sm">{initials}</span>
    </div>
  );
}
