const { withNativeFederation } = require('@angular-architects/native-federation/config');

/** Host. Remotes are found at run time from the licence manifest, not listed here. */
module.exports = withNativeFederation({
  name: 'shell',
  shared: require('../federation-shared'),
  // One session for shell and remotes. @arkaa/ui stays per bundle until PrimeNG is shared.
  sharedMappings: ['@arkaa/core'],
});
