import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getPublicSEO } from '@/lib/seo.functions';
import { resolveSettings, SETTINGS_DEFAULTS } from '@/lib/store-settings';
import { useRouter } from '@tanstack/react-router';

const StoreSettingsContext = createContext(SETTINGS_DEFAULTS);
export const storeSettingsQuery = { queryKey: ['store-settings'], queryFn: () => getPublicSEO(), staleTime: 30000 };
export function StoreSettingsProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { data } = useQuery(storeSettingsQuery);
  // Hydrate from the exact loader snapshot, not an older persisted browser cache.
  const loaderSettings = router.state.matches.find(match => match.loaderData && typeof match.loaderData === 'object' && 'exchange_rate' in match.loaderData)?.loaderData;
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => { setHydrated(true); }, []);
  const source = hydrated ? data : loaderSettings ?? data;
  const settings = resolveSettings(Object.entries(source ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === 'string').map(([key, value]) => ({ key, value })));
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--brand-font', settings.font_family);
  }, [settings.font_family]);
  return <StoreSettingsContext.Provider value={settings}>{children}</StoreSettingsContext.Provider>;
}
export const useStoreSettings = () => useContext(StoreSettingsContext);