# Merise Studio — Document de conception (Clone moderne de Win'Design)

**Date** : 2026-12-11  
**Statut** : En attente de validation  
**Répertoire projet** : `c:\Users\cleme\Documents\projets\REAWindesign`

---

## 1. Intention et pourquoi

Créer un **équivalent moderne, local et open-source de Win'Design (Cecima)** permettant de réaliser une modélisation **Merise complète** (volet Données + volet Flux et Traitements) dans une interface fluide et contemporaine, sans les contraintes d'installation, de licence ou d'ergonomie datée de Win'Design.

Le projet repart de zéro (aucun binaire Win'Design ni fichier existant utilisé).

---

## 2. Objectifs, hors-périmètre et anti-objectifs

### Objectifs (v1)
1. **Volet Données complet** :
   - **Dictionnaire des données** centralisé et partagé (attributs, types logiques, tailles, domaines, contraintes, descriptions).
   - **MCD** (Modèle Conceptuel de Données) avec support **Merise 1 & Merise 2** : entités, associations (binaires, n-aires, réflexives), cardinalités (`0,1`, `1,1`, `0,n`, `1,n` ou personnalisées), identification relative, héritage/spécialisation (`∅`, `X`, `T`, `XT`), contraintes inter-associations (`CIF`, `CIM`, `X`, `T`, `XT`, `I`, `E`).
   - **MLD** (Modèle Logique de Données) généré automatiquement depuis le MCD selon les règles Merise standards, avec choix de stratégie d'héritage et suivi des personnalisations manuelles.
   - **MPD & SQL** : génération de scripts SQL (DDL) pour **PostgreSQL, MySQL/MariaDB, SQLite, Oracle et SQL Server**, ainsi que **rétro-ingénierie SQL → MLD → MCD** à partir d'un script DDL.
2. **Volet Flux et Traitements complet** :
   - **MCC (Modèle de Flux)** : acteurs internes/externes, domaines et flux d'information numérotés.
   - **MCT (Modèle Conceptuel des Traitements)** : événements déclencheurs, synchronisations (`ET`, `OU`, expression booléenne), opérations, règles d'émission et événements résultats.
   - **MOT (Modèle Organisationnel des Traitements)** : découpage du MCT par postes de travail, périodes/chronologie et mode d'exécution (manuel, automatisé, temps réel, différé), avec lien optionnel CRUD vers les entités du MCD.
3. **Cohérence inter-modèles** : moteur de validation temps réel détectant les erreurs et avertissements Merise sur l'ensemble du projet.
4. **Persistance et exports** : sauvegarde/ouverture locale en `.merise.json`, auto-sauvegarde navigateur (`localStorage`), exports **SQL**, **SVG**, **PNG**, **JSON** et **rapport de documentation Markdown/HTML**.

### Hors-périmètre (v1)
- Collaboration temps réel multi-utilisateurs et serveur backend/cloud.
- Connexion directe à un SGBD vivant (JDBC/ODBC) : les échanges SQL se font par import/export de scripts DDL.
- Autres notations (UML, BPMN, SysML, MOD détaillé).
- Import/export du format binaire propriétaire `.MCD` de Win'Design (envisageable ultérieurement si des spécifications/échantillons sont fournis).
- Empaquetage desktop natif Electron (prévu comme extension future possible sans réécriture grâce au découplage).

### Anti-objectifs
- Un simple outil de dessin de boîtes sans sémantique Merise ni règles de transformation fiables.
- Une transformation MCD → MLD approximative ou qui écrase silencieusement les réglages de l'utilisateur.
- Une interface encombrée de fenêtres modales imbriquées (syndrome Win95).
- La perte de travail au rechargement de la page.

---

## 3. Contraintes techniques

- **100 % côté client** : SPA locale exécutable immédiatement via Node.js (v26 installé) + npm, sans serveur backend requis.
- **Séparation stricte moteur / interface** :
  - `src/core/` : moteur Merise pur en TypeScript sans aucune dépendance React/DOM, entièrement testable unitairement (Vitest).
  - `src/ui/` : interface React + TypeScript + Vite + React Flow.
- **Interface en français** : toute la terminologie respecte la norme Merise française (Entité, Association, Cardinalité, Identifiant, Héritage, CIF, Acteur, Flux, Événement, Synchronisation, Opération, Règle d'émission, Poste de travail).
- **Undo / Redo** : historique des actions sur l'état du projet.

---

## 4. Approches étudiées

Trois architectures ont été évaluées :

| Approche | Principe | Compromis | Décision |
|---|---|---|---|
| **A — SPA Web locale (React + TypeScript + Vite + React Flow)** | Moteur Merise pur en TS + éditeur visuel web local, sauvegarde `.merise.json`, empaquetable plus tard en Electron. | Passe par le navigateur (dialogues fichiers web). Meilleur écosystème pour un éditeur de diagrammes fluide, démarrage immédiat avec Node déjà présent. | **Retenue par l'utilisateur** |
| **B — Desktop Electron dès le départ** | Même stack encapsulée dans Electron dès le jour 1. | Plus lourd (processus main/IPC/packaging) alors qu'il peut être ajouté au-dessus de l'Approche A ultérieurement. | Écartée |
| **C — Desktop JavaFX (Java 25)** | Logiciel natif JavaFX (esprit JMerise). | Beaucoup plus verbeux pour un éditeur de graphes moderne (zoom fluide, routage, exports, thème). | Écartée |

---

## 5. Conception détaillée

> **Note** : Le périmètre Merise complet et l'Approche A sont des décisions de l'utilisateur. Les détails d'architecture interne, de structure de données, de règles de transformation et d'ergonomie ci-dessous sont proposés par défaut et restent ajustables avant l'implémentation.

### 5.1 Modèle de données unifié (`MeriseProject`)

Un projet est représenté par un document JSON versionné (`schemaVersion: 1`) stocké dans un store réactif unique (avec historique Undo/Redo) :

```ts
interface MeriseProject {
  schemaVersion: 1;
  metadata: {
    id: string;
    name: string;
    description: string;
    author: string;
    createdAt: string;
    updatedAt: string;
  };
  dictionary: DataDictionaryEntry[];
  mcd: McdModel;
  mld: MldModel;
  mpd: MpdModel;
  mcc: MccModel;
  mct: MctModel;
  mot: MotModel;
}
```

#### Dictionnaire des données (`DataDictionaryEntry`)
- `id`, `code` (identifiant technique unique, ex. `num_client`), `label` (libellé métier), `logicalType` (`INT | BIGINT | DECIMAL | VARCHAR | TEXT | BOOLEAN | DATE | DATETIME | TIME | BLOB | UUID`), `length?`, `precision?`, `nullable: boolean`, `defaultValue?`, `domain?`, `comment?`.
- Les attributs d'entités et d'associations du MCD référencent une entrée du dictionnaire par `dictionaryId` (ou créent automatiquement une entrée dans le dictionnaire lors de la saisie rapide dans le MCD, afin de ne jamais freiner la modélisation).

#### MCD (`McdModel`)
- **Entités (`McdEntity`)** : `id`, `name`, `code`, `position {x, y}`, `attributes: McdAttributeRef[]` (chacun avec `dictionaryId`, `isIdentifier: boolean`), `comment?`, `color?`.
- **Associations (`McdAssociation`)** : `id`, `name`, `code`, `position {x, y}`, `attributes: McdAttributeRef[]`, `comment?`.
- **Liens Entité–Association (`McdLink`)** : `id`, `entityId`, `associationId`, `cardinalityMin: '0' | '1'`, `cardinalityMax: '1' | 'n' | string`, `isRelativeIdentifier: boolean` (identification relative, affichée soulignée `(1,1)`), `role?` (utile pour les associations réflexives).
- **Héritages / Spécialisations Merise 2 (`McdInheritance`)** : `id`, `parentEntityId`, `childEntityIds: string[]`, `constraint: 'NONE' | 'X' | 'T' | 'XT'` (aucune, exclusion, totalité, partition), `position {x, y}`, `mappingStrategy: 'table-per-class' | 'table-per-subclass' | 'single-table'`.
- **Contraintes inter-associations (`McdConstraint`)** : `id`, `type: 'CIF' | 'CIM' | 'X' | 'T' | 'XT' | 'I' | 'E'`, `associationId?` (pour `CIF` sur une association n-aire), `sourceIds: string[]`, `targetIds: string[]`, `position {x, y}`, `label?`.
  - *(Choix proposé)* **Modèle d'attachement** : pour `CIF`, `sourceIds` référence les entités déterminantes et `targetIds` l'entité déterminée (rattachées à `associationId`) ; pour `CIM`, `X`, `T`, `XT`, `I`, `E`, `sourceIds` / `targetIds` référencent les liens `McdLink` (ou associations) concernés sur une entité pivot.
- **Notes libres (`McdNote`)** : annotations textuelles positionnées sur le canevas.

#### Dictionnaire & réutilisation *(Choix proposé)*
- Une entrée du dictionnaire (`DataDictionaryEntry`) peut être **partagée** entre plusieurs entités/associations (ex. `date_creation`, `libelle`). Chaque `McdAttributeRef` porte `{ dictionaryId, isIdentifier, nullableOverride? }`. Modifier le type/taille dans le dictionnaire met à jour toutes les références ; l'inspecteur MCD propose aussi une action « Dupliquer en nouvel attribut » si l'utilisateur veut diverger localement.

#### MLD (`MldModel`)
- `tables: MldTable[]` : `id`, `name`, `sourceMcdId?`, `sourceKind: 'entity' | 'association' | 'inheritance' | 'manual'`, `position {x, y}`, `columns: MldColumn[]` (`id`, `name`, `logicalType`, `length?`, `precision?`, `isPrimaryKey`, `isForeignKey`, `isUnique`, `nullable`, `defaultValue?`, `references?: { tableId, columnId, onDelete?, onUpdate? }`), `indexes: MldIndex[]`.
- `lastGeneratedAt?: string`, `isStale: boolean` (indicateur affiché dès que le MCD évolue après la dernière génération), et `manualOverrides: Record<string, MldTableOverride>`.
- *(Choix proposé)* **Périmètre d'édition MLD & regénération** : la transformation MCD → MLD est déclenchée explicitement par un bouton **« Générer / Synchroniser le MLD »** (badge « Désynchronisé » si le MCD a changé). `MldTableOverride` conserve automatiquement à chaque regénération : la position visuelle `{x, y}`, les index personnalisés (`indexes`), les actions référentielles FK (`onDelete` / `onUpdate`) et les options MPD, ainsi que toutes les tables `sourceKind: 'manual'`. Les changements structurels (colonnes, PK, relations) des tables générées se font dans le MCD afin de garantir une source de vérité unique sans conflits silencieux.

#### MPD (`MpdModel`)
- `dialect: 'postgresql' | 'mysql' | 'sqlite' | 'oracle' | 'sqlserver'`
- `options`: `includeDropStatements: boolean`, `includeComments: boolean`, `quoteIdentifiers: boolean`, `namingConvention: 'snake_case' | 'camelCase' | 'UPPER_CASE'`.
- `tableOptions: Record<tableId, { engine?, tablespace?, customSqlSuffix? }>`.

#### MCC / Flux (`MccModel`)
- **Acteurs (`MccActor`)** : `id`, `name`, `kind: 'internal' | 'external' | 'domain'`, `position {x, y}`, `description?`.
- **Flux (`MccFlow`)** : `id`, `number: string`, `label: string`, `sourceActorId`, `targetActorId`, `payload?` (description des données échangées), `frequency?`.

#### MCT (`MctModel`)
- **Événements (`MctEvent`)** : `id`, `name`, `kind: 'trigger' | 'result' | 'internal'`, `position {x, y}`, `linkedFlowId?` (lien optionnel vers un flux MCC).
- **Synchronisations (`MctSync`)** : `id`, `expression: string` (ex. `a ET b`, `a OU b`), `inputEventIds: string[]`, `operationId: string`, `position {x, y}`.
- **Opérations (`MctOperation`)** : `id`, `name`, `actions: string[]`, `emissionRules: MctEmissionRule[]` (`id`, `condition: string`, `resultEventIds: string[]`), `position {x, y}`.

#### MOT (`MotModel`)
- **Postes de travail (`MotWorkstation`)** : `id`, `name`, `linkedActorId?`, `order: number`.
- **Phases / Lignes temporelles (`MotPhase`)** : `id`, `periodLabel: string` (ex. `J+0 09:00`, `Fin de journée`), `order: number`.
- **Tâches / Opérations organisationnelles (`MotTask`)** : `id`, `phaseId`, `workstationId`, `linkedMctOperationId?`, `name`, `mode: 'manual' | 'automated' | 'realtime' | 'batch'`, `actions: string[]`, `emissionRules: MctEmissionRule[]`, `triggerEvents: string[]`, `resultEvents: string[]`, `crudLinks: { entityId: string; ops: ('C' | 'R' | 'U' | 'D')[] }[]`.
- *(Choix proposé)* **Lien MCT → MOT** : le MOT peut être saisi directement ou initialisé via un bouton **« Importer les opérations du MCT »**. Les tâches importées gardent un lien de traçabilité `linkedMctOperationId` mais deviennent des copies éditables indépendantes (car en Merise une opération MCT est fréquemment découpée en plusieurs tâches MOT sur différents postes). Le validateur signale simplement si l'opération MCT liée a été supprimée.

---

### 5.2 Moteur métier Merise (`src/core/`)

1. **Transformateur MCD → MLD (`mcdToMld.ts`)** :
   - **Entité** → Table avec sa clé primaire (simple ou composite).
   - **Association binaire `(0,1)|(1,1)` — `(0,n)|(1,n)`** → Migration de la PK du côté `n` comme FK dans la table du côté `1` (`NOT NULL` si `1,1`, `NULL` si `0,1`). Les attributs portés par l'association migrent avec la FK.
   - **Association binaire `(0,1)|(1,1)` — `(0,1)|(1,1)`** → FK migrée côté `1,1` (ou côté choisi si `0,1`–`0,1`) avec contrainte `UNIQUE`.
   - **Association `n`–`n`, n-aire (arité ≥ 3), ou réflexive `n`–`n`** → Création d'une table associative dont la PK est composée des FK migrées (avec préfixage par le rôle en cas d'association réflexive) + attributs de l'association.
   - **Identification relative** (`isRelativeIdentifier: true` sur un lien `1,1`) → La FK migrée dans l'entité faible est intégrée à sa clé primaire composite.
   - **Héritage Merise 2** *(Choix proposé : héritage simple multi-niveaux `A → B → C` résolu par ordre topologique ; l'héritage multiple est interdit en v1 et signalé par le validateur)* :
     - `table-per-class` (défaut) : table mère + une table par fille dont la PK est aussi FK vers la mère.
     - `table-per-subclass` (autorisé si contrainte `T` ou `XT`, avertissement sinon) : les colonnes de la mère sont dupliquées dans chaque table fille.
     - `single-table` : fusion dans la table mère + colonne discriminante (`type_<mere>`), colonnes des filles rendues nullables.
   - **Contraintes Merise 2 en SQL** *(Choix proposé)* : une `CIF` sur association n-aire génère une contrainte `UNIQUE` sur les clés déterminantes de la table associative. Les contraintes `CIM`, `X`, `T`, `XT`, `I`, `E` sont modélisées, validées dans le MCD et documentées en commentaires SQL dans le MPD (pas de génération automatique de triggers multi-SGBD en v1).
   - **Conservation des positions et réglages** : via `MldTableOverride`, les tables déjà existantes conservent leurs coordonnées `(x, y)`, leurs index personnalisés et leurs actions `ON DELETE` / `ON UPDATE` ; les nouvelles tables sont placées automatiquement.

2. **Générateur SQL DDL (`mldToSql.ts`)** :
   - Table de correspondance des types logiques vers les types physiques de chacun des 5 SGBD (**PostgreSQL**, **MySQL/MariaDB**, **SQLite**, **Oracle**, **SQL Server**).
   - Tri topologique des tables pour respecter l'ordre des clés étrangères (avec repli `ALTER TABLE ... ADD CONSTRAINT FOREIGN KEY` en cas de cycle ou d'auto-référence).
   - Génération propre et déterministe : `CREATE TABLE`, `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, `CREATE INDEX`, commentaires SQL.

3. **Parseur de rétro-ingénierie SQL (`sqlToMld.ts` & `mldToMcd.ts`)** :
   - Parseur DDL supportant `CREATE TABLE` (colonnes, types, `NOT NULL`, `DEFAULT`, `PRIMARY KEY` inline ou table-level, `UNIQUE`, `REFERENCES` / `FOREIGN KEY`), `ALTER TABLE ... ADD CONSTRAINT`, et les styles de guillemets (`` ` ``, `"`, `[]`).
   - Inférence **MLD → MCD** :
     - Une table dont la PK est entièrement composée de ≥ 2 FK (et qui n'est référencée par aucune autre table) est reconnue comme **Association `n`–`n` / n-aire**.
     - Les autres tables deviennent des **Entités** ; chaque FK sortante devient une association binaire dont la cardinalité est déduite de `NOT NULL` (`1,1` vs `0,1`) et `UNIQUE` (`0,1` vs `0,n`), et d'appartenance à la PK (identification relative).
     - Application d'un auto-layout automatique sur le MCD et le MLD générés.
   - *(Choix proposé)* **Comportement à l'import SQL** : la modale d'import propose par défaut de **remplacer le volet Données** (Dictionnaire, MCD, MLD) tout en conservant MCC/MCT/MOT (avec re-validation des liens CRUD), ou de **créer un nouveau projet vierge** à partir du script. Les colonnes de même `(code, logicalType, length)` sont dédupliquées dans le dictionnaire.

4. **Validateur de cohérence inter-modèles (`validator.ts`)** :
   - Retourne une liste typée `ValidationDiagnostic[]` (`severity: 'error' | 'warning' | 'info'`, `model: 'dictionary' | 'mcd' | 'mld' | 'mcc' | 'mct' | 'mot'`, `targetId`, `code`, `message`).
   - Règles couvertes :
     - **Dictionnaire** : code en double, entrée non utilisée dans le MCD.
     - **MCD** : entité sans identifiant, association avec moins de 2 pattes, cardinalité invalide (`min > max`), cycle d'héritage, stratégie `table-per-subclass` sur héritage non total, entité isolée (warning), lien d'identification relative sur cardinalité ≠ `1,1`.
     - **MLD** : table sans PK, référence FK cassée, colonne en double.
     - **MCC** : flux sans libellé ou boucle sur le même acteur (warning), acteur isolé.
     - **MCT** : opération sans règle d'émission, synchronisation avec moins de 2 événements entrants (warning), événement orphelin.
     - **MOT** : tâche sans poste de travail ou sans mode, lien CRUD pointant vers une entité supprimée.

---

### 5.3 Interface utilisateur et ergonomie (`src/ui/`)

Layout inspiré d'un studio de modélisation moderne (type Figma / DataGrip adapté à Merise) :

```
+-------------------------------------------------------------------------+
| [Logo Merise Studio] [Projet v] [Undo/Redo] | [Dict][MCD][MLD][MPD/SQL][MCC][MCT][MOT] | [Auto-layout] [Export v] [Thème] |
+---------------+-------------------------------------+-------------------+
| Explorateur   |                                     | Inspecteur        |
| & Palette     |        Canevas interactif           | de propriétés     |
|               |   (React Flow pour MCD/MLD/MCC/MCT  |                   |
| - Entités     |    ou Vue Structurée pour Dict,     | Nom, Code, Type,  |
| - Assoc.      |    MPD/SQL et Tableau MOT)          | Cardinalités,     |
| - Héritages   |                                     | Stratégie, etc.   |
| - Contraintes |                                     |                   |
+---------------+-------------------------------------+-------------------+
| [Erreurs: 0] [Avertissements: 2] — Liste cliquable (recentre le canevas)|
+-------------------------------------------------------------------------+
```

- **Notations graphiques Merise fidèles** :
  - **MCD** : boîtes d'entités à coins arrondis avec en-tête coloré et identifiants soulignés ; associations en ovale/pilule ; cardinalités affichées près des entités (`(1,1)` souligné pour l'identification relative) ; triangles d'héritage avec symbole `X / T / XT` ; cercles de contraintes `CIF / X / T / I / E`.
  - **MLD** : tables relationnelles avec badges `PK`, `FK`, `UQ`, `NN` et flèches de clés étrangères.
  - **MCC** : acteurs internes (rectangulaires), externes (pointillés), flux orientés et numérotés.
  - **MCT** : événements en ovales, synchronisations en trapèzes/losanges, opérations en rectangles divisés (nom / actions / règles d'émission).
  - **MOT** : tableau à couloirs (colonnes = Période | Postes de travail… | Mode) permettant d'ajouter/glisser des tâches organisationnelles et d'éditer la matrice CRUD.
- **Projet d'exemple intégré** : un modèle complet pré-chargé en un clic (*« Gestion de Commandes »* contenant Dictionnaire, MCD avec héritage et association porteuse, MLD, MPD, MCC, MCT et MOT) pour tester immédiatement toutes les vues.
- **Exports** :
  - `.merise.json` (sauvegarde/chargement complet du projet)
  - `.sql` (script DDL du SGBD sélectionné)
  - `.svg` et `.png` (export haute résolution du diagramme actif)
  - `.md` / `.html` (dossier d'analyse Merise complet imprimable : dictionnaire, tables, règles, flux, traitements).

---

## 6. Ce qui est laissé à l'implémenteur (Builder)

- Choix de la librairie de layout automatique (`dagre` ou `elkjs`) et paramètres d'espacement.
- Design system précis (tokens Tailwind CSS, palette clair/sombre, typographie, icônes Lucide).
- Choix du store réactif (`zustand` + middleware temporal/immer ou équivalent léger).
- Architecture interne du parseur SQL DDL (parseur léger dédié ou librairie TypeScript sans dépendance native).
- Raccourcis clavier détaillés (`Ctrl+Z`, `Ctrl+Y`, `Suppr`, `Ctrl+S`, zoom `Ctrl+Molette`).
- Découpage précis des fichiers, composants et suites de tests unitaires Vitest.
