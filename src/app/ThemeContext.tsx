import React, { createContext, useContext } from 'react';
import { AppTheme, DARK_THEME } from './theme';

const ThemeContext = createContext<AppTheme>(DARK_THEME);

export const ThemeProvider: React.FC<{ theme: AppTheme; children: React.ReactNode }> = ({
  theme,
  children,
}) => {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
};

export function useTheme(): AppTheme {
  return useContext(ThemeContext);
}
