import { View, type ViewProps } from 'react-native';

import { SoftShadow } from '@/constants/theme';
import { useThemeColor } from '@/hooks/use-theme-color';

export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
  elevated?: boolean;
};

export function ThemedView({ style, lightColor, darkColor, elevated, ...otherProps }: ThemedViewProps) {
  const backgroundColor = useThemeColor({ light: lightColor, dark: darkColor }, 'background');

  return (
    <View style={[{ backgroundColor }, elevated && SoftShadow, style]} {...otherProps} />
  );
}
