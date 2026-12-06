import { initFederation } from '@angular-architects/native-federation';
import { loadRuntimeConfig } from '@arkaa/core';

// Deployment values come from /assets/config.json (WEB-022); nothing is compiled in.
// Remotes are not known at start-up: the licence manifest is read after sign-in (WEB-003).
loadRuntimeConfig()
  .then(() => initFederation({}))
  .then(() => import('./bootstrap'))
  .catch((error: unknown) => console.error(error));
