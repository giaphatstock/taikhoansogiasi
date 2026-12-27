"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { normalizeReferralCode, REFERRAL_CODE_RE } from "@/lib/affiliate";

const REF_STORAGE_KEY = "tksgs.ref.v1";
const DEVICE_ID_KEY = "tksgs.did.v1";

export function readStoredRefCode(): string {
  try {
    return window.localStorage.getItem(REF_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `d-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return "";
  }
}

export function RefCapture() {
  const params = useSearchParams();
  useEffect(() => {
    const raw = params.get("ref");
    if (!raw) return;
    const code = normalizeReferralCode(raw);
    if (!REFERRAL_CODE_RE.test(code)) return;
    try {
      window.localStorage.setItem(REF_STORAGE_KEY, code);
    } catch {
      /* storage unavailable */
    }
  }, [params]);
  return null;
}
