import { ProductCardSkeleton } from "@/components/store/product-card";

export default function CategoryLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-6">
      <div className="skeleton mb-4 h-4 w-40 rounded" />
      <div className="skeleton mb-6 h-8 w-56 rounded-lg" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
