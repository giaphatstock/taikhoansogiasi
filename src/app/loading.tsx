import { ProductCardSkeleton } from "@/components/store/product-card";

export default function HomeLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-6 lg:px-6">
      <div className="skeleton h-[280px] rounded-3xl sm:h-[340px] lg:h-[400px]" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton h-20 rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
