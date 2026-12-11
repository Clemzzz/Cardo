import { describe, it, expect } from 'vitest';
import { parseSqlToMld } from '../../src/core/sqlToMld';
import { inferMcdFromMld } from '../../src/core/mldToMcd';

const SAMPLE_SQL = `
-- Commentaire ligne
/* Commentaire
   multi-ligne */
CREATE TABLE IF NOT EXISTS \`client\` (
  \`id_client\` INT PRIMARY KEY,
  \`nom\` VARCHAR(100) NOT NULL,
  \`date_creation\` DATETIME NOT NULL
);

CREATE TABLE "commande" (
  "id_commande" INTEGER NOT NULL,
  "date_creation" TIMESTAMP NOT NULL,
  "id_client" INTEGER NOT NULL,
  CONSTRAINT pk_commande PRIMARY KEY ("id_commande")
);

ALTER TABLE "commande" ADD CONSTRAINT fk_cmd_client
  FOREIGN KEY ("id_client") REFERENCES "client" ("id_client") ON DELETE CASCADE;

CREATE TABLE [produit] (
  [id_produit] INT PRIMARY KEY,
  [libelle] NVARCHAR(120) NOT NULL
);

CREATE TABLE contenir (
  id_commande INT NOT NULL,
  id_produit INT NOT NULL,
  quantite INT NOT NULL,
  PRIMARY KEY (id_commande, id_produit),
  FOREIGN KEY (id_commande) REFERENCES commande (id_commande),
  FOREIGN KEY (id_produit) REFERENCES produit (id_produit)
);

CREATE VIEW vue_ignoree AS SELECT 1;
`;

describe('SQL reverse engineering (sqlToMld & mldToMcd)', () => {
  it('parses CREATE TABLE, comments, quoted identifiers, ALTER TABLE FK, and reports unsupported statements as warnings', () => {
    const { mld, warnings } = parseSqlToMld(SAMPLE_SQL);
    expect(mld.tables).toHaveLength(4);
    expect(warnings.length).toBeGreaterThanOrEqual(1);

    const cmd = mld.tables.find((t) => t.name === 'commande')!;
    const fk = cmd.columns.find((c) => c.name === 'id_client')!;
    expect(fk.isForeignKey).toBe(true);
    expect(fk.references?.onDelete).toBe('CASCADE');
    expect(fk.references?.tableId).toBe(mld.tables.find((t) => t.name === 'client')!.id);
  });

  it('infers associative tables as n-n associations, binary FKs with 1,1/0,1 cardinalities, and deduplicates dictionary entries', () => {
    const { mld } = parseSqlToMld(SAMPLE_SQL);
    const { mcd, dictionary } = inferMcdFromMld(mld);

    // client, commande, produit are entities; contenir is an associative n-n association
    expect(mcd.entities.map((e) => e.code).sort()).toEqual(['client', 'commande', 'produit']);
    expect(mcd.associations.some((a) => a.code === 'contenir')).toBe(true);

    const assocContenir = mcd.associations.find((a) => a.code === 'contenir')!;
    const contenirLinks = mcd.links.filter((l) => l.associationId === assocContenir.id);
    expect(contenirLinks).toHaveLength(2);
    expect(contenirLinks.every((l) => l.cardinalityMax === 'n')).toBe(true);

    // Binary FK commande.id_client NOT NULL -> 1,1 on commande, 0,n on client
    const cmdEntity = mcd.entities.find((e) => e.code === 'commande')!;
    const binaryLink = mcd.links.find((l) => l.entityId === cmdEntity.id && l.associationId !== assocContenir.id)!;
    expect(binaryLink.cardinalityMin).toBe('1');
    expect(binaryLink.cardinalityMax).toBe('1');

    // Deduplicated date_creation (DATETIME) shared across client & commande
    const dateEntries = dictionary.filter((d) => d.code === 'date_creation');
    expect(dateEntries).toHaveLength(1);
  });

  it('infers relative identification when FK is part of an entity composite PK', () => {
    const sql = `
      CREATE TABLE facture (
        id_facture INT PRIMARY KEY
      );
      CREATE TABLE ligne_facture (
        id_facture INT NOT NULL,
        num_ligne INT NOT NULL,
        montant DECIMAL(10, 2) NOT NULL,
        PRIMARY KEY (id_facture, num_ligne),
        FOREIGN KEY (id_facture) REFERENCES facture (id_facture)
      );
    `;
    const { mld } = parseSqlToMld(sql);
    const { mcd } = inferMcdFromMld(mld);
    expect(mcd.entities.map((e) => e.code).sort()).toEqual(['facture', 'ligne_facture']);
    const ligneEnt = mcd.entities.find((e) => e.code === 'ligne_facture')!;
    const link = mcd.links.find((l) => l.entityId === ligneEnt.id)!;
    expect(link.isRelativeIdentifier).toBe(true);
    expect(link.cardinalityMin).toBe('1');
    expect(link.cardinalityMax).toBe('1');
  });

  it('parses schema-qualified quoted names, multi-word types, NVARCHAR(MAX), trailing WITH clauses, and ALTER TABLE ADD PRIMARY KEY', () => {
    const sql = `
      CREATE TABLE "public"."my_users" (
        "id_user" INTEGER NOT NULL,
        "full_name" CHARACTER VARYING(120) NOT NULL,
        "bio" NVARCHAR(MAX)
      ) WITH (OIDS=FALSE);

      ALTER TABLE "public"."my_users" ADD CONSTRAINT pk_my_users PRIMARY KEY ("id_user");
    `;
    const { mld, warnings } = parseSqlToMld(sql);
    expect(warnings).toEqual([]);
    expect(mld.tables).toHaveLength(1);
    const tbl = mld.tables[0];
    expect(tbl.name).toBe('my_users');
    expect(tbl.columns.find((c) => c.name === 'id_user')?.isPrimaryKey).toBe(true);
    expect(tbl.columns.find((c) => c.name === 'full_name')?.logicalType).toBe('VARCHAR');
    expect(tbl.columns.find((c) => c.name === 'full_name')?.length).toBe(120);
    expect(tbl.columns.find((c) => c.name === 'bio')?.logicalType).toBe('TEXT');
  });
});
