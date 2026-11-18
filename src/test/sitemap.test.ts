import { describe,it,expect } from 'vitest';
import { sitemapXML } from '@/lib/sitemap';
describe('public sitemap',()=>{
 it('uses the approved public origin without invented modification dates',()=>{const xml=sitemapXML('https://biqalatalhaalima.lovable.app',[{path:'/'}]);expect(xml).toContain('<loc>https://biqalatalhaalima.lovable.app/</loc>');expect(xml).not.toContain('lastmod');});
 it('rejects external paths',()=>{expect(()=>sitemapXML('https://biqalatalhaalima.lovable.app',[{path:'//attacker.test'}])).toThrow();});
});