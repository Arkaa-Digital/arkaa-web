import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import {
  API_BASE_URL,
  HttpPipelineApi,
  HttpRunMonitorApi,
  HttpTaskInboxApi,
  httpClientSend,
  InMemoryRunMonitorApi,
  InMemoryTaskInboxApi,
  InMemoryWorkflowApi,
  isLiveApi,
  RunMonitorApi,
  TaskInboxApi,
  WorkflowApi,
} from '@arkaa/core';
import { RunMonitorStore, TaskInboxStore } from './data-access';

/** Workflow domain route providers; each store lives and dies with its route (standard §4). */
/** Run monitor on the CORE-028 pipeline runs when the runtime config lists "pipeline-runs". */
export function runMonitorApi(): RunMonitorApi {
  if (!isLiveApi('pipeline-runs')) return new InMemoryRunMonitorApi();
  return new HttpRunMonitorApi(httpClientSend(inject(HttpClient)), inject(API_BASE_URL));
}

export const RUN_MONITOR_ROUTE_PROVIDERS = [
  { provide: RunMonitorApi, useFactory: runMonitorApi },
  RunMonitorStore,
];

/** My Tasks on the CORE-039 task inbox when the runtime config lists "workflow-tasks". */
export function taskInboxApi(): TaskInboxApi {
  if (!isLiveApi('workflow-tasks')) return new InMemoryTaskInboxApi();
  return new HttpTaskInboxApi(httpClientSend(inject(HttpClient)), inject(API_BASE_URL));
}

export const MY_TASKS_ROUTE_PROVIDERS = [
  { provide: TaskInboxApi, useFactory: taskInboxApi },
  TaskInboxStore,
];

export const runMonitorPage = () => import('./feature-run-monitor').then((m) => m.RunMonitor);
export const runDetailPage = () => import('./feature-run-monitor').then((m) => m.RunDetailPage);
export const myTasksPage = () => import('./feature-my-tasks').then((m) => m.MyTasks);

/** Pipelines (CORE-016) only when the runtime config lists "pipelines" in liveApis (WEB-008). */
export function pipelineApi(): HttpPipelineApi | null {
  if (!isLiveApi('pipelines')) return null;
  return new HttpPipelineApi(httpClientSend(inject(HttpClient)), inject(API_BASE_URL));
}

/** HUB-S01/S02: processes stay in memory until CORE-017; pipelines use CORE-016 when live. */
export const WORKFLOW_LIBRARY_ROUTE_PROVIDERS = [
  { provide: WorkflowApi, useClass: InMemoryWorkflowApi },
  { provide: HttpPipelineApi, useFactory: pipelineApi },
];

export const workflowLibraryPage = () => import('./feature-library').then((m) => m.WorkflowLibrary);
export const workflowEditorPage = () => import('./feature-library').then((m) => m.WorkflowEditor);
export const pipelineEditorPage = () => import('./feature-library').then((m) => m.PipelineEditor);
