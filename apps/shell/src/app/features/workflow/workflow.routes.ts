import {
  InMemoryRunMonitorApi,
  InMemoryTaskInboxApi,
  InMemoryWorkflowApi,
  RunMonitorApi,
  TaskInboxApi,
  WorkflowApi,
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

/** HUB-S01/S02; WEB-008 swaps in the HTTP adapter from CORE-016. */
export const WORKFLOW_LIBRARY_ROUTE_PROVIDERS = [
  { provide: WorkflowApi, useClass: InMemoryWorkflowApi },
];

export const workflowLibraryPage = () => import('./feature-library').then((m) => m.WorkflowLibrary);
export const workflowEditorPage = () => import('./feature-library').then((m) => m.WorkflowEditor);
