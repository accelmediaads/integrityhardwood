import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.integrityhardwood.estimator',
  appName: 'HW Estimator',
  webDir: 'dist',
  // Paint the native WebView dark so keyboard/orientation resizes never flash grey.
  backgroundColor: '#1a1612',
  android: {
    allowMixedContent: true,
    // Android 15+ forces edge-to-edge; without margin adjustment the keyboard
    // leaves a grey unrendered strip over the app (capacitor#8166).
    adjustMarginsForEdgeToEdge: 'auto',
  },
  plugins: {
    Keyboard: {
      // 'body' mode left the app blank above the keyboard on the Galaxy S9;
      // let the plugin drive a native view resize instead.
      resize: 'native',
      resizeOnFullScreen: true,
    },
  },
  server: {
    androidScheme: 'https',
  },
}

export default config
