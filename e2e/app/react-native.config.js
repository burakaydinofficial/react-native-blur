const path = require('path');

// Autolink the library straight from the repo checkout (two levels up) instead
// of a published package, mirroring the pattern in `example/react-native.config.js`.
// This makes the app build the native Android sources at `<repo>/android`.
module.exports = {
  dependencies: {
    '@react-native-community/blur': {
      root: path.join(__dirname, '..', '..'),
    },
  },
};
