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
});
