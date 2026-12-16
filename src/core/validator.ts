import type { MeriseProject, ValidationDiagnostic } from './types';

export function validateProject(project: MeriseProject): ValidationDiagnostic[] {
  const diags: ValidationDiagnostic[] = [];
  let seq = 1;
  const add = (
    severity: ValidationDiagnostic['severity'],
    model: ValidationDiagnostic['model'],
    code: string,
    message: string,
    targetId?: string
  ) => {
    diags.push({ id: `diag_${seq++}`, severity, model, targetId, code, message });
  };

  // 1. Dictionary
  const codeSeen = new Map<string, string>();
  const usedDictIds = new Set<string>();
  for (const ent of project.mcd.entities) {
    for (const a of ent.attributes) usedDictIds.add(a.dictionaryId);
  }
  for (const assoc of project.mcd.associations) {
    for (const a of assoc.attributes) usedDictIds.add(a.dictionaryId);
  }

  for (const entry of project.dictionary) {
    const norm = entry.code.trim().toLowerCase();
    if (!norm) {
      add('error', 'dictionary', 'DICT_EMPTY_CODE', `L'entrée « ${entry.label} » n'a pas de code technique.`, entry.id);
    } else if (codeSeen.has(norm)) {
      add(
        'error',
        'dictionary',
        'DICT_DUPLICATE_CODE',
        `Le code technique « ${entry.code} » est défini plusieurs fois dans le dictionnaire.`,
        entry.id
      );
    } else {
      codeSeen.set(norm, entry.id);
    }
    if (!usedDictIds.has(entry.id)) {
      add(
        'warning',
        'dictionary',
        'DICT_UNUSED',
        `L'attribut « ${entry.code} » du dictionnaire n'est utilisé dans aucun élément du MCD.`,
        entry.id
      );
    }
  }

  // 2. MCD
  const entityIds = new Set(project.mcd.entities.map((e) => e.id));
  const inheritedChildIds = new Set<string>();
  const childParents = new Map<string, string[]>();

  for (const inh of project.mcd.inheritances) {
    if (inh.mappingStrategy === 'table-per-subclass' && inh.constraint !== 'T' && inh.constraint !== 'XT') {
      add(
        'warning',
        'mcd',
        'MCD_SUBCLASS_NOT_TOTAL',
        `La stratégie « Table par sous-classe » requiert idéalement une contrainte totale (T ou XT).`,
        inh.id
      );
    }
    if (
      inh.mappingStrategy === 'table-per-subclass' &&
      project.mcd.links.some((l) => l.entityId === inh.parentEntityId)
    ) {
      const parentEnt = project.mcd.entities.find((e) => e.id === inh.parentEntityId);
      add(
        'warning',
        'mcd',
        'MCD_SUBCLASS_PARENT_REFERENCED',
        `L'entité mère « ${parentEnt?.name ?? inh.parentEntityId} » est reliée à une association mais utilise « Table par sous-classe » (aucune table mère SQL générée). Préférez « Table par classe » ou « Table unique ».`,
        inh.id
      );
    }
    for (const cid of inh.childEntityIds) {
      inheritedChildIds.add(cid);
      const parents = childParents.get(cid) ?? [];
      parents.push(inh.parentEntityId);
      childParents.set(cid, parents);
    }
  }

  // Multiple inheritance check
  for (const [cid, parents] of childParents.entries()) {
    const uniqueParents = new Set(parents);
    if (uniqueParents.size > 1) {
      const ent = project.mcd.entities.find((e) => e.id === cid);
      add(
        'error',
        'mcd',
        'MCD_MULTIPLE_INHERITANCE',
        `L'entité « ${ent?.name ?? cid} » possède plusieurs parents (héritage multiple non pris en charge en v1).`,
        cid
      );
    }
  }

  // Inheritance cycle detection
  const visited = new Set<string>();
  const inStack = new Set<string>();
  const cycleReported = new Set<string>();

  function dfsInh(entityId: string) {
    if (inStack.has(entityId)) {
      if (!cycleReported.has(entityId)) {
        cycleReported.add(entityId);
        const ent = project.mcd.entities.find((e) => e.id === entityId);
        add(
          'error',
          'mcd',
          'MCD_INHERITANCE_CYCLE',
          `Cycle d'héritage détecté impliquant l'entité « ${ent?.name ?? entityId} ».`,
          entityId
        );
      }
      return;
    }
    if (visited.has(entityId)) return;
    visited.add(entityId);
    inStack.add(entityId);
    for (const inh of project.mcd.inheritances) {
      if (inh.parentEntityId === entityId) {
        for (const cid of inh.childEntityIds) dfsInh(cid);
      }
    }
    inStack.delete(entityId);
  }
  for (const e of project.mcd.entities) dfsInh(e.id);

  // Entities
  for (const ent of project.mcd.entities) {
    const hasOwnId = ent.attributes.some((a) => a.isIdentifier);
    const hasRelativeId = project.mcd.links.some((l) => l.entityId === ent.id && l.isRelativeIdentifier);
    const isChild = inheritedChildIds.has(ent.id);
    if (!hasOwnId && !hasRelativeId && !isChild) {
      add(
        'error',
        'mcd',
        'MCD_ENTITY_NO_ID',
        `L'entité « ${ent.name} » ne possède aucun identifiant (clé primaire).`,
        ent.id
      );
    }

    const linked =
      project.mcd.links.some((l) => l.entityId === ent.id) ||
      project.mcd.inheritances.some((i) => i.parentEntityId === ent.id || i.childEntityIds.includes(ent.id));
    if (!linked && project.mcd.entities.length > 1) {
      add(
        'warning',
        'mcd',
        'MCD_ENTITY_ISOLATED',
        `L'entité « ${ent.name} » est isolée (aucune association ni héritage).`,
        ent.id
      );
    }
  }

  // Associations & Links
  for (const assoc of project.mcd.associations) {
    const links = project.mcd.links.filter((l) => l.associationId === assoc.id);
    if (links.length < 2) {
      add(
        'error',
        'mcd',
        'MCD_ASSOC_TOO_FEW_LINKS',
        `L'association « ${assoc.name} » doit relier au moins 2 pattes (actuellement ${links.length}).`,
        assoc.id
      );
    }
  }

  for (const link of project.mcd.links) {
    const maxTrim = link.cardinalityMax.trim().toLowerCase();
    const minNum = parseInt(link.cardinalityMin, 10);
    if (maxTrim !== 'n' && maxTrim !== '*') {
      const maxNum = parseInt(maxTrim, 10);
      if (Number.isNaN(maxNum) || maxNum < minNum || maxNum < 1) {
        add(
          'error',
          'mcd',
          'MCD_INVALID_CARDINALITY',
          `Cardinalité invalide (${link.cardinalityMin},${link.cardinalityMax}) sur un lien MCD.`,
          link.id
        );
      }
    }
    if (link.isRelativeIdentifier && (link.cardinalityMin !== '1' || link.cardinalityMax !== '1')) {
      add(
        'error',
        'mcd',
        'MCD_RELATIVE_ID_INVALID_CARD',
        `L'identification relative exige une cardinalité (1,1) (actuellement ${link.cardinalityMin},${link.cardinalityMax}).`,
        link.id
      );
    }
  }

  // 3. MLD
  const tableMap = new Map(project.mld.tables.map((t) => [t.id, t]));
  for (const table of project.mld.tables) {
    if (!table.columns.some((c) => c.isPrimaryKey)) {
      add('error', 'mld', 'MLD_TABLE_NO_PK', `La table « ${table.name} » ne possède pas de clé primaire.`, table.id);
    }
    const seenCols = new Set<string>();
    for (const col of table.columns) {
      const low = col.name.toLowerCase();
      if (seenCols.has(low)) {
        add(
          'error',
          'mld',
          'MLD_DUPLICATE_COL',
          `La colonne « ${col.name} » apparaît en double dans la table « ${table.name} ».`,
          table.id
        );
      }
      seenCols.add(low);

      if (col.isForeignKey && col.references) {
        const refTbl = tableMap.get(col.references.tableId);
        const refCol = refTbl?.columns.find((c) => c.id === col.references!.columnId);
        if (!refTbl || !refCol) {
          add(
            'error',
            'mld',
            'MLD_BROKEN_FK',
            `Clé étrangère cassée sur « ${table.name}.${col.name} » (table ou colonne cible introuvable).`,
            table.id
          );
        }
      }
    }
  }

  // 4. MCC
  for (const flow of project.mcc.flows) {
    if (!flow.label.trim()) {
      add('warning', 'mcc', 'MCC_FLOW_NO_LABEL', `Le flux ${flow.number || flow.id} n'a pas de libellé.`, flow.id);
    }
    if (flow.sourceActorId === flow.targetActorId) {
      add(
        'warning',
        'mcc',
        'MCC_SELF_LOOP',
        `Le flux « ${flow.label || flow.number} » boucle sur le même acteur.`,
        flow.id
      );
    }
  }
  for (const actor of project.mcc.actors) {
    const used = project.mcc.flows.some((f) => f.sourceActorId === actor.id || f.targetActorId === actor.id);
    if (!used && project.mcc.actors.length > 1) {
      add('warning', 'mcc', 'MCC_ACTOR_ISOLATED', `L'acteur « ${actor.name} » n'est relié à aucun flux.`, actor.id);
    }
  }

  // 5. MCT
  const referencedMctEvents = new Set<string>();
  for (const sync of project.mct.syncs) {
    for (const eid of sync.inputEventIds) referencedMctEvents.add(eid);
    if (sync.inputEventIds.length < 2) {
      add(
        'warning',
        'mct',
        'MCT_SYNC_SINGLE_INPUT',
        `La synchronisation « ${sync.expression} » a moins de 2 événements entrants.`,
        sync.id
      );
    }
  }
  for (const op of project.mct.operations) {
    if (op.emissionRules.length === 0) {
      add(
        'warning',
        'mct',
        'MCT_OP_NO_EMISSION',
        `L'opération « ${op.name} » n'a aucune règle d'émission définie.`,
        op.id
      );
    }
    for (const r of op.emissionRules) {
      for (const eid of r.resultEventIds) referencedMctEvents.add(eid);
    }
  }
  for (const ev of project.mct.events) {
    if (!referencedMctEvents.has(ev.id) && project.mct.operations.length > 0) {
      add('warning', 'mct', 'MCT_EVENT_ORPHAN', `L'événement « ${ev.name} » est orphelin dans le MCT.`, ev.id);
    }
  }

  // 6. MOT
  const phaseIds = new Set(project.mot.phases.map((p) => p.id));
  const wsIds = new Set(project.mot.workstations.map((w) => w.id));
  const mctOpIds = new Set(project.mct.operations.map((o) => o.id));
  for (const task of project.mot.tasks) {
    if (!task.phaseId || !phaseIds.has(task.phaseId)) {
      add(
        'error',
        'mot',
        'MOT_TASK_NO_PHASE',
        `La tâche MOT « ${task.name} » n'est rattachée à aucune phase temporelle valide.`,
        task.id
      );
    }
    if (!task.workstationId || !wsIds.has(task.workstationId)) {
      add(
        'error',
        'mot',
        'MOT_TASK_NO_WORKSTATION',
        `La tâche MOT « ${task.name} » n'est affectée à aucun poste de travail valide.`,
        task.id
      );
    }
    if (task.linkedMctOperationId && !mctOpIds.has(task.linkedMctOperationId)) {
      add(
        'warning',
        'mot',
        'MOT_BROKEN_MCT_LINK',
        `La tâche MOT « ${task.name} » référence une opération MCT supprimée.`,
        task.id
      );
    }
    for (const crud of task.crudLinks) {
      if (!entityIds.has(crud.entityId)) {
        add(
          'warning',
          'mot',
          'MOT_BROKEN_CRUD_ENTITY',
          `La tâche MOT « ${task.name} » possède un lien CRUD vers une entité MCD supprimée.`,
          task.id
        );
      }
    }
  }

  return diags;
}
