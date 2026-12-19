import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.reka.social',
  appName: 'Reka',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#F4F8FA',
    allowMixedContent: false,
  },
};

export default config;
