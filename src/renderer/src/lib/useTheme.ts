import { useEffect } from 'react';
import { useSettings } from '../stores/settings';

/** Applies the chosen theme to <html>, following Windows when the choice is "system". */
export function useTheme() {
  const preference = useSettings((state) => state.settings.theme);
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = preference === 'dark' || (preference === 'system' && query.matches);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [preference]);

  const accent = useSettings((state) => state.settings.accentColor);
  useEffect(() => {
    document.documentElement.dataset['accent'] = accent;
  }, [accent]);
}
