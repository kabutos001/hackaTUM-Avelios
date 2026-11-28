import type { CapacitorConfig } from '@capacitor/cli';

// The iOS app wraps the production Vite build (dist/). It has no dev proxy, so build it
// with VITE_API_URL pointing at a reachable backend (see docs/ios.md).
const config: CapacitorConfig = {
  appId: 'com.avelios.vip',
  appName: 'VIP',
  webDir: 'dist',
  backgroundColor: '#060e2b',
  ios: {
    contentInset: 'never',
  },
};

export default config;
