import { describe, it, expect } from 'vitest';
import { canManageSar, enabledModes, productMatches, productPriceYer, productBaseYer, optionStockUnits, unitChoices, productSaleSchema } from '@/lib/product-rules';
describe('wholesale and retail rules', () => {
  it('shows both enabled modes', () => expect(enabledModes({ wholesale_enabled: 'true', retail_enabled: 'true' })).toEqual(['retail', 'wholesale']));
  it('defaults to the only enabled wholesale mode', () => expect(enabledModes({ wholesale_enabled: 'true', retail_enabled: 'false' })).toEqual(['wholesale']));
  it('filters legacy products as retail', () => expect(productMatches({ price_yer: 101 }, 'wholesale', true)).toBe(false));
  it('hides SAR products when SAR sales are disabled', () => expect(productMatches({ price_yer: 101, sales_mode: 'wholesale', pricing_currency: 'SAR' }, 'wholesale', false)).toBe(false));
  it('allows only the two requested owner roles', () => { expect(canManageSar(['platform_owner'])).toBe(true); expect(canManageSar(['store_owner'])).toBe(true); for (const r of ['platform_admin', 'store_manager', 'customer']) expect(canManageSar([r])).toBe(false); });
  it('converts SAR base prices at 410 and retains existing 1% pricing', () => { const p = { price_yer: 0, pricing_currency: 'SAR', base_price_sar: 10 }; expect(productBaseYer(p, 410)).toBe(4100); expect(productPriceYer(p, 410)).toBe(4141); });
  it('keeps YER prices independent from rate changes', () => { const p = { price_yer: 202, base_price_yer: 200 }; expect(productPriceYer(p, 410)).toBe(202); expect(productPriceYer(p, 535)).toBe(202); });
  it('deducts half carton as half stock unit regardless of price', () => expect(optionStockUnits({ price_yer: 1010, base_price_yer: 1000, price_options: [{ label: 'نص كرتون', base_price_yer: 600, stock_units: 0.5 }] }, 1, 0)).toBe(0.5));
  it('defines a dozen and half dozen as 12 and 6 pieces of a bag', () => expect(unitChoices('wholesale', 'كيس', 24).map(x => x.units)).toEqual([0.5, 0.5, 0.25]));
  it('defines quarter kilo as one quarter unit', () => expect(unitChoices('retail', 'كيلو', 12).find(x => x.label === 'ربع كيلو')?.units).toBe(0.25));
  it('rejects SAR retail pricing', () => expect(productSaleSchema.safeParse({ salesMode: 'retail', pricingCurrency: 'SAR', priceSar: 10 }).success).toBe(false));
});