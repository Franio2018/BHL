import type { CapacitorConfig } from '@capacitor/cli';

// W-K7: węzeł to zwykłe HTTP w sieci lokalnej (http://<IP>:5080). WebView ładuje UI z http://localhost,
// żeby `fetch` do węzła nie był blokowany jako mieszana treść. Ruch jawny dopuszcza
// android/app/src/main/res/xml/network_security_config.xml.
const config: CapacitorConfig = {
  appId: 'pl.jjboss.iskra',
  appName: 'ISKRA',
  webDir: 'dist',
  server: {
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
