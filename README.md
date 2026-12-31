# Gitify

Application AdonisJS 7 avec Inertia et Vue 3 pour découvrir des projets open source et préparer ses premières contributions. Un seul serveur, un seul paquet et une seule configuration d'environnement.

## Démarrage

Prérequis : Bun 1.5+ et PostgreSQL.

```bash
bun install
cp .env.example .env
bun ace generate:key
# Renseigner PostgreSQL et les identifiants OAuth GitHub dans .env.
bun ace migration:run
bun dev
```

Ouvrir http://localhost:3333. Vite sert les ressources de développement sur le port 5173.

```bash
bun lint
bun fmt:check
bun run build
bun typecheck
bun run test
```

La compilation génère les déclarations utilisées pour vérifier les types Vue. Exécuter `build` avant `typecheck` sur une installation neuve. Les tests utilisent la base configurée : choisir une base dédiée avec `DB_DATABASE=gitify_test` et y exécuter les migrations.

Voir [le guide de démarrage](docs/getting-started.md) et [l'architecture](docs/architecture/stack.md).
