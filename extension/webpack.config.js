const path = require('path');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const HtmlWebpackPlugin = require('html-webpack-plugin');

module.exports = (env, argv) => {
  const mode = argv && argv.mode ? argv.mode : 'production';
  return {
    mode,
    devtool: mode === 'development' ? 'inline-source-map' : false,
    entry: {
      'background/service-worker': path.resolve(__dirname, 'src/background/service-worker.ts'),
      'content/bridge': path.resolve(__dirname, 'src/content/bridge.ts'),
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
        },
        {
          test: /\.(png|jpg|jpeg|gif|svg)$/i,
          type: 'asset/resource',
          generator: {
            filename: 'icons/[name][ext]'
          }
        }
      ]
    },
    plugins: [
      new MiniCssExtractPlugin({ filename: 'popup.css' }),
      new HtmlWebpackPlugin({
        filename: 'popup.html',
        template: path.resolve(__dirname, 'src/popup/popup.html'),
        chunks: ['popup']
      }),
      new CopyWebpackPlugin({
        patterns: [
          { from: path.resolve(__dirname, 'manifest.json'), to: path.resolve(__dirname, 'dist/manifest.json') },
          // copy any icons that are not imported by webpack
          { from: path.resolve(__dirname, 'src/popup/icons'), to: path.resolve(__dirname, 'dist/icons'), noErrorOnMissing: true }
        ]
      })
    ],
    optimization: {
      minimize: mode === 'production',
      splitChunks: false
    },
    performance: { hints: false }
  };
};
