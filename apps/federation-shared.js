const { share } = require('@angular-architects/native-federation/config');

const singleton = { singleton: true, strictVersion: true, requiredVersion: 'auto' };

/** Packages the shell and every module remote share as singletons (one Angular, one sign-in). */
module.exports = share({
  '@angular/core': singleton,
  '@angular/common': singleton,
  '@angular/router': singleton,
  '@angular/forms': singleton,
  '@angular/platform-browser': {
    ...singleton,
    // The animations entry points need @angular/animations, which the app does not use.
    includeSecondaries: {
      skip: ['@angular/platform-browser/animations', '@angular/platform-browser/animations/async'],
    },
  },
  rxjs: singleton,
  'angular-auth-oidc-client': singleton,
});
