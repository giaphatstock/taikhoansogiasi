"use client";

import { getOrCreateDeviceId } from "@/components/store/ref-capture";

export interface ClientFingerprintPayload {
  device_id: string;
  fp_hash: string;
  canvas_hash: string;
  webgl_hash: string;
  webgl_renderer: string;
  audio_hash: string;
  font_hash: string;
  cpu_cores: number;
  device_memory: number;
  timezone: string;
  language: string;
  screen: string;
  webdriver: boolean;
}

function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function getCanvasHash(): string {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 60;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.textBaseline = "top";
    ctx.font = "14px 'Be Vietnam Pro', Arial, sans-serif";
    ctx.fillStyle = "#f60";
    ctx.fillRect(100, 1, 62, 20);
    ctx.fillStyle = "#069";
    ctx.fillText("TKSGS-FP-2026-VN!", 2, 15);
    ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
    ctx.fillText("TKSGS-FP-2026-VN!", 4, 17);
    ctx.beginPath();
    ctx.arc(50, 42, 12, 0, Math.PI * 2);
    ctx.stroke();
    return fnv1a(canvas.toDataURL());
  } catch {
    return "";
  }
}

function getWebglInfo(): { hash: string; renderer: string } {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl") as WebGLRenderingContext | null) ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return { hash: "", renderer: "" };
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const vendor = dbg ? String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) ?? "") : "";
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? "") : "";
    const version = String(gl.getParameter(gl.VERSION) ?? "");
    return {
      hash: fnv1a(`${vendor}|${renderer}|${version}`),
      renderer: `${vendor} ${renderer}`.trim().slice(0, 140),
    };
  } catch {
    return { hash: "", renderer: "" };
  }
}

async function getAudioHash(): Promise<string> {
  try {
    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    if (!OfflineCtx) return "";
    const ctx = new OfflineCtx(1, 4410, 44100);
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(10000, ctx.currentTime);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-50, ctx.currentTime);
    comp.knee.setValueAtTime(40, ctx.currentTime);
    comp.ratio.setValueAtTime(12, ctx.currentTime);
    comp.attack.setValueAtTime(0, ctx.currentTime);
    comp.release.setValueAtTime(0.25, ctx.currentTime);
    osc.connect(comp);
    comp.connect(ctx.destination);
    osc.start(0);
    const buf = await Promise.race([
      ctx.startRendering(),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 350)),
    ]);
    if (!buf) return "";
    const data = buf.getChannelData(0);
    let acc = 0;
    for (let i = 450; i < Math.min(data.length, 2000); i += 10) {
      acc += Math.abs(data[i]);
    }
    return fnv1a(acc.toFixed(6));
  } catch {
    return "";
  }
}

function getFontHash(): string {
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    const sample = "mmmmmmmmmmlli0123456789TiếngViệt";
    const fonts = [
      "Arial",
      "Times New Roman",
      "Courier New",
      "Verdana",
      "Georgia",
      "Tahoma",
      "Segoe UI",
      "Roboto",
      "San Francisco",
      "Helvetica Neue",
      "Consolas",
      "Monaco",
    ];
    const widths = fonts.map((f) => {
      ctx.font = `16px "${f}", monospace`;
      return Math.round(ctx.measureText(sample).width * 10);
    });
    return fnv1a(widths.join(","));
  } catch {
    return "";
  }
}

let cachedPromise: Promise<ClientFingerprintPayload> | null = null;

/**
 * Collects a multi-layer browser fingerprint (Canvas, WebGL, AudioContext, Font metrics,
 * CPU cores, timezone, language, screen, webdriver) cached per page session.
 */
export function collectClientFingerprint(): Promise<ClientFingerprintPayload> {
  if (typeof window === "undefined") {
    return Promise.resolve({
      device_id: "",
      fp_hash: "",
      canvas_hash: "",
      webgl_hash: "",
      webgl_renderer: "",
      audio_hash: "",
      font_hash: "",
      cpu_cores: 0,
      device_memory: 0,
      timezone: "",
      language: "",
      screen: "",
      webdriver: false,
    });
  }

  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    const device_id = getOrCreateDeviceId();
    const canvas_hash = getCanvasHash();
    const webgl = getWebglInfo();
    const font_hash = getFontHash();
    const audio_hash = await getAudioHash();
    const cpu_cores = Number(navigator.hardwareConcurrency) || 0;
    const device_memory = Number((navigator as unknown as { deviceMemory?: number }).deviceMemory) || 0;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const language = navigator.language || "";
    const screenStr = `${window.screen?.width ?? 0}x${window.screen?.height ?? 0}x${window.screen?.colorDepth ?? 0}`;
    const webdriver = Boolean(navigator.webdriver);

    const fp_hash = fnv1a(
      [canvas_hash, webgl.hash, audio_hash, font_hash, cpu_cores, screenStr, timezone].join("|"),
    );

    return {
      device_id,
      fp_hash,
      canvas_hash,
      webgl_hash: webgl.hash,
      webgl_renderer: webgl.renderer,
      audio_hash,
      font_hash,
      cpu_cores,
      device_memory,
      timezone,
      language,
      screen: screenStr,
      webdriver,
    };
  })();

  return cachedPromise;
}
