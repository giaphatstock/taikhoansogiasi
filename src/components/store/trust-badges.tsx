import { Headphones, Rocket, ShieldCheck, Tag } from "lucide-react";

const items = [
  { icon: Rocket, title: "Giao nhanh 24h", desc: "Xử lý đơn trong vòng 24 giờ" },
  { icon: ShieldCheck, title: "Bảo hành uy tín", desc: "1 đổi 1 nếu lỗi từ hệ thống" },
  { icon: Tag, title: "Giá sỉ tận gốc", desc: "Rẻ hơn thị trường đến 80%" },
  { icon: Headphones, title: "Hỗ trợ 24/7", desc: "Tư vấn nhanh qua Zalo" },
];

export function TrustBadges() {
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Cam kết dịch vụ">
      {items.map(({ icon: Icon, title, desc }) => (
        <li
          key={title}
          className="group flex items-start gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-card transition-[transform,opacity] duration-200 hover:-translate-y-0.5 sm:items-center sm:p-4.5"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand ring-1 ring-inset ring-brand/15 transition-transform duration-200 group-hover:scale-105 sm:size-11">
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-snug text-foreground">{title}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{desc}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
