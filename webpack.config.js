const path = require('path');

const {
    dependencies: deps,
    peerDependencies: peerDeps,
  } = require('./package.json');

module.exports = {
  webpack: {
    configure: (webpackConfig) => {
      webpackConfig.resolve = {
        ...webpackConfig.resolve,
        extensions: ['.tsx', '.ts', '.js', '.json'],
        modules: ['node_modules', path.resolve(__dirname, 'src')],
        alias: {
          ...(webpackConfig.resolve.alias || {}),
          test: path.resolve(__dirname, 'test/'),
          'react/jsx-runtime': require.resolve('react/jsx-runtime'),
        },
      };

      return webpackConfig;
    },
  },
};
