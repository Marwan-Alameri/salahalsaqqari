# 🛒 متجر محلات صلاح السقاري | Salah Al-Saqqari Store
> منصة تجارة إلكترونية سحابية متطورة مبنية على معمارية TanStack Start وReact 19، تدعم البيع الهجين (جملة وتجزئة)، وتعدد العملات (YER / SAR)، والتحقق الموثوق من الإيصالات المصرفية.

[![React 19](https://img.shields.io/badge/React-19.2-blue?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue?logo=typescript)](https://www.typescriptlang.org/)
[![TanStack Start](https://img.shields.io/badge/TanStack_Start-v1-orange)](https://tanstack.com/start)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8?logo=tailwindcss)](https://tailwindcss.com/)
[![Vitest](https://img.shields.io/badge/Vitest-Passed-green?logo=vitest)](https://vitest.dev/)
[![Live App](https://img.shields.io/badge/Live_Store-salahalsaqqari.lovable.app-emerald?style=flat&logo=safari)](https://salahalsaqqari.lovable.app)

---

## 📖 نظرة عامة (Overview)

**محلات صلاح السقاري** هو حل برمجي وتجاري متكامل للتجارة الإلكترونية مصمم لتلبية متطلبات السوق المحلية والإقليمية. يجمع المشروع بين سرعة وأمان تقنيات الويب الحديثة (Server-Side Rendering على أطراف الشبكة Edge) وأنظمة إدارة المبيعات والحسابات المالية المتقدمة:

* **دعم التجارة المزدوجة (Hybrid Commerce):** دعم كامل لنمطي البيع **بالتجزئة (Retail)** و**بالجملة (Wholesale)** مع تسعير ديناميكي وقواعد عمولة مرنة قابلة للتخصيص.
* **تعدد العملات وأسعار الصرف الحية:** دعم كامل للريال اليمني (YER) والريال السعودي (SAR) مع تحويل فوري دقيق ومطابقة صارمة تمنع التلاعب المالي أو التأثير على أرشيف الطلبات التاريخية.
* **إدارة الحسابات والبيع بالآجل (Credit Ledger):** دفتر أستاذ ائتماني غير قابل للتعديل (Append-Only) لحسابات العملاء المعتمدين، مع ميزة التصدير الفوري لكشوفات الحسابات بصيغة PDF باللغة العربية.
* **التحقق الآمن من الإيصالات المصرفية:** دعم قنوات التحويل المحلي (خدمة حاسب، وبنك الكريمي بالريال اليمني والسعودي)، مع تدقيق المعرّفات البنكية لمنع تكرار الإيصال عبر قيود قواعد البيانات الحتمية.
* **منظومة إشعارات واتساب الرسمية:** تكامل آمن عبر بوابات واتساب السحابية المعتمدة لإرسال تحديثات الطلبات وتفاصيل الحسابات للمستخدم والتاجر.
* **نظام صلاحيات صارم (Granular RBAC):** عزل أمني تام على مستوى الواجهات وقواعد البيانات بين مسؤولي منصة تكسيب، وصاحب المتجر، والمدير التشغيلي.

---

## 🛠 التقنيات الأساسية (Tech Stack)

### الواجهة الأمامية والخادم (Frontend & Edge SSR):
* **React 19 & TypeScript:** كتابة أكواد آمنة بنمط صارم (Strict Mode) لضمان موثوقية الأنواع وتفادي أخطاء وقت التشغيل.
* **TanStack Start v1 & TanStack Router:** توجيه برمجي آمن (Type-safe routing) مع دعم العرض من جهة الخادم (Edge SSR) لتحقيق أفضل أداء وسرعة أرشفة (SEO).
* **Tailwind CSS v4 & Shadcn UI (Radix Primitives):** تصميم عصري سريع ومتجاوب يدعم اتجاه القراءة العربي (RTL) مع تطبيق الهوية البصرية المزدوجة للعلامة التجارية.
* **TanStack Query (React Query v5):** إدارة متقدمة للتخزين المؤقت وتزامن الحالات الفورية بين الخادم والعميل.

### الخدمات الخلفية وقواعد البيانات (Backend & Data Layer):
* **Lovable Cloud Database (PostgreSQL):** قاعدة بيانات سحابية علائقية عالية الأداء وموزعة جغرافياً.
* **Row Level Security (RLS):** سياسات أمان صارمة تعزل بيانات الطلبات والمستخدمين على مستوى الصف.
* **Transactional RPCs:** دوال قواعد بيانات ذرية لمعالجة إنشاء الطلبات، وحجز المخزون، والعمليات الائتمانية دون حدوث تضارب (Race Conditions).

### التقارير والاختبارات (Reporting & QA):
* **Vitest & React Testing Library:** مجموعة اختبارات شاملة تغطي صلاحيات الإدارة، حسابات العملات، وقواعد تحويل الإيصالات.
* **Arabic PDF Engine:** محرك مخصص لإنشاء وتصدير التقارير المالية وكشوفات الحسابات المتوافقة تماماً مع النصوص والأرقام العربية.

---

## 📋 المتطلبات السابقة للتشغيل (Prerequisites)

* **Node.js**: الإصدار `20.x` أو أعلى.
* **مدير حزم**: `npm` أو `bun` أو `pnpm`.
* حساب ومفاتيح ربط بقاعدة بيانات المشروع.

---

## 🚀 خطوات التثبيت والتشغيل المحلي (Getting Started)

### 1. استنساخ المستودع (Clone Repository)
```bash
git clone https://github.com/<your-username>/salahalsaqqari.git
cd salahalsaqqari
```

### 2. تثبيت الحزم (Install Dependencies)
```bash
npm install
```

### 3. إعداد متغيرات البيئة (Environment Variables)
قم بإنشاء ملف `.env` في المسار الرئيسي للمشروع وأضف المتغيرات التالية:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
VITE_SUPABASE_PROJECT_ID=your-project-id
```

### 4. تشغيل بيئة التطوير (Development Server)
```bash
npm run dev
```
افتح المتصفح على: `http://localhost:8080`

### 5. فحص وتشغيل الاختبارات (Testing & Quality)
```bash
# تشغيل جميع الاختبارات المؤتمتة
npm run test

# فحص جودة وتنسيق الكود
npm run lint
npm run format
```

### 6. بناء المشروع للإنتاج (Production Build)
```bash
npm run build
npm run preview
```

---

## 📂 هيكلية المشروع (Project Architecture)

```text
├── src/
│   ├── components/         # مكونات واجهة المستخدم (لوحات التحكم، النماذج، أدلة الدفع)
│   ├── config/             # إعدادات المتجر وهوية العلامة التجارية
│   ├── hooks/              # الخطافات المخصصة لإدارة الحالات والإعدادات
│   ├── integrations/       # عملاء الاتصال بالخدمات السحابية والمصادقة
│   ├── lib/                # منطق الأعمال (دوال الخادم، العمولات، معالجة الإيصالات، الأمان)
│   ├── routes/             # مسارات التطبيق المدارة بنظام TanStack Router
│   │   ├── api/            # نقاط الربط البرمجية والمهام المجدولة (Store Maintenance)
│   │   ├── admin.tsx       # لوحة تحكم الإدارة وتوزيع الصلاحيات
│   │   ├── orders.tsx      # صفحة تتبع ومتابعة الطلبات
│   │   └── index.tsx       # واجهة المتجر الرئيسية وسلة المشتريات
│   └── test/               # ملفات الاختبارات وقواعد التحقق
├── public/                 # الأيقونات، الخطوط المرخصة، ملفات robots و sitemap
└── package.json            # تعريف التبعيات وأوامر التشغيل
```

---

## 🤝 المساهمة والتطوير (Contributing)

1. قم بعمل **Fork** للمستودع.
2. أنشئ فرعاً لميزتك البرمجية (`git checkout -b feature/NewFeature`).
3. سجّل التعديلات مع رسالة واضحة (`git commit -m 'feat: Add new payment method'`).
4. تأكد من اجتياز جميع الاختبارات (`npm run test`).
5. ادفع التعديلات لفرعك (`git push origin feature/NewFeature`).
6. افتح طلب دمج (**Pull Request**).

---

## 📞 التواصل والدعم (Support & Contact)

* **رابط المتجر:** [https://salahalsaqqari.lovable.app](https://salahalsaqqari.lovable.app)
* **الدعم الفني والتشغيلي:** عبر منصة تكسيب.
* **للإبلاغ عن المشكلات البرمجية:** يُرجى فتح تذكرة عبر قسم [Issues](https://github.com/<your-username>/salahalsaqqari/issues).


## فريق العمل والتواصل

- **المؤسس والمطور الرئيسي لمنصة تكسيب:** مروان صادق أحمد محمد (Marwan Sadeq)
  - **البريد الإلكتروني:** [msadq2130@gmail.com]
  - **رقم التواصل / واتساب:** [+967 736 520 627]
  - **حساب GitHub:** [https://github.com/Marwan-Alameri]
  - **حساب LinkedIn:** [www.linkedin.com/in/marwan-sadeq-572638306]

- **الجهة المطورة:** منصة تكسيب للحلول الرقمية (Taksib Digital Solutions)
- **العميل التجاري:** محلات صلاح السقاري  — تعز، اليمن
- **دعم المنصة عبر واتساب:** <https://wa.me/967734370578>

---
---

## 📄 الترخيص (License)

هذا المشروع مخصص ومرخص تجارياً لصالح **محلات صلاح السقاري** ومنصة **تكسيب**. جميع الحقوق محفوظة © 2026.
