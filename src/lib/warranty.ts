export interface ParsedWarranty {
  hasWarranty: boolean;
  /** Short badge shown inside each variant card, e.g. "Bảo hành 1 tháng" */
  duration: string;
  /** Full policy text shown in the "Chính sách bảo hành" box below CTA */
  policy: string;
}

const NO_WARRANTY_PREFIX = "NO_WARRANTY";
const SEPARATOR = " || ";

export function parseWarranty(raw: string | null | undefined): ParsedWarranty {
  const text = (raw ?? "").trim();
  if (!text) {
    return {
      hasWarranty: true,
      duration: "Bảo hành trọn gói",
      policy: "Bảo hành trọn thời gian sử dụng, 1 đổi 1 nếu lỗi từ hệ thống.",
    };
  }

  if (text === NO_WARRANTY_PREFIX || text.startsWith(`${NO_WARRANTY_PREFIX}::`)) {
    const note = text.startsWith(`${NO_WARRANTY_PREFIX}::`)
      ? text.slice(NO_WARRANTY_PREFIX.length + 2).trim()
      : "";
    return {
      hasWarranty: false,
      duration: "Không bảo hành",
      policy: note,
    };
  }

  const sepIdx = text.indexOf(SEPARATOR);
  if (sepIdx !== -1) {
    const duration = text.slice(0, sepIdx).trim();
    const policy = text.slice(sepIdx + SEPARATOR.length).trim();
    return {
      hasWarranty: true,
      duration: duration || "Có bảo hành",
      policy: policy || duration || "Bảo hành theo quy định của hệ thống.",
    };
  }

  // Legacy plain-text warranty_policy in DB
  return {
    hasWarranty: true,
    duration: "Bảo hành trọn gói",
    policy: text,
  };
}

export function serializeWarranty(input: ParsedWarranty): string {
  const policy = input.policy.trim();
  if (!input.hasWarranty) {
    return policy ? `${NO_WARRANTY_PREFIX}::${policy}` : NO_WARRANTY_PREFIX;
  }
  const duration = input.duration.trim() || "Có bảo hành";
  return policy ? `${duration}${SEPARATOR}${policy}` : duration;
}
