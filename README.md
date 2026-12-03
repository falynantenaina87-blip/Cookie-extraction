# CookieFlow

Utilitaire web léger avec navigateur intégré pour capturer, éditer et exporter des cookies de session (`Header HTTP`, `JSON Array`, `Cookie:`, `cURL`, `Netscape .txt`).

## Développement local

```bash
npm install
npm run dev
```

L'application démarre sur `http://localhost:3000`.

## Compilation & Production

```bash
npm run lint
npm test
npm run build
npm start
```

## Build automatique (GitHub Actions)

Le workflow `.github/workflows/ci.yml` exécute automatiquement à chaque `push` / `pull_request` :
- l'installation des dépendances (`npm install`)
- la vérification TypeScript (`npm run lint`)
- les tests unitaires (`npm test`)
- la compilation de production (`npm run build`) et la publication de l'artefact `dist/`.
