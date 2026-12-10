import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.palyersaddam.player",
  appName: "PALYER SADDAM",
  webDir: "dist",
  backgroundColor: "#050A10",
  android: {
    allowMixedContent: true,
    backgroundColor: "#050A10",
  },
  server: {
    androidScheme: "https",
    cleartext: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      backgroundColor: "#050A10",
      showSpinner: false,
      androidScaleType: "CENTER_CROP",
    },
    StatusBar: {
      overlaysWebView: false,
      style: "DARK",
      backgroundColor: "#050A10",
    },
  },
};

export default config;
