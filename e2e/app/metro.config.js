const path = require('path');
const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');
const exclusionList = require('metro-config/src/defaults/exclusionList');

// This app lives at <repo>/e2e/app and consumes the library straight from the
// repo source (`file:../..`). The library is symlinked into node_modules, so
// metro must watch the repo root to pick up `<repo>/src`. But the repo root
// also carries an OLD react-native (0.70.1) in its own node_modules / example
// install -- those must never be resolved, or we'd mix RN versions. We block
// them and force every package (including the symlinked library's own
// `import 'react-native'`) to resolve react/react-native from THIS app.
const appDir = __dirname;
const repoRoot = path.resolve(appDir, '..', '..');
const appNodeModules = path.join(appDir, 'node_modules');

const escape = p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const config = {
  watchFolders: [repoRoot],
  resolver: {
    blockList: exclusionList([
      new RegExp(`^${escape(path.join(repoRoot, 'node_modules'))}/.*$`),
      new RegExp(`^${escape(path.join(repoRoot, 'example'))}/.*$`),
      new RegExp(`^${escape(path.join(repoRoot, 'lib'))}/.*$`),
    ]),
    nodeModulesPaths: [appNodeModules],
    // Redirect bare imports to this app's node_modules. The explicit blur entry
    // points at the repo root so its `src/index` resolves via the package's
    // `react-native`/`source` fields.
    extraNodeModules: new Proxy(
      {'@react-native-community/blur': repoRoot},
      {
        get: (target, name) =>
          name in target ? target[name] : path.join(appNodeModules, name),
      }
    ),
  },
};

module.exports = mergeConfig(getDefaultConfig(appDir), config);
