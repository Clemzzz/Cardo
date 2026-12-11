# Merise Studio — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construire **Merise Studio**, une application web locale moderne (équivalent open-source de Win'Design) couvrant l'ensemble de la méthode Merise : Dictionnaire des données, MCD (Merise 1 & 2), MLD, MPD/SQL (5 SGBD + rétro-ingénierie), MCC (Flux), MCT, MOT et validation de cohérence inter-modèles.

**Architecture:** Séparation stricte entre un moteur métier Merise pur en TypeScript (`src/core/`, zéro dépendance DOM/React, couvert par tests Vitest) et une SPA interactive React + Vite + Tailwind CSS + React Flow (`src/ui/`), reliés par un store réactif unique (`src/store/useProjectStore.ts`) avec historique Undo/Redo et auto-sauvegarde `localStorage`.

**Tech Stack:** TypeScript 5, React 19, Vite 6, Tailwind CSS 4, `@xyflow/react` (React Flow v12), `dagre` (auto-layout), `zustand` (store + Undo/Redo), `lucide-react` (icônes), `html-to-image` (export PNG/SVG), `vitest` (tests unitaires).

**Spec:** [docs/superpowers/specs/2026-12-11-merise-studio-design.md](../specs/2026-12-11-merise-studio-design.md)

## Global Constraints

- Application 100 % côté client (SPA locale via Node 26 + npm, aucun serveur backend).
- Séparation stricte `src/core/` (TS pur, sans React/DOM) et `src/ui/` (React + React Flow).
- Interface et messages de validation entièrement en français (terminologie Merise officielle).
- Document projet versionné `schemaVersion: 1` sérialisable en `.merise.json` avec auto-sauvegarde `localStorage` et historique Undo/Redo.
- 5 dialectes SQL supportés : `postgresql`, `mysql`, `sqlite`, `oracle`, `sqlserver`.
- Synchronisation MCD → MLD explicite (bouton + badge `isStale`), préservant `MldTableOverride` (positions, index manuels, `ON DELETE`/`ON UPDATE`, options MPD, tables manuelles).
- Héritage simple multi-niveaux (`A → B → C`) supporté ; héritage multiple bloqué par le validateur.
- `CIF` sur n-aire génère `UNIQUE` en SQL ; `CIM`/`X`/`T`/`XT`/`I`/`E` sont validés dans le MCD et documentés en commentaires SQL.

## Review Focus

1. **Clés étrangères cycliques ou réflexives dans `mldToSql`** (ex. `employe.id_manager → employe.id` ou cycle `A ↔ B`) : ne doit jamais boucler à l'infini ni générer de référence avant création ; les FK brisant un cycle doivent être émises en `ALTER TABLE ... ADD CONSTRAINT FOREIGN KEY` en fin de script. *(Testé en Task 3)*
2. **Suppression d'une entité MCD référencée par le MOT (`crudLinks`), un héritage ou des liens** : ne doit faire planter ni le transformateur MCD → MLD, ni le validateur, ni la vue MOT ; les références cassées sont nettoyées ou remontées proprement en diagnostic. *(Testé en Task 5 & Task 6)*
3. **Script SQL DDL imparfait lors de la rétro-ingénierie** (commentaires `--` et `/* */`, guillemets `` ` `` / `"` / `[]`, `CREATE TABLE IF NOT EXISTS`, PK composite en fin de table, `ALTER TABLE ADD CONSTRAINT`) : `sqlToMld` doit parser sans planter et retourner des avertissements structurés pour les instructions ignorées. *(Testé en Task 4)*
4. **Héritage multi-niveaux (`A → B → C`) et héritage multiple / cyclique** : `mcdToMld` doit résoudre l'héritage simple multi-niveaux en ordre topologique sans dupliquer les colonnes PK, et `validator` doit signaler cycles et héritages multiples. *(Testé en Task 2 & Task 5)*
5. **Fichier `.merise.json` ou `localStorage` corrompu / mauvaise `schemaVersion`** : `parseProjectJson` doit échouer proprement avec un message d'erreur français exploitable et ne jamais provoquer d'écran blanc. *(Testé en Task 1 & Task 6)*

---

## File Structure

- `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/index.css`, `src/main.tsx` — Configuration projet et point d'entrée.
- `src/core/types.ts` — Modèle de données complet `MeriseProject` (Dictionnaire, MCD, MLD, MPD, MCC, MCT, MOT, Diagnostics).
- `src/core/persistence.ts` — Sérialisation/désérialisation validée `.merise.json`, création de projet vide.
- `src/core/sampleProject.ts` — Projet d'exemple complet *« Gestion de Commandes »* couvrant les 7 vues.
- `src/core/mcdToMld.ts` — Moteur de transformation MCD (Merise 1 & 2) → MLD avec préservation `MldTableOverride`.
- `src/core/mldToSql.ts` — Générateur SQL DDL pour 5 SGBD avec tri topologique et commentaires Merise 2.
- `src/core/sqlToMld.ts` — Parseur SQL DDL → `MldModel` + avertissements.
- `src/core/mldToMcd.ts` — Inférence `MldModel` → `McdModel` + déduplication dictionnaire.
- `src/core/validator.ts` — Validateur de cohérence inter-modèles (Dictionnaire, MCD, MLD, MCC, MCT, MOT).
- `src/core/mctToMot.ts` — Initialisation de tâches MOT à partir des opérations MCT.
- `src/core/reportExporter.ts` — Export du dossier d'analyse Merise en Markdown et HTML imprimable.
- `src/store/useProjectStore.ts` — Store Zustand avec Undo/Redo, auto-sauvegarde `localStorage`, actions CRUD et état UI (vue active, sélection, thème).
- `src/ui/utils/layout.ts` — Auto-layout Dagre pour MCD, MLD, MCC et MCT.
- `src/ui/utils/canvasExport.ts` — Export SVG / PNG du canevas actif et téléchargement de fichiers.
- `src/ui/layout/TopBar.tsx`, `Sidebar.tsx`, `Inspector.tsx`, `DiagnosticsPanel.tsx` — Châssis IDE du studio.
- `src/ui/components/ExportMenu.tsx`, `SqlImportModal.tsx` — Menus d'export et modale d'import SQL.
- `src/ui/views/DictionaryView.tsx` — Éditeur tabulaire du dictionnaire des données.
- `src/ui/views/McdView.tsx` + `src/ui/canvas/mcdNodes.tsx` — Canevas MCD React Flow (entités, associations, cardinalités, héritages, contraintes, notes).
- `src/ui/views/MldView.tsx` + `src/ui/canvas/mldNodes.tsx` — Canevas MLD React Flow (tables PK/FK/UQ/NN et liens FK).
- `src/ui/views/MpdView.tsx` — Studio MPD / SQL (dialecte, options, aperçu DDL, copie/téléchargement, import).
- `src/ui/views/MccView.tsx` + `src/ui/canvas/mccNodes.tsx` — Canevas MCC (acteurs internes/externes, flux numérotés).
- `src/ui/views/MctView.tsx` + `src/ui/canvas/mctNodes.tsx` — Canevas MCT (événements, synchronisations, opérations, règles d'émission).
- `src/ui/views/MotView.tsx` — Matrice MOT à couloirs (Période × Postes × Mode) + matrice CRUD.
- `src/App.tsx` — Assemblage complet du studio et raccourcis clavier.

---

### Task 1: Project Scaffolding, Core Types, Persistence & Sample Project

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/index.css`, `src/main.tsx`
- Create: `src/core/types.ts`
- Create: `src/core/persistence.ts`
- Create: `src/core/sampleProject.ts`
- Test: `tests/core/persistence.test.ts`

**Interfaces:**
- Consumes: none
- Produces:
  - `src/core/types.ts`: all domain types (`MeriseProject`, `LogicalType`, `DataDictionaryEntry`, `McdModel`, `McdEntity`, `McdAssociation`, `McdLink`, `McdInheritance`, `McdConstraint`, `McdNote`, `MldModel`, `MldTable`, `MldColumn`, `MldIndex`, `MldTableOverride`, `MpdModel`, `SqlDialect`, `MccModel`, `MctModel`, `MotModel`, `ValidationDiagnostic`)
  - `src/core/persistence.ts`: `createEmptyProject(name?: string): MeriseProject`, `serializeProject(project: MeriseProject): string`, `parseProjectJson(raw: string): { ok: true; project: MeriseProject } | { ok: false; error: string }`
  - `src/core/sampleProject.ts`: `createSampleProject(): MeriseProject`

- [ ] **Step 1: Initialize Git repo & scaffold Vite + React + TypeScript + Tailwind + Vitest project**

Initialize `git init`, create `package.json` with `react`, `react-dom`, `@xyflow/react`, `dagre`, `@types/dagre`, `zustand`, `lucide-react`, `html-to-image`, `tailwindcss`, `@tailwindcss/vite`, `vite`, `vitest`, `typescript`, `@types/react`, `@types/react-dom`, and run `npm install`.

- [ ] **Step 2: Create `src/core/types.ts` with all spec types**

Define every interface from Section 5.1 of the spec, including `McdAttributeRef` (`{ dictionaryId: string; isIdentifier: boolean; nullableOverride?: boolean }`), `MldTableOverride` (`{ position?: Position; indexes?: MldIndex[]; fkActions?: Record<string, { onDelete?: FkAction; onUpdate?: FkAction }> }`), and `ValidationDiagnostic`.

- [ ] **Step 3: Write the failing test in `tests/core/persistence.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { createEmptyProject, serializeProject, parseProjectJson } from '../../src/core/persistence';
import { createSampleProject } from '../../src/core/sampleProject';

describe('persistence & sampleProject', () => {
  it('round-trips a sample project through JSON serialization', () => {
    const sample = createSampleProject();
    expect(sample.schemaVersion).toBe(1);
    expect(sample.dictionary.length).toBeGreaterThan(5);
    expect(sample.mcd.entities.length).toBeGreaterThanOrEqual(4);
    expect(sample.mcd.inheritances.length).toBeGreaterThanOrEqual(1);
    expect(sample.mcc.actors.length).toBeGreaterThanOrEqual(2);
    expect(sample.mct.operations.length).toBeGreaterThanOrEqual(1);
    expect(sample.mot.tasks.length).toBeGreaterThanOrEqual(1);

    const parsed = parseProjectJson(serializeProject(sample));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.project.metadata.name).toBe(sample.metadata.name);
  });

  it('rejects malformed JSON and unsupported schemaVersion cleanly in French', () => {
    const badJson = parseProjectJson('{not-json');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.error).toMatch(/JSON/i);

    const badVersion = parseProjectJson(JSON.stringify({ ...createEmptyProject(), schemaVersion: 99 }));
    expect(badVersion.ok).toBe(false);
    if (!badVersion.ok) expect(badVersion.error).toMatch(/version/i);
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run tests/core/persistence.test.ts`
Expected: FAIL (modules not found)

- [ ] **Step 5: Implement `src/core/persistence.ts` and `src/core/sampleProject.ts`**

Implement `createEmptyProject`, `serializeProject`, `parseProjectJson` (validating `schemaVersion === 1` and presence of `metadata`, `dictionary`, `mcd`, `mld`, `mpd`, `mcc`, `mct`, `mot`), and `createSampleProject` (*« Gestion de Commandes »* with Client + héritage ClientParticulier/ClientEntreprise, Commande, Produit, association porteuse Contenir, MCC, MCT, MOT avec matrice CRUD).

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run tests/core/persistence.test.ts`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: scaffold Merise Studio with core types, persistence and sample project"
```

---

### Task 2: MCD → MLD Transformation Engine (Merise 1 & 2)

**Files:**
- Create: `src/core/mcdToMld.ts`
- Test: `tests/core/mcdToMld.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts` (`DataDictionaryEntry`, `McdModel`, `MldModel`, `MldTable`, `MldTableOverride`)
- Produces:
  - `transformMcdToMld(mcd: McdModel, dictionary: DataDictionaryEntry[], previousMld?: MldModel): MldModel`

- [ ] **Step 1: Write the failing tests in `tests/core/mcdToMld.test.ts`**

Test cases:
- `transforms binary 1,1-0,n association by migrating FK (NOT NULL) and association attributes to the 1,1 side`
- `transforms binary 0,1-0,n association with nullable FK`
- `transforms binary 1,1-0,1 association with UNIQUE FK on 1,1 side`
- `transforms n-n, n-ary, and reflexive n-n associations into associative tables with role-prefixed composite PKs`
- `integrates migrated FK into composite PK when link has isRelativeIdentifier: true`
- `handles multi-level inheritance (A -> B -> C) with table-per-class, table-per-subclass, and single-table strategies without duplicating PK columns`
- `adds UNIQUE constraint on determining FKs for CIF constraint on n-ary association`
- `preserves visual positions, custom indexes, FK ON DELETE/ON UPDATE actions, and manual tables from previousMld`

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/mcdToMld.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `transformMcdToMld` in `src/core/mcdToMld.ts`**

Resolve inheritance topologically (`A → B → C`), map entities to tables, apply binary/n-ary/reflexive/relative-id association rules, apply `CIF` unique constraints, and merge `previousMld.manualOverrides` + `sourceKind === 'manual'` tables while setting `isStale: false` and `lastGeneratedAt`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/mcdToMld.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/mcdToMld.ts tests/core/mcdToMld.test.ts
git commit -m "feat: implement Merise 1 & 2 MCD to MLD transformation engine"
```

---

### Task 3: MLD → SQL DDL Generator (5 DBMS Dialects)

**Files:**
- Create: `src/core/mldToSql.ts`
- Test: `tests/core/mldToSql.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts` (`MldModel`, `MpdModel`, `McdConstraint`, `LogicalType`, `SqlDialect`)
- Produces:
  - `mapLogicalTypeToSql(type: LogicalType, dialect: SqlDialect, length?: number, precision?: number): string`
  - `generateSqlDdl(mld: MldModel, mpd: MpdModel, constraints?: McdConstraint[]): string`

- [ ] **Step 1: Write the failing tests in `tests/core/mldToSql.test.ts`**

Test cases:
- `maps all LogicalType values across postgresql, mysql, sqlite, oracle, and sqlserver`
- `orders CREATE TABLE statements topologically so referenced tables appear before referencing tables`
- `breaks reflexive and mutual FK cycles by deferring cycle-breaking FKs to ALTER TABLE ... ADD CONSTRAINT FOREIGN KEY`
- `applies namingConvention (snake_case, camelCase, UPPER_CASE), quoteIdentifiers, includeDropStatements, and ON DELETE/ON UPDATE actions`
- `emits SQL documentation comments for Merise 2 constraints (CIM, X, T, XT, I, E)`

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/mldToSql.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `mapLogicalTypeToSql` and `generateSqlDdl` in `src/core/mldToSql.ts`**

Implement dialect type tables, identifier formatting/quoting per dialect (`"`, `` ` ``, `[]`), Kahn topological sort with cycle deferral to `ALTER TABLE`, `CREATE INDEX` statements, and Merise 2 constraint SQL comments.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/mldToSql.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/mldToSql.ts tests/core/mldToSql.test.ts
git commit -m "feat: implement multi-dialect SQL DDL generator with cycle-safe ordering"
```

---

### Task 4: SQL Reverse Engineering (`sqlToMld` & `mldToMcd`)

**Files:**
- Create: `src/core/sqlToMld.ts`
- Create: `src/core/mldToMcd.ts`
- Test: `tests/core/sqlReverse.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts` (`MldModel`, `McdModel`, `DataDictionaryEntry`)
- Produces:
  - `parseSqlToMld(sql: string): { mld: MldModel; warnings: string[] }`
  - `inferMcdFromMld(mld: MldModel): { mcd: McdModel; dictionary: DataDictionaryEntry[] }`

- [ ] **Step 1: Write the failing tests in `tests/core/sqlReverse.test.ts`**

Test cases:
- `parses CREATE TABLE with comments (-- and /* */), quoted identifiers (\`, ", []), IF NOT EXISTS, inline & table-level PK/FK/UNIQUE, and ALTER TABLE ADD CONSTRAINT`
- `returns non-fatal warnings for unsupported SQL statements without throwing`
- `infers associative table (PK = union of >=2 FKs, unreferenced) as n-n MCD association`
- `infers 1,1 vs 0,1 and UNIQUE cardinalities and relative identification when FK is part of entity composite PK`
- `deduplicates identical (code, logicalType, length) columns into shared DataDictionaryEntry records`

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/sqlReverse.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `parseSqlToMld` and `inferMcdFromMld`**

Strip SQL comments safely (respecting string literals), tokenize `CREATE TABLE` and `ALTER TABLE ... ADD CONSTRAINT` blocks, map physical types back to `LogicalType`, and infer entities/associations/links with grid default positions.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/sqlReverse.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/sqlToMld.ts src/core/mldToMcd.ts tests/core/sqlReverse.test.ts
git commit -m "feat: implement SQL DDL reverse engineering to MLD and MCD"
```

---

### Task 5: Cross-Model Coherence Validator & MCT → MOT Helper

**Files:**
- Create: `src/core/validator.ts`
- Create: `src/core/mctToMot.ts`
- Test: `tests/core/validator.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts` (`MeriseProject`, `ValidationDiagnostic`, `MctModel`, `MotModel`)
- Produces:
  - `validateProject(project: MeriseProject): ValidationDiagnostic[]`
  - `importMctOperationsIntoMot(mct: MctModel, mot: MotModel): MotModel`

- [ ] **Step 1: Write the failing tests in `tests/core/validator.test.ts`**

Test cases:
- `returns zero errors on createSampleProject()`
- `detects duplicate dictionary codes and unused dictionary entries`
- `detects MCD entity without identifier, association with <2 links, invalid cardinality, relative id on non-1,1 link, inheritance cycle, multiple inheritance, and table-per-subclass on non-total inheritance`
- `detects MLD table without PK and broken FK reference`
- `detects MCC isolated actor / self-loop, MCT operation without emission rule / sync with <2 inputs / orphan event`
- `detects MOT task missing workstation or pointing to deleted MCD entity in crudLinks or deleted MCT operation`
- `importMctOperationsIntoMot creates editable MOT tasks linked via linkedMctOperationId without duplicating already-imported operations`

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/validator.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `validateProject` and `importMctOperationsIntoMot`**

All diagnostic messages in clear French with accurate `severity`, `model`, `targetId`, and `code`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/validator.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/validator.ts src/core/mctToMot.ts tests/core/validator.test.ts
git commit -m "feat: add cross-model Merise coherence validator and MCT to MOT importer"
```

---

### Task 6: Zustand Store (Undo/Redo, Autosave) & Report Exporter

**Files:**
- Create: `src/core/reportExporter.ts`
- Create: `src/store/useProjectStore.ts`
- Test: `tests/store/useProjectStore.test.ts`

**Interfaces:**
- Consumes: `src/core/*`
- Produces:
  - `src/core/reportExporter.ts`: `exportProjectMarkdown(project: MeriseProject): string`, `exportProjectHtml(project: MeriseProject): string`
  - `src/store/useProjectStore.ts`: `useProjectStore` (Zustand store exposing `project`, `activeView`, `selectedItem`, `theme`, `canUndo`, `canRedo`, `undo()`, `redo()`, `loadProject()`, `resetToSample()`, `resetToEmpty()`, `syncMldFromMcd()`, `importSql(sql, mode)`, `importMctToMot()`, and CRUD mutations for Dictionary, MCD, MLD, MPD, MCC, MCT, MOT; marks `mld.isStale = true` on MCD/Dictionary mutations; cleans up or preserves safe state on entity deletion)

- [ ] **Step 1: Write the failing tests in `tests/store/useProjectStore.test.ts`**

Test cases:
- `supports undo and redo across MCD mutations and marks mld.isStale = true until syncMldFromMcd() is called`
- `deleting an MCD entity cleans up its MCD links/inheritances without crashing validateProject or syncMldFromMcd`
- `importSql('...', 'replace-data') replaces dictionary/MCD/MLD while preserving MCC/MCT/MOT`
- `exportProjectMarkdown and exportProjectHtml include Dictionary, MCD, MLD, SQL, MCC, MCT, and MOT sections`

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/store/useProjectStore.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/core/reportExporter.ts` and `src/store/useProjectStore.ts`**

Keep a bounded Undo/Redo stack (max 50 snapshots) and debounced/safe `localStorage` persistence under key `merise-studio:project:v1` (falling back to `createSampleProject()` if corrupted).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/store/useProjectStore.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/reportExporter.ts src/store/useProjectStore.ts tests/store/useProjectStore.test.ts
git commit -m "feat: add Zustand project store with undo/redo, autosave and report exporter"
```

---

### Task 7: Studio Shell, Navigation, Inspector, Diagnostics & Data Dictionary View

**Files:**
- Create: `src/ui/utils/canvasExport.ts`
- Create: `src/ui/layout/TopBar.tsx`
- Create: `src/ui/layout/Sidebar.tsx`
- Create: `src/ui/layout/Inspector.tsx`
- Create: `src/ui/layout/DiagnosticsPanel.tsx`
- Create: `src/ui/components/ExportMenu.tsx`
- Create: `src/ui/components/SqlImportModal.tsx`
- Create: `src/ui/views/DictionaryView.tsx`
- Modify: `src/App.tsx`, `src/index.css`, `index.html`

**Interfaces:**
- Consumes: `src/store/useProjectStore.ts`, `src/core/validator.ts`, `src/core/persistence.ts`, `src/core/reportExporter.ts`, `src/core/mldToSql.ts`
- Produces: Complete studio chrome (TopBar with 7 tabs, Project menu, Undo/Redo, Export menu, Theme toggle; Left Sidebar with explorer tree & palette; Right context-sensitive Inspector; collapsible Bottom Diagnostics panel with click-to-focus; full CRUD `DictionaryView`; `SqlImportModal`).

- [ ] **Step 1: Implement `src/ui/utils/canvasExport.ts` and studio layout components**

Build `TopBar`, `Sidebar`, `Inspector` (context editors for Entity, Association, Link, Inheritance, Constraint, Note, MLD Table, MCC Actor/Flow, MCT Event/Sync/Operation, MOT Task), `DiagnosticsPanel`, `ExportMenu`, `SqlImportModal`, and `DictionaryView` (search, add/edit/delete dictionary entries, usage counter in MCD).

- [ ] **Step 2: Wire `src/App.tsx` with keyboard shortcuts (`Ctrl+Z`, `Ctrl+Y`, `Ctrl+S`) and dark/light theme**

- [ ] **Step 3: Verify TypeScript compilation and production build**

Run: `npm run build`
Expected: PASS (zero TypeScript or Vite build errors)

- [ ] **Step 4: Commit**

```bash
git add src/ index.html
git commit -m "feat: build Merise Studio IDE shell, inspector, diagnostics and dictionary view"
```

---

### Task 8: Interactive MCD & MLD Canvases (React Flow + Auto-Layout + SVG/PNG Export)

**Files:**
- Create: `src/ui/utils/layout.ts`
- Create: `src/ui/canvas/mcdNodes.tsx`
- Create: `src/ui/canvas/mldNodes.tsx`
- Create: `src/ui/views/McdView.tsx`
- Create: `src/ui/views/MldView.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `src/store/useProjectStore.ts`, `@xyflow/react`, `dagre`, `src/ui/utils/canvasExport.ts`
- Produces:
  - `src/ui/utils/layout.ts`: `computeAutoLayout(nodes, edges, direction?: 'LR' | 'TB'): Record<string, Position>`
  - `McdView`: authentic Merise 1 & 2 canvas (entity boxes with underlined PKs, oval associations, interactive edge creation between entities & associations with cardinality labels and relative-id underline, inheritance triangles with `X/T/XT`, constraint circles `CIF/CIM/X/T/XT/I/E`, notes, inline quick-add toolbar, auto-layout button).
  - `MldView`: relational tables with `PK/FK/UQ/NN` badges, FK arrows, **« Générer / Synchroniser le MLD »** button with `isStale` badge, manual table creation, auto-layout.

- [ ] **Step 1: Implement `src/ui/utils/layout.ts`, `mcdNodes.tsx`, and `McdView.tsx`**
- [ ] **Step 2: Implement `mldNodes.tsx` and `MldView.tsx`**
- [ ] **Step 3: Connect `McdView` and `MldView` in `src/App.tsx` and support SVG/PNG export of active canvas**
- [ ] **Step 4: Verify TypeScript compilation and Vite build**

Run: `npm run build`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/ui/ src/App.tsx
git commit -m "feat: implement interactive React Flow MCD (Merise 1 & 2) and MLD views"
```

---

### Task 9: MPD / SQL Studio View

**Files:**
- Create: `src/ui/views/MpdView.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `src/store/useProjectStore.ts`, `src/core/mldToSql.ts`, `src/ui/components/SqlImportModal.tsx`
- Produces: `MpdView` (split pane: left = DBMS dialect selector for 5 SGBD, DDL generation options, per-table physical options like engine/tablespace/custom suffix; right = live generated SQL DDL preview with copy & download `.sql` buttons + **« Importer un script SQL (Rétro-ingénierie) »** trigger).

- [ ] **Step 1: Implement `src/ui/views/MpdView.tsx` and connect in `src/App.tsx`**
- [ ] **Step 2: Verify build**

Run: `npm run build`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/ui/views/MpdView.tsx src/App.tsx
git commit -m "feat: implement MPD and multi-DBMS SQL Studio view"
```

---

### Task 10: Flows & Processes Views (MCC, MCT, MOT Swimlane & CRUD Matrix) + Full Verification

**Files:**
- Create: `src/ui/canvas/mccNodes.tsx`
- Create: `src/ui/views/MccView.tsx`
- Create: `src/ui/canvas/mctNodes.tsx`
- Create: `src/ui/views/MctView.tsx`
- Create: `src/ui/views/MotView.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `src/store/useProjectStore.ts`, `src/ui/utils/layout.ts`, `@xyflow/react`
- Produces:
  - `MccView`: internal (solid rectangle), external (dashed rectangle), and domain actors + numbered directed flows.
  - `MctView`: oval events, synchronization gates (`ET / OU / custom`), structured operation boxes (header + actions + emission rules), directed links.
  - `MotView`: interactive swimlane table (Période × Postes de travail × Mode `Manuel | Automatisé | Temps réel | Différé`), **« Importer depuis le MCT »** button, inline add/edit tasks, and interactive **Matrice CRUD** (Tâches MOT × Entités MCD).

- [ ] **Step 1: Implement `mccNodes.tsx` and `MccView.tsx`**
- [ ] **Step 2: Implement `mctNodes.tsx` and `MctView.tsx`**
- [ ] **Step 3: Implement `MotView.tsx` (swimlane grid + CRUD matrix)**
- [ ] **Step 4: Wire all 3 views into `src/App.tsx`**
- [ ] **Step 5: Run full unit test suite and production build**

Run: `npx vitest run` and `npm run build`
Expected: ALL unit tests PASS and production build succeeds with 0 errors.

- [ ] **Step 6: Verify the running app in the browser**

Start Vite dev server, verify all 7 tabs (`Dictionnaire`, `MCD`, `MLD`, `MPD / SQL`, `MCC`, `MCT`, `MOT`), test MCD → MLD sync, SQL dialect switching, SQL reverse engineering, and diagnostics panel with zero console errors.

- [ ] **Step 7: Commit**

```bash
git add src/
git commit -m "feat: implement MCC, MCT, and MOT views completing Merise Studio v1"
```
