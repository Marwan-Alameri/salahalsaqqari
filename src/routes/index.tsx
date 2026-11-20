import { STORE } from "@/config/store";
import { createFileRoute } from "@tanstack/react-router";
import StoreApp from "@/components/StoreApp";
import { resolveSettings } from '@/lib/store-settings';
import { storeSettingsQuery } from '@/hooks/use-store-settings';

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  loader: ({ context }) => context.queryClient.ensureQueryData(storeSettingsQuery),
  head: ({ loaderData }) => {
    const settings = resolveSettings(Object.entries(loaderData ?? {}).map(([key,value])=>({key,value})));
    return ({
    links: [{rel:"canonical",href:settings.site_url}],
    scripts: [{type:"application/ld+json",children:JSON.stringify({"@context":"https://schema.org","@type":["LocalBusiness","Store"],name:settings.store_name_ar,url:settings.site_url,currenciesAccepted:"YER",paymentAccepted:"حاسب، بنك الكريمي",address: {"@type": "PostalAddress", addressLocality: STORE.city, addressCountry: "YE"},areaServed:"تعز",...(loaderData?.['opening_hours']?{openingHours:loaderData['opening_hours']}:{})})}],
    meta: [
      {name:"keywords",content:`${settings.store_name_ar} | تسوق أونلاين في تعز`},
      {property:"og:url",content:settings.site_url},
      ...(loaderData?.['google_site_verification']?[{name:"google-site-verification",content:loaderData['google_site_verification']}]:[]),
      { title: `${settings.store_name_ar} | تسوق أونلاين في تعز` },
      {
        name: "description",
        content: settings.store_description,
      },
      { property: "og:title", content: settings.store_name_ar },
      { property: "og:description", content: settings.store_description },
      ...(settings.banner_url.startsWith('https://') ? [{property:'og:image',content:settings.banner_url},{name:'twitter:image',content:settings.banner_url}] : []),
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }); },
  component: () => <StoreApp />,
});
