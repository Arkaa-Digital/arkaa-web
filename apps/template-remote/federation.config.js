const { withNativeFederation } = require('@angular-architects/native-federation/config');

/** Sample module remote; its screens live in src/app/features; copy this for a new module UI. */
module.exports = withNativeFederation({
  name: 'template',
  exposes: { './routes': './apps/template-remote/src/app/features/template/index.ts' },
  shared: require('../federation-shared'),
  sharedMappings: ['@arkaa/core'],
});
