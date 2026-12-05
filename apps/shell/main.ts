import { initFederation } from '@angular-architects/native-federation';

// Remotes are not known at start-up: the licence manifest is read after sign-in (WEB-003).
initFederation({})
  .then(() => import('./bootstrap'))
  .catch((error: unknown) => console.error(error));
