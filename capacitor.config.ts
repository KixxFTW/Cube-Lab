import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.cubelab.app",
  appName: "Cube Lab",
  webDir: "out",
  android: {
    allowMixedContent: false,
  },
  plugins: {
    Camera: {
      permissions: ["camera"],
    },
  },
};

export default config;
