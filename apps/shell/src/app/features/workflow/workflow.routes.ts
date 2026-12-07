import {
  InMemoryRunMonitorApi,
  InMemoryTaskInboxApi,
  RunMonitorApi,
  TaskInboxApi,
} from '@arkaa/core';
import { RunMonitorStore, TaskInboxStore } from './data-access';

/** Workflow domain route providers; each store lives and dies with its route (standard §4). */
export const RUN_MONITOR_ROUTE_PROVIDERS = [
  { provide: RunMonitorApi, useClass: InMemoryRunMonitorApi },
  RunMonitorStore,
];

export const MY_TASKS_ROUTE_PROVIDERS = [
  { provide: TaskInboxApi, useClass: InMemoryTaskInboxApi },
  TaskInboxStore,
];

export const runMonitorPage = () => import('./feature-run-monitor').then((m) => m.RunMonitor);
export const myTasksPage = () => import('./feature-my-tasks').then((m) => m.MyTasks);
