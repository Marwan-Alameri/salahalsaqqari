import { STORE } from "@/config/store";
import { createFileRoute } from '@tanstack/react-router';
import { getRouterInstance } from '@tanstack/react-start';
import { sitemapStaticPaths,sitemapXML } from '@/lib/sitemap';
const BASE_URL=STORE.siteUrl;
export const Route=createFileRoute('/sitemap.xml')({
 staticData:{sitemap:false},
 server:{handlers:{GET:async()=>{
  const router=await getRouterInstance();const entries=sitemapStaticPaths(router).map(path=>({path}));
  if(!entries.length)return new Response('No public pages',{status:404});
  return new Response(sitemapXML(BASE_URL,entries),{headers:{'Content-Type':'application/xml','Cache-Control':'public, max-age=3600'}});
 }}}
});