import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { OidcSecurityService } from 'angular-auth-oidc-client';

/** Sign-in artboard of the approved canvas (WEB-024): beige brand panel, white form. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-sign-in',
  template: `
    <main class="grid min-h-screen bg-background md:grid-cols-2">
      <section
        aria-label="Arkaa Digital"
        class="flex flex-col justify-center gap-4 bg-beige p-10 text-brand"
      >
        <img src="brand/arkaa-logo.webp" alt="Arkaa Digital" class="h-16 w-auto self-start" />
        <p class="max-w-sm text-section text-text-muted">
          Hospital information system for your facilities.
        </p>
      </section>
      <section class="flex items-center justify-center p-10">
        <div class="grid w-full max-w-sm gap-4 rounded-card border border-border bg-surface p-6">
          <h1 class="text-page font-semibold text-brand">Sign in</h1>
          <p class="text-body text-text-muted">Use your hospital account to continue.</p>
          <button
            type="button"
            class="min-h-10 rounded bg-primary px-4 font-semibold text-primary-contrast hover:bg-primary-dark"
            (click)="signIn()"
          >
            Sign in with hospital account
          </button>
          <button
            type="button"
            disabled
            aria-describedby="offline-pin-note"
            class="min-h-10 rounded border border-border-strong px-4 text-text-muted"
          >
            Use offline PIN
          </button>
          <p id="offline-pin-note" class="text-caption text-text-subtle">
            Offline PIN is available on devices enrolled by your administrator.
          </p>
        </div>
      </section>
    </main>
  `,
})
export class SignIn {
  private readonly oidc = inject(OidcSecurityService);

  protected signIn() {
    this.oidc.authorize();
  }
}
