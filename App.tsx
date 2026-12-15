import React from 'react';
import { Appearance, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { AwakenedProvider } from './src/data/repository';
import { AppShell } from './src/app/AppShell';
import { getTheme } from './src/app/theme';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  colorScheme: 'light' | 'dark';
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  private appearanceSub: { remove: () => void } | null = null;

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      colorScheme: Appearance.getColorScheme() === 'light' ? 'light' : 'dark',
    };
  }

  componentDidMount() {
    this.appearanceSub = Appearance.addChangeListener(({ colorScheme }) => {
      this.setState({ colorScheme: colorScheme === 'light' ? 'light' : 'dark' });
    });
  }

  componentWillUnmount() {
    this.appearanceSub?.remove();
  }

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }

  render() {
    if (this.state.hasError) {
      const theme = getTheme(this.state.colorScheme);
      return (
        <SafeAreaView style={[styles.errorContainer, { backgroundColor: theme.background }]}>
          <View
            style={[
              styles.errorCard,
              {
                backgroundColor: theme.surface,
                borderColor: theme.outline,
              },
            ]}
          >
            <Text style={[styles.errorTitle, { color: theme.accent }]}>SYSTEM RECOVERY MODE</Text>
            <Text style={[styles.errorSubtitle, { color: theme.onSurface }]}>
              ระบบตรวจพบข้อผิดพลาดในการแสดงผลและป้องกันไม่ให้แอปปิดตัวเองอัตโนมัติ
            </Text>
            <Text style={[styles.errorDetail, { color: theme.textMuted }]}>
              {this.state.errorMessage}
            </Text>
            <Pressable
              style={({ pressed }) => [
                styles.retryBtn,
                {
                  backgroundColor: pressed ? theme.statePressed : theme.primary,
                  borderColor: theme.outline,
                  borderWidth: 2,
                },
              ]}
              onPress={() => this.setState({ hasError: false, errorMessage: '' })}
            >
              {({ pressed }) => (
                <Text
                  style={[
                    styles.retryBtnText,
                    { color: pressed ? theme.onSurface : theme.onPrimary },
                  ]}
                >
                  โหลดหน้าจอใหม่ (Reload UI)
                </Text>
              )}
            </Pressable>
          </View>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AwakenedProvider>
        <AppShell />
      </AwakenedProvider>
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorCard: {
    width: '100%',
    maxWidth: 380,
    borderWidth: 2,
    borderRadius: 18,
    padding: 22,
    alignItems: 'center',
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  errorSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 12,
    lineHeight: 19,
  },
  errorDetail: {
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 16,
  },
  retryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 10,
  },
  retryBtnText: {
    fontWeight: '900',
    fontSize: 13,
  },
});
