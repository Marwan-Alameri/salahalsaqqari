import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { resolveSettings, validateSettings, PUBLIC_SETTING_KEYS, type SettingKey } from '@/lib/store-settings';
import { updateStoreSettings } from '@/lib/store.functions';
import { canEditSetting } from '@/lib/admin-permissions';

const sections: Array<{ title: string; fields: Array<[SettingKey, string]> }> = [
  { title: 'عمولات منصة تكسيب', fields: [['wholesale_commission_threshold','حد الجملة بالريال اليمني (قبل العمولة)'],['wholesale_commission_low','عمولة الجملة دون الحد (%)'],['wholesale_commission_high','عمولة الجملة عند الحد أو أكثر (%)'],['wholesale_credit_extra','العمولة الإضافية للجملة الآجلة (%)'],['retail_commission','عمولة التجزئة النقدية والآجلة (%)']] },
  { title: 'أنماط البيع', fields: [['wholesale_enabled', 'تفعيل البيع بالجملة'], ['retail_enabled', 'تفعيل البيع بالتجزئة'], ['wholesale_delivery_mode', 'توصيل طلبات الجملة']] },
  { title: 'الهوية والصور الإرشادية', fields: [['store_name_ar','اسم المتجر بالعربية'],['store_name_en','اسم المتجر بالإنجليزية'],['store_description','وصف المتجر'],['logo_url','رابط الشعار'],['site_url','رابط الموقع'],['invoice_prefix','بادئة الفواتير الجديدة'],['reservation_minutes','مهلة حجز الطلب بالدقائق'],['banner_url','رابط صورة الترحيب'],['welcome_note','رسالة الترحيب'],['support_note','رسالة الدعم']] },
  { title: 'الألوان والخط', fields: [['primary_color','اللون الرئيسي'],['secondary_color','اللون الثانوي'],['accent_color','لون التمييز'],['font_family','الخط']] },
  { title: 'العملات', fields: [['primary_currency','عملة العرض الأساسية'],['exchange_rate','سعر صرف الريال السعودي مقابل اليمني'],['show_yer','إظهار الريال اليمني'],['show_sar','إظهار المعادل السعودي']] },
  { title:'قبول عملة السداد',fields:[['accept_yer_for_sar_enabled','قبول اليمني لطلبات مسعرة بالسعودي'],['accept_sar_for_yer_enabled','قبول السعودي لطلبات الجملة المسعرة باليمني']] },
  { title: 'وسائل الدفع والمستفيد', fields: [['haseb_enabled','تفعيل حاسب'],['haseb_point_number','رقم نقطة حاسب'],['haseb_point_name','اسم نقطة حاسب'],['kuraimi_yer_enabled','تفعيل حساب الكريمي اليمني'],['kuraimi_yer_account','حساب الكريمي اليمني'],['kuraimi_sar_enabled','تسجيل تفعيل الحساب السعودي'],['kuraimi_sar_account','حساب الكريمي السعودي'],['account_holder_name','اسم صاحب الحساب'],['credit_enabled','تفعيل الشراء بالآجل']] },
  { title: 'الاتصال والفروع وقوالب واتساب — خاصة بالإدارة', fields: [['contact_phone','هاتف المتجر'],['whatsapp_phone','واتساب المتجر'],['email','البريد الإلكتروني'],['branches','الفروع (قائمة JSON بالأسماء والعناوين)'],['merchant_whatsapp_phone','رقم واتساب التاجر لاستلام الطلبات'],['merchant_alert_phones','أرقام تنبيه إضافية (قائمة JSON)'],['whatsapp_invoice_template','قالب الفاتورة'],['whatsapp_merchant_template','قالب تنبيه التاجر'],['whatsapp_status_template','قالب تحديث الحالة'],['google_site_verification','رمز تحقق Google'],['opening_hours','مواعيد العمل']] },
];
export function StoreSettingsPanel({ rows, onSaved, role }: { rows: Array<{ key: string; value: string }>; onSaved: () => void; role: string }) {
  const [values, setValues] = useState(() => resolveSettings(rows));
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const saveSettings = useServerFn(updateStoreSettings);
  const change = (key: SettingKey, value: string) => setValues(prev => ({ ...prev, [key]: value }));
  const guides = JSON.parse(values.guide_images) as string[];
  const visibleSections = sections.map(section => ({ ...section, fields: section.fields.filter(([key]) => canEditSetting(role, key)) })).filter(section => section.fields.length > 0);
  const save = async () => {
    setBusy(true);
    try {
      const settings = validateSettings(Object.entries(values).filter(([key]) => canEditSetting(role, key)).map(([key,value]) => ({ key,value })));
      await saveSettings({ data: { settings } });
      queryClient.setQueryData(['store-settings'], (previous: Record<string, string> | undefined) => ({ ...previous, ...Object.fromEntries(settings.filter(s => PUBLIC_SETTING_KEYS.includes(s.key)).map(s => [s.key,s.value])) }));
      await queryClient.invalidateQueries({ queryKey: ['store-settings'] });
      onSaved(); toast.success('تم حفظ إعدادات المتجر');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'تعذر حفظ الإعدادات'); }
    finally { setBusy(false); }
  };
  return <div className="takseeb-theme space-y-6 text-sm" dir="rtl">
    {visibleSections.map(section => <section key={section.title} className="border-b border-border pb-6">
      <h2 className="font-bold text-lg mb-4">{section.title}</h2>
      <div className="grid sm:grid-cols-2 gap-4">
        {section.fields.map(([key,label]) => <label key={key} className="grid gap-2 min-w-0">
          <span className="font-medium">{label}</span>
          {key.endsWith('_enabled') || key.startsWith('show_') ? <input type="checkbox" checked={values[key]==='true'} onChange={e=>change(key,String(e.target.checked))} className="size-5 accent-brand-primary" />
            : key==='wholesale_delivery_mode' ? <select className="h-10 rounded-md border border-input bg-background px-3" value={values[key]} onChange={e=>change(key,e.target.value)}><option value="courier">التوصيل عليك تحاسب مندوب التوصيل أنت</option><option value="free">التوصيل مجاناً</option></select>
            : key==='primary_currency' || key==='font_family' ? <select className="h-10 rounded-md border border-input bg-background px-3" value={values[key]} onChange={e=>change(key,e.target.value)}>{(key==='font_family'?['Arial','Tahoma','Georgia','system-ui']:['YER','SAR']).map(option=><option key={option}>{option}</option>)}</select>
            : key==='branches' || key==='merchant_alert_phones' || key==='store_description' ? <textarea className="border border-input bg-background rounded-md p-3" rows={3} value={values[key]} onChange={e=>change(key,e.target.value)} />
            : <Input dir={key==='invoice_prefix' || key.includes('phone') || key.includes('account') && key!=='account_holder_name' || key.includes('url') ? 'ltr' : undefined} step="any" type={key.endsWith('_color')?'color':key.includes('commission') || key==='wholesale_credit_extra' || ['exchange_rate','reservation_minutes'].includes(key)?'number':'text'} value={values[key]} onChange={e=>change(key,e.target.value)} />}
        </label>)}
      </div>
      {section.title==='الهوية والصور الإرشادية' && canEditSetting(role, 'guide_images') && <div className="grid sm:grid-cols-2 gap-4 mt-4">{guides.map((url,i)=><label key={i} className="grid gap-2"><span>صورة السداد {i+1}</span><Input value={url} onChange={e=>change('guide_images',JSON.stringify(guides.map((v,index)=>index===i?e.target.value:v)))} /></label>)}</div>}
    </section>)}
    <p className="text-muted-foreground text-xs">تُثبّت عملة السداد وسعر الصرف عند إنشاء الطلب؛ لا يعتمد السداد إلا بعد التحقق الفعلي من وصول الأموال. الحسابات غير المسجلة أو الصفرية غير متاحة.</p>
    <Button disabled={busy} onClick={save}><Save className="size-4" />{busy?'جارٍ الحفظ…':'حفظ الإعدادات'}</Button>
  </div>;
}