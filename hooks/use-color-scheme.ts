import { useColorScheme as useRNColorScheme } from 'react-native';

import { useThemePreference } from '@/contexts/theme-preference-context';

export function useColorScheme() {
  const { forceDarkMode } = useThemePreference();
  const systemScheme = useRNColorScheme();
  return forceDarkMode ? 'dark' : systemScheme;
}
