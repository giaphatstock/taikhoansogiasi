import { NextResponse } from "next/server";

/**
 * Manual client-side payment confirmation is disabled to prevent fake confirmations.
 * Orders are verified automatically via Pay2S Webhook (/api/payment/pay2s/webhook)
 * or Pay2S Payment Gateway IPN (/api/payment/pay2s/ipn).
 */
export async function POST() {
  return NextResponse.json(
    {
      error:
        "Hệ thống đã bật xác nhận thanh toán tự động qua cổng Pay2S. Vui lòng chuyển khoản đúng nội dung, đơn sẽ tự duyệt sau 3-10 giây.",
    },
    { status: 403 },
  );
}
