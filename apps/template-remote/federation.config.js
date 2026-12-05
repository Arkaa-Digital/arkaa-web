const { withNativeFederation } = require('@angular-architects/native-federation/config');

/** Sample module remote built from libs/remote-template; copy this for a new module UI. */
module.exports = withNativeFederation({
  name: 'template',
  exposes: { './routes': './libs/remote-template/index.ts' },
  shared: require('../federation-shared'),
  sharedMappings: ['@arkaa/core'],
});
