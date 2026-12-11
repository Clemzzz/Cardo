import { createId } from './persistence';
import type { MctModel, MotModel, MotPhase, MotTask, MotWorkstation } from './types';

export function importMctOperationsIntoMot(mct: MctModel, mot: MotModel): MotModel {
  const workstations: MotWorkstation[] =
    mot.workstations.length > 0
      ? [...mot.workstations]
      : [{ id: createId('ws'), name: 'Poste par défaut', order: 0 }];

  const phases: MotPhase[] =
    mot.phases.length > 0
      ? [...mot.phases]
      : [{ id: createId('ph'), periodLabel: 'Phase 1', order: 0 }];

  const alreadyLinked = new Set(
    mot.tasks.map((t) => t.linkedMctOperationId).filter((id): id is string => Boolean(id))
  );

  const eventMap = new Map(mct.events.map((e) => [e.id, e.name]));
  const newTasks: MotTask[] = [...mot.tasks];

  for (const op of mct.operations) {
    if (alreadyLinked.has(op.id)) continue;

    const triggerEvents = mct.syncs
      .filter((s) => s.operationId === op.id)
      .flatMap((s) => s.inputEventIds.map((eid) => eventMap.get(eid) ?? eid));

    const resultEvents = op.emissionRules.flatMap((r) =>
      r.resultEventIds.map((eid) => eventMap.get(eid) ?? eid)
    );

    newTasks.push({
      id: createId('task'),
      phaseId: phases[0].id,
      workstationId: workstations[0].id,
      linkedMctOperationId: op.id,
      name: op.name,
      mode: 'manual',
      actions: [...op.actions],
      emissionRules: op.emissionRules.map((r) => ({
        id: createId('rule'),
        condition: r.condition,
        resultEventIds: r.resultEventIds.map((eid) => eventMap.get(eid) ?? eid),
      })),
      triggerEvents,
      resultEvents,
      crudLinks: [],
    });
  }

  return {
    workstations,
    phases,
    tasks: newTasks,
  };
}
