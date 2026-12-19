import type { Metadata } from "next";
import { TrackClient } from "@/components/checkout/track-client";

export const metadata: Metadata = { title: "Tra cứu đơn hàng" };

export default function TrackPage() {
  return <TrackClient />;
}
