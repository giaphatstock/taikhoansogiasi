import { Clapperboard, GraduationCap, Music, Palette, ShieldCheck, Sparkles, Package, type LucideIcon } from "lucide-react";

const icons: Record<string, LucideIcon> = { Sparkles, Clapperboard, Music, GraduationCap, Palette, ShieldCheck };

export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const Icon = icons[name] ?? Package;
  return <Icon className={className} aria-hidden />;
}
