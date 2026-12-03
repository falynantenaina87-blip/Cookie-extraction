# CookieFlow

Utilitaire léger avec navigateur intégré (Web + Android APK natif) pour capturer, éditer et exporter des cookies de session (`Header HTTP`, `JSON Array`, `Cookie:`, `cURL`, `Netscape .txt`).

## Développement Web local

```bash
npm install
npm run dev
```

L'application démarre sur `http://localhost:3000`.

## Compilation Web & Tests

```bash
npm run lint
npm test
npm run build
npm start
```

## Compilation Android (APK)

Le projet inclut Capacitor et un navigateur WebView Android natif (`NativeBrowserActivity` + `CookieManager` capturant les cookies `HttpOnly`) dans `android/`.

### Build automatique sur GitHub (recommandé)
À chaque `push`, le workflow `.github/workflows/ci.yml` compile automatiquement l'APK et le publie dans **GitHub → Actions → Artifacts → `cookieflow-android-apk`** (`app-debug.apk`).

### Build local (avec Android SDK & Java 21)
```bash
npm run cap:sync
cd android && ./gradlew assembleDebug
```
L'APK généré se trouve dans `android/app/build/outputs/apk/debug/app-debug.apk`.
