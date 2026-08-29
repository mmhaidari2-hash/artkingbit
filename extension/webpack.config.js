const path = require('path');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

module.exports = (env, argv) => {
  const mode = argv && argv.mode ? argv.mode : 'production';
  return {
    mode,
    devtool: mode === 'development' ? 'inline-source-map' : false,
    entry: {
      'background/service-worker': path.resolve(__dirname, 'src/background/service-worker.ts'),
      popup: path.resolve(__dirname, 'src/popup/index.ts')
    },
    output: {
      path: path.resolve(__dirname, 'dist'),
      filename: '[name].js',
      clean: true
    },
    resolve: {
      extensions: ['.ts', '.js']
    },
    module: {
      rules: [
        {
          test: /\.ts$/,
          use: 'ts-loader',
          exclude: /node_modules/
        },
        {
          test: /\.css$/,
          use: [MiniCssExtractPlugin.loader, 'css-loader']
        }
      ]
    },
    plugins: [
      new MiniCssExtractPlugin({ filename: 'popup.css' }),
      new CopyWebpackPlugin({
        patterns: [
          { from: path.resolve(__dirname, 'src/popup/popup.html'), to: path.resolve(__dirname, 'dist/popup.html') },
          { from: path.resolve(__dirname, 'manifest.json'), to: path.resolve(__dirname, 'dist/manifest.json') },
          // copy icons if present (noErrorOnMissing prevents failure)
          { from: path.resolve(__dirname, 'src/popup/icons'), to: path.resolve(__dirname, 'dist/icons'), noErrorOnMissing: true }
        ]
      })
    ],
    optimization: {
      minimize: mode === 'production'
    },
    performance: { hints: false }
  };
};
