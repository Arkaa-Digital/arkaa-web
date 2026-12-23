import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { setAllEntities, withEntities } from '@ngrx/signals/entities';
import {
  type AccountAction,
  type Invite,
  UserApi,
  type UserQuery,
  type UserSummary,
} from '@arkaa/core';

/**
 * Admin domain store for IAM-S01 (frontend standard §4): the users matching the current query as
 * entities, the query itself, and intent methods that refresh the list after each change.
 */
export const UsersStore = signalStore(
  withEntities<UserSummary>(),
  withState<{ query: UserQuery }>({ query: {} }),
  withMethods((store, api = inject(UserApi)) => {
    const refresh = async () => patchState(store, setAllEntities(await api.search(store.query())));
    return {
      async search(query: UserQuery): Promise<void> {
        patchState(store, { query });
        await refresh();
      },
      async invite(input: Invite): Promise<UserSummary> {
        const user = await api.invite(input);
        await refresh();
        return user;
      },
      async disable(id: string): Promise<void> {
        await api.disable(id);
        await refresh();
      },
      async enable(id: string): Promise<void> {
        await api.enable(id);
        await refresh();
      },
      /** Runs one account action from the user drawer and refreshes the list. */
      async account(id: string, action: AccountAction): Promise<void> {
        const run: Record<AccountAction, () => Promise<unknown>> = {
          unlock: () => api.unlock(id),
          'send-reset': () => api.sendPasswordReset(id),
          disable: () => api.disable(id),
          enable: () => api.enable(id),
          'resend-invitation': () => api.resendInvitation(id),
          'cancel-invitation': () => api.cancelInvitation(id),
        };
        await run[action]();
        await refresh();
      },
    };
  }),
);
