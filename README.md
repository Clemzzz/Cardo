<p align="center">
  <img src="public/logo.png" alt="Cardo Logo" width="72" height="72" />
</p>

<h1 align="center">Cardo</h1>

<p align="center">
  <strong>Studio web moderne, open-source et collaboratif de modélisation Merise</strong> <em>(de « cardinalité »)</em>.<br />
  Une alternative fluide à Win'Design pensée pour les projets et SAE en équipe.
</p>

<p align="center">
  Dictionnaire de données · MCD (Merise 1 &amp; 2) · MLD · MPD / SQL multi-SGBD · MCC · MCT · MOT · Cowork temps réel
</p>

---

## Fonctionnalités principales

- **Volet Données complet**
  - **Dictionnaire des données** centralisé et partagé entre toutes les entités et associations.
  - **MCD (Merise 1 & 2)** : entités, associations (binaires, n-aires, réflexives), cardinalités standards ou personnalisées, identification relative, héritages (`∅`, `X`, `T`, `XT`), contraintes inter-associations (`CIF`, `CIM`, `X`, `T`, `XT`, `I`, `E`, `S`) et notes.
  - **MLD automatique** : transformation MCD → MLD respectant les règles Merise (stratégies d'héritage, clés composites, conservation des positions et réglages manuels).
  - **MPD & Studio SQL** : génération DDL pour **PostgreSQL, MySQL/MariaDB, SQLite, Oracle et SQL Server**, ainsi que **rétro-ingénierie SQL → MLD → MCD**.
- **Volet Flux & Traitements**
  - **MCC** (acteurs internes/externes et flux numérotés), **MCT** (événements, synchronisations, opérations, règles d'émission) et **MOT** (postes de travail, périodes, matrice CRUD).
- **Collaboration temps réel (Cowork SAE / équipe)**
  - Édition simultanée sans conflit grâce à **Yjs (CRDT) + WebSocket**.
  - Partage de session en un clic (`?room=...`), avatars des participants, vue active et **curseurs temps réel** sur les diagrammes.
- **Compatibilité Win'Design & Exports**
  - Import de fichiers Win'Design (`.ws`, `.mcd`, `.mlr`) et export expérimental `.ws` / `.mcd` / `.mlr` / `.zip`.
  - Exports `.merise.json`, `.sql`, `.png`, `.svg`, rapport `.md` et dossier imprimable `.html`.
- **Validation temps réel** : panneau de cohérence inter-modèles détectant erreurs et avertissements Merise.

---

## Stack technique

- **Frontend** : React 19, TypeScript, Vite 6, Tailwind CSS 4, React Flow (`@xyflow/react`), Dagre, Zustand, Lucide Icons
- **Collaboration temps réel** : Yjs (CRDT) + serveur WebSocket Node.js (`ws`)
- **Tests** : Vitest (37 tests unitaires couvrant le moteur Merise, le codec Win'Design, le store et la synchro Yjs)

---

## Lancer en local

### Prérequis
- Node.js **≥ 20**

### Installation
```bash
npm install
```

### Mode solo (développement)
```bash
npm run dev
```
L'application est accessible sur `http://localhost:5173`.

### Mode cowork temps réel (local)
Ouvre deux terminaux :
```bash
# Terminal 1 : serveur WebSocket Yjs (port 1234)
npm run collab

# Terminal 2 : interface Vite (proxy /ws -> localhost:1234)
npm run dev
```
Clique sur **Partager** dans la barre supérieure pour créer une session et copier le lien `?room=...`.

### Tests & Build
```bash
npm test
npm run build
```

---

## Déploiement en 1 clic sur Render

Le dépôt inclut un fichier [`render.yaml`](render.yaml) qui déploie l'interface et le serveur WebSocket sur un **seul service Node.js** (compatible plan gratuit, HTTPS + `wss://` natifs, fonctionne sur eduroam) :

1. Pousse ce dépôt sur GitHub.
2. Sur [Render](https://dashboard.render.com), clique sur **New + → Blueprint** et sélectionne le dépôt.
3. Render exécute automatiquement `npm ci --include=dev && npm run build` puis `npm start`.

### Variables d'environnement optionnelles
| Variable | Défaut | Description |
|---|---|---|
| `PORT` | `1234` | Port HTTP/WebSocket du serveur (`server/collab-server.mjs`). |
| `COLLAB_DATA_DIR` | `.collab-data` | Dossier de persistance des snapshots Yjs des salles. |
| `VITE_COLLAB_WS_URL` | Même origine (`/ws`) | À définir uniquement si le front est hébergé séparément du serveur WebSocket. |

---

## Architecture du projet

```text
├── public/                 # Logo et assets statiques
├── server/
│   └── collab-server.mjs   # Serveur Node HTTP (dist/) + WebSocket Yjs (/ws/<roomId>)
├── src/
│   ├── core/               # Moteur Merise pur TypeScript (MCD→MLD, SQL DDL, rétro-ingé, validateur, codec Win'Design)
│   ├── collab/             # Synchronisation CRDT Yjs granulaire
│   ├── store/              # Stores Zustand (projet + collaboration)
│   └── ui/                 # Interface React (vues MCD/MLD/MPD/MCC/MCT/MOT, inspecteur, curseurs live)
├── tests/                  # Suites de tests Vitest
└── render.yaml             # Blueprint de déploiement Render
```
