import { STORE } from "@/config/store";
import { createFileRoute } from "@tanstack/react-router";
import StoreApp from "@/components/StoreApp";
import { getPublicSEO } from "@/lib/seo.functions";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  loader: () => getPublicSEO(),
  head: ({ loaderData }) => ({
    links: [{rel:"canonical",href:`${STORE.siteUrl}/`}],
    scripts: [{type:"application/ld+json",children:JSON.stringify({"@context":"https://schema.org","@type":["LocalBusiness","Store"],name:STORE.name,url:`${STORE.siteUrl}/`,currenciesAccepted:"YER",paymentAccepted:"حاسب، بنك الكريمي",address: {"@type": "PostalAddress", addressLocality: STORE.city, addressCountry: "YE"},areaServed:"تعز",...(loaderData?.['opening_hours']?{openingHours:loaderData['opening_hours']}:{})})}],
    meta: [
      {name:"keywords",content:`${STORE.name} | تسوق أونلاين في تعز`},
      {property:"og:url",content:`${STORE.siteUrl}/`},
      ...(loaderData?.['google_site_verification']?[{name:"google-site-verification",content:loaderData['google_site_verification']}]:[]),
      { title: `${STORE.name} | تسوق أونلاين في تعز` },
      {
        name: "description",
        content: "اطلب مواد البقالة والتموين وأغراض الأطفال في تعز مع توصيل مجاني. بدعم وتشغيل منصة تكسيب للحلول الرقمية.",
      },
      { property: "og:title", content: STORE.name },
      { property: "og:description", content: "اطلب مقاضي البيت في تعز مع توصيل مجاني." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <StoreApp />,
});
