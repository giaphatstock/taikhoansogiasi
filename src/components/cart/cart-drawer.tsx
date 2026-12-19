"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { useCart } from "./cart-provider";
import { formatVND } from "@/lib/format";
import { ProductThumb } from "@/components/store/product-thumb";

export function CartDrawer() {
  const { isOpen, close, lines, total, setQuantity, remove } = useCart();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [isOpen, close]);

  return (
    <div className={`fixed inset-0 z-[60] ${isOpen ? "" : "pointer-events-none"}`} aria-hidden={!isOpen}>
      <div
        onClick={close}
        className={`absolute inset-0 bg-foreground/40 backdrop-blur-[2px] transition-opacity duration-300 ${isOpen ? "opacity-100" : "opacity-0"}`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Giỏ hàng"
        className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-card shadow-pop transition-transform duration-300 ease-out will-change-transform ${isOpen ? "translate-x-0" : "translate-x-full"}`}
      >
        <header className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ShoppingBag className="size-5 text-brand" /> Giỏ hàng
          </h2>
          <button onClick={close} aria-label="Đóng giỏ hàng" className="rounded-full p-2 transition-colors hover:bg-muted">
            <X className="size-5" />
          </button>
        </header>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <div className="grid size-16 place-items-center rounded-full bg-brand-soft">
              <ShoppingBag className="size-7 text-brand" />
            </div>
            <p className="font-medium">Giỏ hàng đang trống</p>
            <p className="text-sm text-muted-foreground">Hãy chọn sản phẩm bạn cần, giao hàng trong vòng 24 giờ.</p>
            <button onClick={close} className="mt-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-medium text-brand-foreground transition hover:opacity-90">
              Tiếp tục mua sắm
            </button>
          </div>
        ) : (
          <>
            <ul className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {lines.map((l) => (
                <li key={l.variantId} className="flex gap-3">
                  <ProductThumb name={l.productName} seed={l.productSlug} className="size-16 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/san-pham/${l.productSlug}`} onClick={close} className="line-clamp-1 text-sm font-semibold hover:text-brand">
                      {l.productName}
                    </Link>
                    <p className="line-clamp-1 text-xs text-muted-foreground">{l.variantName}</p>
                    <div className="mt-2 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-lg border">
                        <button aria-label="Giảm" onClick={() => setQuantity(l.variantId, l.quantity - 1)} className="p-1.5 hover:bg-muted"><Minus className="size-3.5" /></button>
                        <span className="w-8 text-center text-sm tabular-nums">{l.quantity}</span>
                        <button aria-label="Tăng" onClick={() => setQuantity(l.variantId, l.quantity + 1)} className="p-1.5 hover:bg-muted"><Plus className="size-3.5" /></button>
                      </div>
                      <span className="text-sm font-semibold text-brand tabular-nums">{formatVND(l.unitPrice * l.quantity)}</span>
                    </div>
                  </div>
                  <button aria-label="Xóa" onClick={() => remove(l.variantId)} className="self-start rounded-full p-1.5 text-muted-foreground transition hover:bg-muted hover:text-hot">
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
            <footer className="space-y-3 border-t bg-muted/40 px-5 py-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Tạm tính</span>
                <span className="text-xl font-bold tabular-nums">{formatVND(total)}</span>
              </div>
              <Link href="/checkout" onClick={close} className="block rounded-xl bg-brand py-3 text-center font-semibold text-brand-foreground shadow-card transition hover:opacity-90">
                Tiến hành thanh toán
              </Link>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
