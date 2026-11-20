import storeLogo from "@/assets/salah-store-logo.png.asset.json";
export const STORE = {
  name: 'محلات صلاح السقاري',
  nameEn: 'Salah Al-Saqqari Stores',
  city: 'تعز',
  currency: 'YER',
  invoicePrefix: 'S_ALS-',
  slug: 's_als',
  siteUrl: 'https://salahalsaqqari.lovable.app',
  supportWhatsApp: '967734370578', // رقم دعم تكسيب (يبقى كما هو)
  logo: storeLogo.url,
 // مرجع الشعار المركزي
} as const;
