"use client";

import Link from "next/link";
import { memo, useEffect, useRef } from "react";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import type { CartLine } from "@/types/catalog";
import { useCart } from "./cart-provider";
import { formatVND } from "@/lib/format";
import { ProductThumb } from "@/components/store/product-thumb";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

const CartLineRow = memo(function CartLineRow({
  line,
  onClose,
  onSetQuantity,
  onRemove,
}: {
  line: CartLine;
  onClose: () => void;
  onSetQuantity: (variantId: string, quantity: number) => void;
  onRemove: (variantId: string) => void;
}) {
  return (
    <li className="flex gap-3">
      {line.thumbnailUrl ? (
        <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-card p-1.5 ring-1 ring-inset ring-border/70">
          <ProductThumb
            name={line.productName}
            seed={line.productSlug}
            imageUrl={line.thumbnailUrl}
            fit="contain"
            sizes="64px"
            className="size-full"
          />
        </span>
      ) : (
        <ProductThumb name={line.productName} seed={line.productSlug} className="size-16 shrink-0 rounded-xl" />
      )}
      <div className="min-w-0 flex-1">
        <Link
          href={`/san-pham/${line.productSlug}`}
          onClick={onClose}
          className="line-clamp-1 text-sm font-semibold hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
        >
          {line.productName}
        </Link>
        <p className="line-clamp-1 text-xs text-muted-foreground">{line.variantName}</p>
        <div className="mt-2 flex items-center justify-between">
          <div className="inline-flex items-center rounded-lg border bg-card">
            <button
              type="button"
              aria-label={`Giảm số lượng ${line.productName}`}
              onClick={() => onSetQuantity(line.variantId, line.quantity - 1)}
              className="grid size-8 place-items-center rounded-l-lg hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Minus className="size-3.5" aria-hidden />
            </button>
            <span className="w-8 text-center text-sm font-medium tabular-nums">{line.quantity}</span>
            <button
              type="button"
              aria-label={`Tăng số lượng ${line.productName}`}
              onClick={() => onSetQuantity(line.variantId, line.quantity + 1)}
              className="grid size-8 place-items-center rounded-r-lg hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus className="size-3.5" aria-hidden />
            </button>
          </div>
          <span className="text-sm font-semibold text-brand tabular-nums">
            {formatVND(line.unitPrice * line.quantity)}
          </span>
        </div>
      </div>
      <button
        type="button"
        aria-label={`Xóa ${line.productName}`}
        onClick={() => onRemove(line.variantId)}
        className="grid size-8 shrink-0 place-items-center self-start rounded-full text-muted-foreground transition-opacity duration-150 hover:bg-muted hover:text-hot focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Trash2 className="size-4" aria-hidden />
      </button>
    </li>
  );
});

const CartEmptyState = memo(function CartEmptyState({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <div className="grid size-16 place-items-center rounded-2xl bg-brand-soft">
        <ShoppingBag className="size-7 text-brand" aria-hidden />
      </div>
      <p className="font-semibold text-foreground">Giỏ hàng đang trống</p>
      <p className="max-w-xs text-sm text-muted-foreground">
        Hãy chọn sản phẩm bạn cần, hệ thống xử lý và giao hàng trong vòng 24 giờ.
      </p>
      <button
        type="button"
        onClick={onClose}
        className="mt-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground transition-opacity duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Tiếp tục mua sắm
      </button>
    </div>
  );
});

export function CartDrawer() {
  const { isOpen, close, lines, total, setQuantity, remove } = useCart();
  const dialogRef = useRef<HTMLElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    lastFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      lastFocusedRef.current?.focus();
    };
  }, [isOpen, close]);

  return (
    <div
      className={`fixed inset-0 z-[60] ${isOpen ? "visible" : "pointer-events-none invisible"}`}
      aria-hidden={!isOpen}
      inert={!isOpen}
    >
      <div
        onClick={close}
        className={`absolute inset-0 bg-foreground/45 backdrop-blur-[2px] transition-opacity duration-200 ${
          isOpen ? "opacity-100" : "opacity-0"
        }`}
      />
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Giỏ hàng"
        className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-card shadow-pop transition-transform duration-200 ease-out will-change-transform ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <header className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ShoppingBag className="size-5 text-brand" aria-hidden /> Giỏ hàng
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={close}
            aria-label="Đóng giỏ hàng"
            className="grid size-9 place-items-center rounded-full hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-5" aria-hidden />
          </button>
        </header>

        {lines.length === 0 ? (
          <CartEmptyState onClose={close} />
        ) : (
          <>
            <ul className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {lines.map((l) => (
                <CartLineRow
                  key={l.variantId}
                  line={l}
                  onClose={close}
                  onSetQuantity={setQuantity}
                  onRemove={remove}
                />
              ))}
            </ul>
            <footer className="space-y-3 border-t bg-muted/40 px-5 py-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Tạm tính</span>
                <span className="text-xl font-bold tabular-nums">{formatVND(total)}</span>
              </div>
              <Link
                href="/checkout"
                onClick={close}
                className="block rounded-xl bg-brand py-3 text-center font-semibold text-brand-foreground shadow-card transition-opacity duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Tiến hành thanh toán
              </Link>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
