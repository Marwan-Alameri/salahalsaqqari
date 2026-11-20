import { createServerFn } from '@tanstack/react-start';
import { PUBLIC_SETTING_KEYS } from './store-settings';
import { createClient } from '@supabase/supabase-js';
export const getPublicSEO = createServerFn({method:'GET'}).handler(async()=>{
 const key=process.env['SUPABASE_PUBLISHABLE_KEY']; const url=process.env['SUPABASE_URL'];
 if(!key||!url) throw new Error('Store configuration unavailable');
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>{const headers=new Headers(init?.headers);if(headers.get('Authorization')===`Bearer ${key}`)headers.delete('Authorization');headers.set('apikey',key);return fetch(input,{...init,headers});}}});
 const {data,error}=await client.from('store_settings').select('key,value').in('key',PUBLIC_SETTING_KEYS).eq('is_public',true);
 if(error)throw error; return Object.fromEntries((data??[]).map(s=>[s.key,s.value])) as Record<string,string>;
});