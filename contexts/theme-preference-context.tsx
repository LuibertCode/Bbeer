import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, PropsWithChildren, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'bbeer.forceDarkMode';

type ThemePreferenceContextValue = {
  forceDarkMode: boolean;
  setForceDarkMode: (value: boolean) => void;
};

const ThemePreferenceContext = createContext<ThemePreferenceContextValue | undefined>(undefined);

export function ThemePreferenceProvider({ children }: PropsWithChildren) {
  const [forceDarkMode, setForceDarkModeState] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((value) => {
      if (value === 'true') setForceDarkModeState(true);
    });
  }, []);

  const setForceDarkMode = (value: boolean) => {
    setForceDarkModeState(value);
    AsyncStorage.setItem(STORAGE_KEY, value ? 'true' : 'false');
  };

  return (
    <ThemePreferenceContext.Provider value={{ forceDarkMode, setForceDarkMode }}>
      {children}
    </ThemePreferenceContext.Provider>
  );
}

export function useThemePreference() {
  const context = useContext(ThemePreferenceContext);
  if (!context) {
    throw new Error('useThemePreference must be used within a ThemePreferenceProvider');
  }
  return context;
}
