import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getPublicSEO } from '@/lib/seo.functions';
import { resolveSettings, SETTINGS_DEFAULTS } from '@/lib/store-settings';

const StoreSettingsContext = createContext(SETTINGS_DEFAULTS);
export const storeSettingsQuery = { queryKey: ['store-settings'], queryFn: () => getPublicSEO(), staleTime: 30000 };
export function StoreSettingsProvider({ children }: { children: ReactNode }) {
  const { data } = useQuery(storeSettingsQuery);
  const settings = resolveSettings(Object.entries(data ?? {}).map(([key, value]) => ({ key, value })));
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--brand-primary', settings.primary_color);
    root.style.setProperty('--brand-secondary', settings.secondary_color);
    root.style.setProperty('--brand-accent', settings.accent_color);
    root.style.setProperty('--brand-font', settings.font_family);
  }, [settings.primary_color, settings.secondary_color, settings.accent_color, settings.font_family]);
  return <StoreSettingsContext.Provider value={settings}>{children}</StoreSettingsContext.Provider>;
}
export const useStoreSettings = () => useContext(StoreSettingsContext);