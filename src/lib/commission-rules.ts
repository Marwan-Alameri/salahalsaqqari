export const COMMISSION_DEFAULTS = {
  wholesale_commission_low: '1', wholesale_commission_high: '0.5',
  wholesale_commission_threshold: '100000', wholesale_credit_extra: '0.5', retail_commission: '1',
};
export type CommissionSettings = typeof COMMISSION_DEFAULTS;
export function commissionRate(mode: string, wholesaleBaseYer: number, credit: boolean, settings: CommissionSettings = COMMISSION_DEFAULTS) {
  if (mode !== 'wholesale') return Number(settings.retail_commission) / 100;
  return (Number(wholesaleBaseYer < Number(settings.wholesale_commission_threshold) ? settings.wholesale_commission_low : settings.wholesale_commission_high) + (credit ? Number(settings.wholesale_credit_extra) : 0)) / 100;
}
export function commissionQuote(lines: Array<{ mode: string; baseYer: number }>, credit: boolean, settings: CommissionSettings = COMMISSION_DEFAULTS) {
  const wholesaleBase = lines.filter(l => l.mode === 'wholesale').reduce((s, l) => s + l.baseYer, 0);
  const items = lines.map(l => { const rate = commissionRate(l.mode, wholesaleBase, credit, settings); const commission = Math.round(l.baseYer * rate); return { ...l, rate, commission, total: l.baseYer + commission }; });
  return { items, total: items.reduce((s, l) => s + l.total, 0), commission: items.reduce((s, l) => s + l.commission, 0) };
}
export type ReportView = 'wholesale_yer' | 'wholesale_sar' | 'retail';
export const REPORT_LABELS: Record<ReportView, string> = { wholesale_yer: 'يمني وجملة', wholesale_sar: 'سعودي وجملة', retail: 'تجزئة' };
export function matchesReport(view: ReportView, mode: string, currency: string) {
  return view === 'retail' ? mode === 'retail' : mode === 'wholesale' && currency === (view === 'wholesale_sar' ? 'SAR' : 'YER');
}
export type FinancialLine = { mode:string; currency:string; exchange_rate:number; base_yer:number; total_yer:number; commission_yer:number; commission_rate:number };
export function reportSlice(lines: FinancialLine[], view: ReportView, earned: boolean) {
  if (!earned) return null;
  const selected=lines.filter(l=>matchesReport(view,l.mode,l.currency));
  if (!selected.length) return null;
  const sar=view==='wholesale_sar';
  const base=selected.reduce((s,l)=>s+l.base_yer,0);
  const fee=selected.reduce((s,l)=>s+l.commission_yer,0);
  return {
    total_yer:selected.reduce((s,l)=>s+l.total_yer/(sar?l.exchange_rate:1),0),
    commission_yer:selected.reduce((s,l)=>s+l.commission_yer/(sar?l.exchange_rate:1),0),
    merchant_net_yer:selected.reduce((s,l)=>s+l.base_yer/(sar?l.exchange_rate:1),0),
    commission_rate:base?fee/base:0,
  };
}