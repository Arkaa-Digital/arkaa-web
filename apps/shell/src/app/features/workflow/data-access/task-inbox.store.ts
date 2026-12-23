import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { setAllEntities, withEntities } from '@ngrx/signals/entities';
import { type TaskAction, type TaskActor, TaskInboxApi, type WorkflowTask } from '@arkaa/core';

/**
 * Workflow domain store for HUB-S04 (frontend standard §4): the user's open
 * tasks as entities, soonest due first as the port returns them, and the
 * tasks the user closed today.
 */
export const TaskInboxStore = signalStore(
  withEntities<WorkflowTask>(),
  withState<{ done: WorkflowTask[] }>({ done: [] }),
  withMethods((store, api = inject(TaskInboxApi)) => {
    const load = async (actor: TaskActor) => {
      const [open, done] = await Promise.all([api.myTasks(actor), api.doneToday(actor)]);
      patchState(store, setAllEntities(open), { done });
    };
    return {
      load,
      async act(
        id: string,
        action: TaskAction,
        actor: TaskActor,
        comment?: string,
      ): Promise<WorkflowTask> {
        const task = await api.act(id, action, actor, comment);
        await load(actor);
        return task;
      },
    };
  }),
);
