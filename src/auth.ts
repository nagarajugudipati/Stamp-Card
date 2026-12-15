import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase =
  url === "https://vewjbykpeutrjigkhxvo.supabase.co" && key
    ? createClient(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          storageKey:
            "stampup-" + new URL(url).hostname.split(".")[0] + "-email",
        },
      })
    : null;
export function client() {
  if (!supabase)
    throw Error("StampUp Supabase configuration missing or incorrect. Contact the salon.");
  return supabase;
}
export const roles = {
  customer: "Customer",
  owner: "Salon owner",
  admin: "Super admin",
};
export type Role = keyof typeof roles;
export function isRole(value: unknown): value is Role {
  return typeof value === "string" && Object.hasOwn(roles, value);
}
export function explain(error: unknown) {
  const e = error as { status?: number; code?: string; message?: string };
  if (
    e.status === 429 ||
    /rate_limit|too many|rate limit/i.test(e.code + " " + e.message)
  )
    return "Too many requests. Wait before trying again.";
  if (e.code === "otp_expired")
    return "Code invalid or expired. Check your latest email or request a new code.";
  if (e.code === "otp_disabled" || /signups not allowed/i.test(e.message || ""))
    return "Check your email address. New customers can use Get my card.";
  if (/invalid.*token|token.*invalid/i.test(e.message || ""))
    return "Incorrect code. Check your latest email.";
  return e.message || "Unable to connect. Try again.";
}
