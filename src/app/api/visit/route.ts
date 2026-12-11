import { NextResponse, after } from "next/server";
import { notifyVisitorOnline } from "@/lib/email";
import { isAdminAuthenticated, isSuperAuthenticated } from "@/lib/session";

export const dynamic = "force-dynamic";

// Public. The browser pings this once per tab session; we email an alert.
// Best-effort per-IP throttle (per serverless instance) stops one person
// refreshing from flooding the inbox.
const THROTTLE_MS = 30 * 60 * 1000;
const seen = new Map<string, number>();

function describeDevice(ua: string): string {
  const os = /Windows/i.test(ua)
    ? "Windows"
    : /Android/i.test(ua)
      ? "Android"
      : /iPhone|iPad|iOS/i.test(ua)
        ? "iOS"
        : /Mac OS/i.test(ua)
          ? "macOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : "Unknown OS";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Unknown browser";
  return `${browser} on ${os}`;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const path =
    typeof body?.path === "string" ? body.path.slice(0, 200) : "/";
  const referrer =
    typeof body?.referrer === "string" && body.referrer
      ? body.referrer.slice(0, 200)
      : "Direct";

  // Don't alert on the owner / admin browsing their own site.
  if ((await isAdminAuthenticated()) || (await isSuperAuthenticated())) {
    return NextResponse.json({ ok: true, skipped: "admin" });
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const now = Date.now();
  const last = seen.get(ip);
  if (last && now - last < THROTTLE_MS) {
    return NextResponse.json({ ok: true, skipped: "throttled" });
  }
  seen.set(ip, now);
  if (seen.size > 5000) {
    for (const [k, t] of seen) if (now - t > THROTTLE_MS) seen.delete(k);
  }

  const country = request.headers.get("x-vercel-ip-country");
  const city = request.headers.get("x-vercel-ip-city");
  const place =
    [city && decodeURIComponent(city), country].filter(Boolean).join(", ") ||
    "Unknown location";
  const device = describeDevice(request.headers.get("user-agent") ?? "");

  after(() =>
    notifyVisitorOnline({ path, place, device, referrer }).catch((err) =>
      console.error("[visit] notify failed:", err),
    ),
  );

  return NextResponse.json({ ok: true });
}
