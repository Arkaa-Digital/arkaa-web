import { initFederation } from '@angular-architects/native-federation';

// Remotes are not known at start-up: the licence manifest is read after sign-in (WEB-003).
// @arkaa/core is a shared mapping, so it is imported only after federation is initialised.
// Deployment values come from /assets/config.json (WEB-022); nothing is compiled in.
initFederation({})
  .then(() => import('@arkaa/core'))
  .then((core) => core.loadRuntimeConfig())
  .then(() => import('./bootstrap'))
  .catch((error: unknown) => console.error(error));
