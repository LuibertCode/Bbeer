/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#B3722C';
const tintColorDark = '#E5A855';

export const Colors = {
  light: {
    text: '#241A10',
    background: '#FBF7F1',
    card: '#F4EBDC',
    cardAlt: '#EDE0CB',
    border: '#E5D5B8',
    tint: tintColorLight,
    tintSoft: '#B3722C1F',
    icon: '#8A7357',
    tabIconDefault: '#8A7357',
    tabIconSelected: tintColorLight,
  },
  dark: {
    text: '#F5EADA',
    background: '#161109',
    card: '#231A10',
    cardAlt: '#2E2214',
    border: '#3B2C18',
    tint: tintColorDark,
    tintSoft: '#E5A85529',
    icon: '#BBA98A',
    tabIconDefault: '#BBA98A',
    tabIconSelected: tintColorDark,
  },
};

export const AccentGradient = {
  light: ['#DE9F52', '#A8641F'] as const,
  dark: ['#F2C57E', '#C4832F'] as const,
};

export const Shadow = Platform.select({
  web: {
    boxShadow: '0 6px 16px rgba(30, 20, 6, 0.16)',
  },
  default: {
    shadowColor: '#1A1006',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 4,
  },
}) as object;

export const SoftShadow = Platform.select({
  web: {
    boxShadow: '0 2px 8px rgba(30, 20, 6, 0.10)',
  },
  default: {
    shadowColor: '#1A1006',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
}) as object;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
