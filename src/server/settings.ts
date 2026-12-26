import { q } from "./db";
export type Settings = {
  platform_name: string; service_surcharge_bps: number; maintenance_mode: boolean; order_confirmation_hours: number; currency: string;
  min_seller_age: number; checkout_expiry_minutes: number; signups_open: boolean; ai_enabled: boolean; ai_model: string; announcement: string; release_delay_hours: number; direct_payments: boolean; coming_soon: boolean;
};
const DEFAULTS: Settings = {
  platform_name: "Lootera", service_surcharge_bps: 2000, maintenance_mode: false, order_confirmation_hours: 72, currency: "EUR", min_seller_age: 16,
  checkout_expiry_minutes: 35, signups_open: true, ai_enabled: true, ai_model: "deepseek-flash", announcement: "", release_delay_hours: 0, direct_payments: true, coming_soon: false,
};
let cache: { at: number; v: Settings } | null = null;
export async function settings(fresh = false): Promise<Settings> {
  if (!fresh && cache && Date.now() - cache.at < 10_000) return cache.v;
  const rows = await q<{ key: string; value: unknown }>("SELECT key, value FROM platform_settings");
  cache = { at: Date.now(), v: { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) } as Settings };
  return cache.v;
}
export const clearSettingsCache = () => { cache = null; };
