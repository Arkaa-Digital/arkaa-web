import { Component } from '@angular/core';
import type { Routes } from '@angular/router';

@Component({ selector: 'arkaa-remote-template', template: '<h2>Module template</h2>' })
export class RemoteTemplate {}

export const REMOTE_ROUTES: Routes = [{ path: '', component: RemoteTemplate }];
