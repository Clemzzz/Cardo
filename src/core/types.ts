export interface Position {
  x: number;
  y: number;
}

export type LogicalType =
  | 'INT'
  | 'BIGINT'
  | 'DECIMAL'
  | 'VARCHAR'
  | 'TEXT'
  | 'BOOLEAN'
  | 'DATE'
  | 'DATETIME'
  | 'TIME'
  | 'BLOB'
  | 'UUID';

export const LOGICAL_TYPES: LogicalType[] = [
  'INT',
  'BIGINT',
  'DECIMAL',
  'VARCHAR',
  'TEXT',
  'BOOLEAN',
  'DATE',
  'DATETIME',
  'TIME',
  'BLOB',
  'UUID',
];

export interface DataDictionaryEntry {
  id: string;
  code: string;
  label: string;
  logicalType: LogicalType;
  length?: number;
  precision?: number;
  nullable: boolean;
  defaultValue?: string;
  domain?: string;
  comment?: string;
}

export interface McdAttributeRef {
  dictionaryId: string;
  isIdentifier: boolean;
  nullableOverride?: boolean;
}

export interface McdEntity {
  id: string;
  name: string;
  code: string;
  position: Position;
  attributes: McdAttributeRef[];
  comment?: string;
  color?: string;
  pinned?: boolean;
}

export interface McdAssociation {
  id: string;
  name: string;
  code: string;
  position: Position;
  attributes: McdAttributeRef[];
  comment?: string;
  pinned?: boolean;
}

export interface McdLink {
  id: string;
  entityId: string;
  associationId: string;
  cardinalityMin: '0' | '1';
  cardinalityMax: '1' | 'n' | string;
  isRelativeIdentifier: boolean;
  role?: string;
  entityHandle?: string;
  associationHandle?: string;
}

export type InheritanceConstraint = 'NONE' | 'X' | 'T' | 'XT';
export type InheritanceMappingStrategy =
  | 'table-per-class'
  | 'table-per-subclass'
  | 'single-table';

export interface McdInheritance {
  id: string;
  parentEntityId: string;
  childEntityIds: string[];
  constraint: InheritanceConstraint;
  position: Position;
  mappingStrategy: InheritanceMappingStrategy;
  pinned?: boolean;
}

export type McdConstraintType = 'CIF' | 'CIM' | 'X' | 'T' | 'XT' | 'I' | 'E' | 'S';

export interface McdConstraint {
  id: string;
  type: McdConstraintType;
  associationId?: string;
  sourceIds: string[];
  targetIds: string[];
  pivotEntityIds?: string[];
  position: Position;
  label?: string;
  pinned?: boolean;
}

export interface McdNote {
  id: string;
  text: string;
  position: Position;
  pinned?: boolean;
}

export interface McdModel {
  entities: McdEntity[];
  associations: McdAssociation[];
  links: McdLink[];
  inheritances: McdInheritance[];
  constraints: McdConstraint[];
  notes: McdNote[];
}

export type FkAction = 'RESTRICT' | 'CASCADE' | 'SET NULL' | 'NO ACTION';

export interface MldForeignKeyRef {
  tableId: string;
  columnId: string;
  onDelete?: FkAction;
  onUpdate?: FkAction;
  sourceHandle?: string;
  targetHandle?: string;
}

export interface MldColumn {
  id: string;
  name: string;
  logicalType: LogicalType;
  length?: number;
  precision?: number;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  isUnique: boolean;
  nullable: boolean;
  defaultValue?: string;
  references?: MldForeignKeyRef;
  comment?: string;
}

export interface MldIndex {
  id: string;
  name: string;
  columnIds: string[];
  unique: boolean;
}

export interface MldUniqueConstraint {
  id: string;
  name: string;
  columnIds: string[];
}

export type MldTableSourceKind = 'entity' | 'association' | 'inheritance' | 'manual';

export interface MldTable {
  id: string;
  name: string;
  sourceMcdId?: string;
  sourceKind: MldTableSourceKind;
  position: Position;
  columns: MldColumn[];
  indexes: MldIndex[];
  uniqueConstraints: MldUniqueConstraint[];
  comment?: string;
  pinned?: boolean;
}

export interface MldTableOverride {
  position?: Position;
  indexes?: MldIndex[];
  fkActions?: Record<string, { onDelete?: FkAction; onUpdate?: FkAction }>;
}

export interface MldModel {
  tables: MldTable[];
  lastGeneratedAt?: string;
  isStale: boolean;
  manualOverrides: Record<string, MldTableOverride>;
}

export type SqlDialect = 'postgresql' | 'mysql' | 'sqlite' | 'oracle' | 'sqlserver';
export type NamingConvention = 'snake_case' | 'camelCase' | 'UPPER_CASE';

export interface MpdTableOptions {
  engine?: string;
  tablespace?: string;
  customSqlSuffix?: string;
}

export interface MpdModel {
  dialect: SqlDialect;
  options: {
    includeDropStatements: boolean;
    includeComments: boolean;
    quoteIdentifiers: boolean;
    namingConvention: NamingConvention;
  };
  tableOptions: Record<string, MpdTableOptions>;
}

export type MccActorKind = 'internal' | 'external' | 'domain';

export interface MccActor {
  id: string;
  name: string;
  kind: MccActorKind;
  position: Position;
  description?: string;
  pinned?: boolean;
}

export interface MccFlow {
  id: string;
  number: string;
  label: string;
  sourceActorId: string;
  targetActorId: string;
  payload?: string;
  frequency?: string;
  sourceHandle?: string;
  targetHandle?: string;
}

export interface MccModel {
  actors: MccActor[];
  flows: MccFlow[];
}

export type MctEventKind = 'trigger' | 'result' | 'internal';

export interface MctEvent {
  id: string;
  name: string;
  kind: MctEventKind;
  position: Position;
  linkedFlowId?: string;
  pinned?: boolean;
}

export interface MctSync {
  id: string;
  expression: string;
  inputEventIds: string[];
  operationId: string;
  position: Position;
  pinned?: boolean;
}

export interface MctEmissionRule {
  id: string;
  condition: string;
  resultEventIds: string[];
}

export interface MctOperation {
  id: string;
  name: string;
  actions: string[];
  emissionRules: MctEmissionRule[];
  position: Position;
  pinned?: boolean;
}

export interface MctModel {
  events: MctEvent[];
  syncs: MctSync[];
  operations: MctOperation[];
}

export type MotExecutionMode = 'manual' | 'automated' | 'realtime' | 'batch';
export type CrudOperation = 'C' | 'R' | 'U' | 'D';

export interface MotWorkstation {
  id: string;
  name: string;
  linkedActorId?: string;
  order: number;
}

export interface MotPhase {
  id: string;
  periodLabel: string;
  order: number;
}

export interface MotCrudLink {
  entityId: string;
  ops: CrudOperation[];
}

export interface MotTask {
  id: string;
  phaseId: string;
  workstationId: string;
  linkedMctOperationId?: string;
  name: string;
  mode: MotExecutionMode;
  actions: string[];
  emissionRules: MctEmissionRule[];
  triggerEvents: string[];
  resultEvents: string[];
  crudLinks: MotCrudLink[];
}

export interface MotModel {
  workstations: MotWorkstation[];
  phases: MotPhase[];
  tasks: MotTask[];
}

export interface ProjectMetadata {
  id: string;
  name: string;
  description: string;
  author: string;
  createdAt: string;
  updatedAt: string;
}

export interface MeriseProject {
  schemaVersion: 1;
  metadata: ProjectMetadata;
  dictionary: DataDictionaryEntry[];
  mcd: McdModel;
  mld: MldModel;
  mpd: MpdModel;
  mcc: MccModel;
  mct: MctModel;
  mot: MotModel;
}

export type DiagnosticSeverity = 'error' | 'warning' | 'info';
export type ModelScope = 'dictionary' | 'mcd' | 'mld' | 'mcc' | 'mct' | 'mot';

export interface ValidationDiagnostic {
  id: string;
  severity: DiagnosticSeverity;
  model: ModelScope;
  targetId?: string;
  code: string;
  message: string;
}
