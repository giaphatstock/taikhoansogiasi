import { Headphones, Rocket, ShieldCheck, Tag } from "lucide-react";

const items = [
  { icon: Rocket, title: "Giao nhanh 24h", desc: "Xử lý đơn trong vòng 24 giờ" },
  { icon: ShieldCheck, title: "Bảo hành uy tín", desc: "1 đổi 1 nếu lỗi từ hệ thống" },
  { icon: Tag, title: "Giá sỉ tận gốc", desc: "Rẻ hơn thị trường đến 80%" },
  { icon: Headphones, title: "Hỗ trợ 24/7", desc: "Tư vấn nhanh qua Zalo" },
];

export function TrustBadges() {
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(({ icon: Icon, title, desc }) => (
        <li key={title} className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-card">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{title}</p>
            <p className="line-clamp-2 text-xs text-muted-foreground">{desc}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
