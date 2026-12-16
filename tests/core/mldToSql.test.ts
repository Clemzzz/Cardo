import { describe, it, expect } from 'vitest';
import { generateSqlDdl, mapLogicalTypeToSql } from '../../src/core/mldToSql';
import { LOGICAL_TYPES } from '../../src/core/types';
import type { McdConstraint, MldModel, MpdModel, SqlDialect } from '../../src/core/types';

const defaultMpd = (dialect: SqlDialect = 'postgresql'): MpdModel => ({
  dialect,
  options: {
    includeDropStatements: false,
    includeComments: true,
    quoteIdentifiers: false,
    namingConvention: 'snake_case',
  },
  tableOptions: {},
});

describe('mldToSql', () => {
  it('maps all LogicalType values across all 5 DBMS dialects', () => {
    const dialects: SqlDialect[] = ['postgresql', 'mysql', 'sqlite', 'oracle', 'sqlserver'];
    for (const d of dialects) {
      for (const t of LOGICAL_TYPES) {
        const mapped = mapLogicalTypeToSql(t, d, 100, 2);
        expect(mapped.length).toBeGreaterThan(0);
      }
    }
    expect(mapLogicalTypeToSql('UUID', 'postgresql')).toBe('UUID');
    expect(mapLogicalTypeToSql('UUID', 'sqlserver')).toBe('UNIQUEIDENTIFIER');
    expect(mapLogicalTypeToSql('VARCHAR', 'oracle', 50)).toBe('VARCHAR2(50)');
    expect(mapLogicalTypeToSql('BOOLEAN', 'mysql')).toBe('TINYINT(1)');
    expect(mapLogicalTypeToSql('DATETIME', 'sqlite')).toBe('TEXT');
  });

  it('orders CREATE TABLE topologically so parent tables precede child tables', () => {
    const mld: MldModel = {
      isStale: false,
      manualOverrides: {},
      tables: [
        {
          id: 't_cmd',
          name: 'commande',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'c1', name: 'id_commande', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
            { id: 'c2', name: 'id_client', logicalType: 'INT', isPrimaryKey: false, isForeignKey: true, isUnique: false, nullable: false, references: { tableId: 't_cli', columnId: 'k1', onDelete: 'RESTRICT' } },
          ],
          indexes: [],
          uniqueConstraints: [],
        },
        {
          id: 't_cli',
          name: 'client',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'k1', name: 'id_client', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
          ],
          indexes: [],
          uniqueConstraints: [],
        },
      ],
    };

    const sql = generateSqlDdl(mld, defaultMpd('postgresql'));
    expect(sql.indexOf('CREATE TABLE client')).toBeLessThan(sql.indexOf('CREATE TABLE commande'));
    expect(sql).toContain('FOREIGN KEY (id_client) REFERENCES client (id_client) ON DELETE RESTRICT');
  });

  it('breaks reflexive and mutual FK cycles with deferred ALTER TABLE ADD CONSTRAINT', () => {
    const mld: MldModel = {
      isStale: false,
      manualOverrides: {},
      tables: [
        {
          id: 't_a',
          name: 'dept',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'a_id', name: 'id_dept', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
            { id: 'a_fk', name: 'id_chef', logicalType: 'INT', isPrimaryKey: false, isForeignKey: true, isUnique: false, nullable: true, references: { tableId: 't_b', columnId: 'b_id' } },
          ],
          indexes: [],
          uniqueConstraints: [],
        },
        {
          id: 't_b',
          name: 'employe',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'b_id', name: 'id_emp', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
            { id: 'b_fk', name: 'id_dept', logicalType: 'INT', isPrimaryKey: false, isForeignKey: true, isUnique: false, nullable: false, references: { tableId: 't_a', columnId: 'a_id' } },
            { id: 'b_mgr', name: 'id_manager', logicalType: 'INT', isPrimaryKey: false, isForeignKey: true, isUnique: false, nullable: true, references: { tableId: 't_b', columnId: 'b_id' } },
          ],
          indexes: [],
          uniqueConstraints: [],
        },
      ],
    };

    const sql = generateSqlDdl(mld, defaultMpd('postgresql'));
    expect(sql).toContain('CREATE TABLE dept');
    expect(sql).toContain('CREATE TABLE employe');
    expect(sql).toContain('ALTER TABLE');
    expect(sql).toContain('FOREIGN KEY (id_manager) REFERENCES employe (id_emp)');
  });

  it('applies namingConvention, quoting, DROP statements, indexes, and Merise 2 constraint comments', () => {
    const mld: MldModel = {
      isStale: false,
      manualOverrides: {},
      tables: [
        {
          id: 't_cli',
          name: 'client_pro',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'k1', name: 'id_client', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
            { id: 'k2', name: 'email_pro', logicalType: 'VARCHAR', length: 120, isPrimaryKey: false, isForeignKey: false, isUnique: true, nullable: false },
          ],
          indexes: [{ id: 'idx1', name: 'idx_email', columnIds: ['k2'], unique: true }],
          uniqueConstraints: [],
        },
      ],
    };
    const mpd: MpdModel = {
      dialect: 'mysql',
      options: {
        includeDropStatements: true,
        includeComments: true,
        quoteIdentifiers: true,
        namingConvention: 'UPPER_CASE',
      },
      tableOptions: { t_cli: { engine: 'InnoDB' } },
    };
    const constraints: McdConstraint[] = [
      { id: 'c_x', type: 'X', sourceIds: ['l1'], targetIds: ['l2'], position: { x: 0, y: 0 }, label: 'Exclusion commande/devis' },
    ];

    const sql = generateSqlDdl(mld, mpd, constraints);
    expect(sql).toContain('DROP TABLE IF EXISTS `CLIENT_PRO`;');
    expect(sql).toContain('CREATE TABLE `CLIENT_PRO`');
    expect(sql).toContain('ENGINE=InnoDB');
    expect(sql).toContain('CREATE UNIQUE INDEX `IDX_EMAIL` ON `CLIENT_PRO` (`EMAIL_PRO`);');
    expect(sql).toContain('-- Contrainte Merise 2 [X]');
  });

  it('groups composite-PK foreign keys into a single multi-column FOREIGN KEY clause', () => {
    const mld: MldModel = {
      isStale: false,
      manualOverrides: {},
      tables: [
        {
          id: 't_parent',
          name: 'ligne',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'p1', name: 'id_facture', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
            { id: 'p2', name: 'num_ligne', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
          ],
          indexes: [],
          uniqueConstraints: [],
        },
        {
          id: 't_child',
          name: 'remise',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'c0', name: 'id_remise', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
            { id: 'col_e_fk_l1_id_facture', name: 'id_facture', logicalType: 'INT', isPrimaryKey: false, isForeignKey: true, isUnique: false, nullable: false, references: { tableId: 't_parent', columnId: 'p1', onDelete: 'CASCADE' } },
            { id: 'col_e_fk_l1_num_ligne', name: 'num_ligne', logicalType: 'INT', isPrimaryKey: false, isForeignKey: true, isUnique: false, nullable: false, references: { tableId: 't_parent', columnId: 'p2', onDelete: 'CASCADE' } },
          ],
          indexes: [],
          uniqueConstraints: [],
        },
      ],
    };

    const sql = generateSqlDdl(mld, defaultMpd('postgresql'));
    expect(sql).toContain('FOREIGN KEY (id_facture, num_ligne) REFERENCES ligne (id_facture, num_ligne) ON DELETE CASCADE');
  });

  it('omits ON DELETE/UPDATE RESTRICT for sqlserver while keeping CASCADE, SET NULL, NO ACTION', () => {
    const mld: MldModel = {
      isStale: false,
      manualOverrides: {},
      tables: [
        {
          id: 't_ref',
          name: 'categorie',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'r1', name: 'id_cat', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
          ],
          indexes: [],
          uniqueConstraints: [],
        },
        {
          id: 't_prod',
          name: 'produit',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'p1', name: 'id_prod', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
            {
              id: 'p_restrict',
              name: 'id_cat_restrict',
              logicalType: 'INT',
              isPrimaryKey: false,
              isForeignKey: true,
              isUnique: false,
              nullable: false,
              references: { tableId: 't_ref', columnId: 'r1', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' },
            },
            {
              id: 'p_cascade',
              name: 'id_cat_cascade',
              logicalType: 'INT',
              isPrimaryKey: false,
              isForeignKey: true,
              isUnique: false,
              nullable: true,
              references: { tableId: 't_ref', columnId: 'r1', onDelete: 'SET NULL', onUpdate: 'CASCADE' },
            },
            {
              id: 'p_noaction',
              name: 'id_cat_noaction',
              logicalType: 'INT',
              isPrimaryKey: false,
              isForeignKey: true,
              isUnique: false,
              nullable: false,
              references: { tableId: 't_ref', columnId: 'r1', onDelete: 'NO ACTION', onUpdate: 'NO ACTION' },
            },
          ],
          indexes: [],
          uniqueConstraints: [],
        },
      ],
    };

    const tsql = generateSqlDdl(mld, defaultMpd('sqlserver'));
    expect(tsql).not.toContain('RESTRICT');
    expect(tsql).toContain('CONSTRAINT fk_produit_id_cat_restrict FOREIGN KEY (id_cat_restrict) REFERENCES categorie (id_cat)');
    expect(tsql).toContain('FOREIGN KEY (id_cat_cascade) REFERENCES categorie (id_cat) ON DELETE SET NULL ON UPDATE CASCADE');
    expect(tsql).toContain('FOREIGN KEY (id_cat_noaction) REFERENCES categorie (id_cat) ON DELETE NO ACTION ON UPDATE NO ACTION');

    const pgSql = generateSqlDdl(mld, defaultMpd('postgresql'));
    expect(pgSql).toContain('ON DELETE RESTRICT ON UPDATE RESTRICT');
  });

  it('emits DEFAULT before NOT NULL and UNIQUE for Oracle ORA-00907 compatibility', () => {
    const mld: MldModel = {
      isStale: false,
      manualOverrides: {},
      tables: [
        {
          id: 't_cfg',
          name: 'parametre',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'c1', name: 'id_param', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
            {
              id: 'c2',
              name: 'code_iso',
              logicalType: 'VARCHAR',
              length: 10,
              isPrimaryKey: false,
              isForeignKey: false,
              isUnique: true,
              nullable: false,
              defaultValue: "'FR'",
            },
          ],
          indexes: [],
          uniqueConstraints: [],
        },
      ],
    };

    const oracleSql = generateSqlDdl(mld, defaultMpd('oracle'));
    expect(oracleSql).toContain("code_iso VARCHAR2(10) DEFAULT 'FR' NOT NULL UNIQUE");
  });

  it('normalizes French diacritics, leading digits, and empty identifiers in formatIdentifier', () => {
    const mld: MldModel = {
      isStale: false,
      manualOverrides: {},
      tables: [
        {
          id: 't_fr',
          name: '123_élément',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'c1', name: 'état', logicalType: 'VARCHAR', length: 20, isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
            { id: 'c2', name: 'libellé', logicalType: 'VARCHAR', length: 100, isPrimaryKey: false, isForeignKey: false, isUnique: false, nullable: false },
            { id: 'c3', name: 'prénom', logicalType: 'VARCHAR', length: 50, isPrimaryKey: false, isForeignKey: false, isUnique: false, nullable: true },
            { id: 'c4', name: 'à_payer', logicalType: 'DECIMAL', length: 10, precision: 2, isPrimaryKey: false, isForeignKey: false, isUnique: false, nullable: false },
            { id: 'c5', name: '---', logicalType: 'INT', isPrimaryKey: false, isForeignKey: false, isUnique: false, nullable: true },
          ],
          indexes: [],
          uniqueConstraints: [],
        },
      ],
    };

    const sql = generateSqlDdl(mld, defaultMpd('postgresql'));
    expect(sql).toContain('CREATE TABLE _123_element (');
    expect(sql).toContain('  etat VARCHAR(20) NOT NULL');
    expect(sql).toContain('  libelle VARCHAR(100) NOT NULL');
    expect(sql).toContain('  prenom VARCHAR(50)');
    expect(sql).toContain('  a_payer NUMERIC(10, 2) NOT NULL');
    expect(sql).toContain('  ident INTEGER');
  });

  it('automatically quotes SQL reserved words even when quoteIdentifiers is false', () => {
    const mld: MldModel = {
      isStale: false,
      manualOverrides: {},
      tables: [
        {
          id: 't_ord',
          name: 'order',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'c1', name: 'user', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
            { id: 'c2', name: 'level', logicalType: 'INT', isPrimaryKey: false, isForeignKey: false, isUnique: false, nullable: false },
            { id: 'c3', name: 'montant_ht', logicalType: 'INT', isPrimaryKey: false, isForeignKey: false, isUnique: false, nullable: false },
          ],
          indexes: [],
          uniqueConstraints: [],
        },
      ],
    };

    const pgSql = generateSqlDdl(mld, defaultMpd('postgresql'));
    expect(pgSql).toContain('CREATE TABLE "order" (');
    expect(pgSql).toContain('  "user" INTEGER NOT NULL');
    expect(pgSql).toContain('  "level" INTEGER NOT NULL');
    expect(pgSql).toContain('  montant_ht INTEGER NOT NULL');

    const mysqlSql = generateSqlDdl(mld, defaultMpd('mysql'));
    expect(mysqlSql).toContain('CREATE TABLE `order` (');
    expect(mysqlSql).toContain('  `user` INT NOT NULL');

    const mssql = generateSqlDdl(mld, defaultMpd('sqlserver'));
    expect(mssql).toContain('CREATE TABLE [order] (');
    expect(mssql).toContain('  [user] INT NOT NULL');
  });

  it('prefixes every line of multiline table and Merise 2 constraint comments with --', () => {
    const mld: MldModel = {
      isStale: false,
      manualOverrides: {},
      tables: [
        {
          id: 't_safe',
          name: 'journal',
          comment: 'Première ligne\nDROP TABLE journal;\r\nTroisième ligne',
          sourceKind: 'entity',
          position: { x: 0, y: 0 },
          columns: [
            { id: 'c1', name: 'id_journal', logicalType: 'INT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false },
          ],
          indexes: [],
          uniqueConstraints: [],
        },
      ],
    };
    const constraints: McdConstraint[] = [
      {
        id: 'c_inj',
        type: 'XT',
        sourceIds: ['l1'],
        targetIds: ['l2'],
        position: { x: 0, y: 0 },
        label: 'Partition stricte\nDELETE FROM journal;',
      },
    ];

    const sql = generateSqlDdl(mld, defaultMpd('postgresql'), constraints);
    expect(sql).toContain('-- Première ligne\n-- DROP TABLE journal;\n-- Troisième ligne');
    expect(sql).toContain('-- Contrainte Merise 2 [XT] : Partition stricte\n-- DELETE FROM journal;');
    for (const line of sql.split('\n')) {
      if (line.includes('DROP TABLE journal;') || line.includes('DELETE FROM journal;')) {
        expect(line.startsWith('-- ')).toBe(true);
      }
    }
  });
});
