import { z } from 'zod';

export type SalesMode = 'retail' | 'wholesale';
export type PricingCurrency = 'YER' | 'SAR';
export type PriceOption = { label: string; base_price_yer?: number; price_yer?: number; base_price_sar?: number; stock_units?: number };
export type PricedProduct = { sales_mode?: string; pricing_currency?: string; base_price_sar?: number | null; base_price_yer?: number | null; price_yer: number; price_options?: PriceOption[] };
export const productSaleSchema = z.object({
  salesMode: z.enum(['retail', 'wholesale']).default('retail'),
  pricingCurrency: z.enum(['YER', 'SAR']).default('YER'),
  priceSar: z.number().finite().positive().max(1000000).optional(),
  unitsPerPack: z.number().int().min(1).max(100000).default(12),
}).superRefine((v, ctx) => {
  if (v.pricingCurrency === 'SAR' && (v.salesMode !== 'wholesale' || !v.priceSar)) ctx.addIssue({ code: 'custom', message: 'السعر السعودي متاح لمنتجات الجملة بسعر موجب' });
});
export function canManageSar(roles: readonly string[]) { return roles.some(r => r === 'platform_owner' || r === 'platform_admin' || r === 'store_owner'); }
export function enabledModes(settings: { retail_enabled: string; wholesale_enabled: string }): SalesMode[] {
  return [...(settings.retail_enabled === 'true' ? ['retail' as const] : []), ...(settings.wholesale_enabled === 'true' ? ['wholesale' as const] : [])];
}
export function productMatches(p: PricedProduct, mode: SalesMode, sarEnabled: boolean) {
  return (p.sales_mode ?? 'retail') === mode && (p.pricing_currency !== 'SAR' || sarEnabled);
}
export function productBaseYer(p: PricedProduct, rate: number, option?: number) {
  const opt = option === undefined ? undefined : p.price_options?.[option];
  if (p.pricing_currency === 'SAR') return Math.round(Number(opt?.base_price_sar ?? p.base_price_sar) * rate);
  return Number(opt?.base_price_yer ?? p.base_price_yer ?? Math.round(p.price_yer / 1.01));
}
export function productPriceYer(p: PricedProduct, rate: number, option?: number) {
  if (p.pricing_currency === 'SAR') return Math.round(productBaseYer(p, rate, option) * 1.01);
  return option === undefined ? p.price_yer : Number(p.price_options?.[option]?.price_yer ?? Math.round(productBaseYer(p, rate, option) * 1.01));
}
export function optionStockUnits(p: PricedProduct, quantity: number, option?: number, rate = 535) {
  if (option === undefined) return quantity;
  const opt = p.price_options?.[option];
  return Math.round(quantity * Number(opt?.stock_units ?? productBaseYer(p, rate, option) / productBaseYer(p, rate)) * 1000) / 1000;
}
export function unitChoices(mode: SalesMode, unit: string, pieces: number) {
  if (mode === 'wholesale') return /كرتون/.test(unit) ? [{ label: 'نص كرتون', units: 0.5 }] : /كيس/.test(unit) ? [{ label: 'نص كيس', units: 0.5 }, { label: 'الدرزن (12 حبة)', units: 12 / pieces }, { label: 'نص درزن (6 حبات)', units: 6 / pieces }] : [];
  return [{ label: 'كيلو', units: 1 }, { label: 'نص كيلو', units: 0.5 }, { label: 'ربع كيلو', units: 0.25 }, { label: 'علبة', units: 1 }, { label: 'بالحبة', units: 1 }];
}