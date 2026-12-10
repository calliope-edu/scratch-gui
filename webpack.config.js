const defaultsDeep = require('lodash.defaultsdeep');
const fs = require('fs');
const path = require('path');
const webpack = require('webpack');

// Plugins
const CopyWebpackPlugin = require('copy-webpack-plugin');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const UglifyJsPlugin = require('uglifyjs-webpack-plugin');
const WorkboxPlugin = require('workbox-webpack-plugin');
const WebpackPwaManifest = require('webpack-pwa-manifest');

// PostCss
const autoprefixer = require('autoprefixer');
const postcssVars = require('postcss-simple-vars');
const postcssImport = require('postcss-import');

const assetsManifest = require('./src/assetsManifest.json');
const {buildInfo} = require('./scripts/build-info');

const STATIC_PATH = process.env.STATIC_PATH || '/static';

// Calliope Campus serves the editor itself, on its own origin under
// /editors/blocks/ (.github/workflows/campus-dist.yml). CAMPUS_DIST=1 builds it
// for that: scripts, chunks and assets load from PUBLIC_PATH, and the build has
// no service worker, web app manifest or source maps.
const CAMPUS_DIST = Boolean(process.env.CAMPUS_DIST);
const PUBLIC_PATH = process.env.PUBLIC_PATH || '';

// The Calliope connection widget's prebuilt script, served next to the editor
// as connection-widget/ for the editor on its own address
// (src/lib/connection-widget.js; docs/connection-widget.md). CONNECTION_WIDGET_DIR
// names a directory holding connection-widget.js: the calliope-build workflow
// builds it from the widget repository, locally it is a widget checkout's
// dist/bundle (pnpm build:bundle). Without it the editor runs without a
// device. Never in the Campus build: Campus has the widget itself.
const CONNECTION_WIDGET_DIR = !CAMPUS_DIST && process.env.CONNECTION_WIDGET_DIR ?
    path.resolve(process.env.CONNECTION_WIDGET_DIR) :
    null;

const base = {
    mode: process.env.NODE_ENV === 'production' ? 'production' : 'development',
    devtool: CAMPUS_DIST ? false : 'cheap-module-source-map',
    devServer: {
        disableHostCheck: true,
        contentBase: path.resolve(__dirname, 'build'),
        host: '0.0.0.0',
        port: process.env.PORT || 8601,
        https: fs.existsSync(path.resolve(__dirname, 'certs/localhost.pem')) ? {
            key: fs.readFileSync(path.resolve(__dirname, 'certs/localhost-key.pem')),
            cert: fs.readFileSync(path.resolve(__dirname, 'certs/localhost.pem'))
        } : false
    },
    output: {
        library: 'GUI',
        filename: '[name].js',
        chunkFilename: 'chunks/[name].js'
    },
    resolve: {
        symlinks: true
    },
    watchOptions: {
        ignored: [
            /node_modules([\\]+|\/)+(?!scratch-vm)/,
            /\scratch-vm([\\]+|\/)node_modules/
        ]
    },
    module: {
        rules: [
            {
                test: /\.jsx?$/,
                loader: 'babel-loader',
                include: [
                    path.resolve(__dirname, 'src'),
                    /node_modules[\\/]scratch-[^\\/]+[\\/]src/,
                    /node_modules[\\/]pify/,
                    /node_modules[\\/]@vernier[\\/]godirect/
                ],
                options: {
                    // Explicitly disable babelrc so we don't catch various config
                    // in much lower dependencies.
                    babelrc: false,
                    plugins: [
                        '@babel/plugin-syntax-dynamic-import',
                        '@babel/plugin-transform-async-to-generator',
                        '@babel/plugin-proposal-object-rest-spread',
                        [
                            'react-intl',
                            {
                                messagesDir: './translations/messages/'
                            }
                        ]
                    ],
                    presets: ['@babel/preset-env', '@babel/preset-react']
                }
            },
            {
                test: /\.css$/,
                use: [
                    {
                        loader: 'style-loader'
                    },
                    {
                        loader: 'css-loader',
                        options: {
                            modules: true,
                            importLoaders: 1,
                            localIdentName: '[name]_[local]_[hash:base64:5]',
                            camelCase: true
                        }
                    },
                    {
                        loader: 'postcss-loader',
                        options: {
                            ident: 'postcss',
                            plugins: function () {
                                return [
                                    postcssImport,
                                    postcssVars,
                                    autoprefixer
                                ];
                            }
                        }
                    }
                ]
            },
            {
                test: /\.hex$/,
                use: [
                    {
                        loader: 'url-loader',
                        options: {
                            limit: 16 * 1024
                        }
                    }
                ]
            }
        ]
    },
    optimization: {
        minimizer: [
            new UglifyJsPlugin({
                include: /\.min\.js$/
            })
        ]
    },
    plugins: [
        new CopyWebpackPlugin({
            patterns: [
                {
                    from: 'node_modules/scratch-blocks/media',
                    to: 'static/blocks-media/default'
                },
                {
                    from: 'node_modules/scratch-blocks/media',
                    to: 'static/blocks-media/high-contrast'
                },
                {
                    from: 'src/lib/themes/high-contrast/blocks-media',
                    to: 'static/blocks-media/high-contrast',
                    force: true
                },
                {
                    from: 'src/lib/themes/default/blocks-media',
                    to: 'static/blocks-media/default',
                    force: true
                }
            ]
        })
    ]
};

if (!process.env.CI) {
    base.plugins.push(new webpack.ProgressPlugin());
}

module.exports = [
    // to run editor examples
    defaultsDeep({}, base, {
        entry: {
            'lib.min': ['react', 'react-dom'],
            'gui': './src/playground/index.jsx',
            'blocksonly': './src/playground/blocks-only.jsx',
            'compatibilitytesting':
                './src/playground/compatibility-testing.jsx',
            'player': './src/playground/player.jsx',
            'render': './src/playground/render.js'
        },
        output: {
            path: path.resolve(__dirname, 'build'),
            filename: '[name].js',
            publicPath: PUBLIC_PATH
        },
        module: {
            rules: base.module.rules.concat([
                {
                    test: /\.(svg|png|wav|mp3|gif|jpg)$/,
                    loader: 'url-loader',
                    options: {
                        limit: 2048,
                        outputPath: 'static/assets/'
                    }
                }
            ])
        },
        optimization: {
            splitChunks: {
                chunks: 'all',
                name: 'lib.min',
                minSize: 20 * 1024 * 1024,
            },
            runtimeChunk: {
                name: 'lib.min'
            }
        },
        plugins: base.plugins.concat([
            new webpack.DefinePlugin({
                'process.env.NODE_ENV': `"${process.env.NODE_ENV}"`,
                'process.env.DEBUG': Boolean(process.env.DEBUG),
                'process.env.GA_ID': `"${process.env.GA_ID || 'UA-000000-01'}"`,
                // The build's version (src/lib/build-info.js, docs/build-info.md):
                // the same values the workflow writes to BUILD.json.
                'process.env.BUILD_INFO': JSON.stringify(JSON.stringify(buildInfo()))
            }),
            new HtmlWebpackPlugin({
                chunks: ['lib.min', 'gui'],
                template: 'src/playground/index.ejs',
                serviceWorker: !CAMPUS_DIST,
                title: 'Calliope mini'
            }),
            new HtmlWebpackPlugin({
                chunks: ['lib.min', 'blocksonly'],
                template: 'src/playground/index.ejs',
                serviceWorker: !CAMPUS_DIST,
                filename: 'blocks-only.html',
                title: 'Scratch 3.0 GUI: Blocks Only Example'
            }),
            new HtmlWebpackPlugin({
                chunks: ['lib.min', 'compatibilitytesting'],
                template: 'src/playground/index.ejs',
                serviceWorker: !CAMPUS_DIST,
                filename: 'compatibility-testing.html',
                title: 'Scratch 3.0 GUI: Compatibility Testing'
            }),
            new HtmlWebpackPlugin({
                chunks: ['lib.min', 'player'],
                template: 'src/playground/index.ejs',
                serviceWorker: !CAMPUS_DIST,
                filename: 'player.html',
                title: 'Scratch 3.0 GUI: Player Example'
            }),
            // Blocks to SVG for hosts that only show a program (render.js).
            new HtmlWebpackPlugin({
                chunks: ['lib.min', 'render'],
                template: 'src/playground/index.ejs',
                serviceWorker: !CAMPUS_DIST,
                filename: 'render.html',
                title: 'Calliope mini Blocks: Render'
            }),
            new CopyWebpackPlugin({
                patterns: [
                    {
                        from: 'static',
                        to: 'static'
                    }
                ]
            }),
            new CopyWebpackPlugin({
                patterns: [
                    {
                        from: 'extensions/**',
                        to: 'static',
                        context: 'src/examples'
                    }
                ]
            }),
            ...(CONNECTION_WIDGET_DIR ? [new CopyWebpackPlugin({
                patterns: [
                    {
                        from: 'connection-widget.{js,js.map}',
                        context: CONNECTION_WIDGET_DIR,
                        to: 'connection-widget'
                    }
                ]
            })] : []),
            new CopyWebpackPlugin({
                patterns: [
                    {
                        from: 'extension-worker.{js,js.map}',
                        context: 'node_modules/scratch-vm/dist/web',
                        noErrorOnMissing: true
                    }
                ]
            }),
            ...(CAMPUS_DIST ? [] : [new WorkboxPlugin.GenerateSW({
                clientsClaim: true,
                skipWaiting: true,
                additionalManifestEntries: assetsManifest,
                exclude: [/\.DS_Store/],
                maximumFileSizeToCacheInBytes: 32 * 1024 * 1024
            }),
            new WebpackPwaManifest({
                name: 'Calliope mini',
                short_name: 'Calliope mini',
                description: 'Extendable Scratch3 mod',
                background_color: '#ffffff',
                orientation: 'any',
                crossorigin: 'use-credentials',
                inject: true,
                ios: {
                    'apple-mobile-web-app-title': 'Calliope mini',
                    'apple-mobile-web-app-status-bar-style': 'default'
                },
                icons: [
                    {
                        src: path.resolve('static/pwa-icon.png'),
                        sizes: [96, 128, 192, 256, 384, 512] // multiple sizes
                    },
                    {
                        src: path.resolve('static/pwa-maskable_icon.png'),
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'maskable'
                    }
                ]
            })])
        ])
    })
].concat(
    process.env.NODE_ENV === 'production' || process.env.BUILD_MODE === 'dist'
        ? // export as library
          defaultsDeep({}, base, {
              target: 'web',
              entry: {
                  'scratch-gui': './src/index.js'
              },
              output: {
                  libraryTarget: 'umd',
                  path: path.resolve('dist'),
                  publicPath: `${STATIC_PATH}/`
              },
              externals: {
                  'react': 'react',
                  'react-dom': 'react-dom'
              },
              module: {
                  rules: base.module.rules.concat([
                      {
                          test: /\.(svg|png|wav|mp3|gif|jpg)$/,
                          loader: 'url-loader',
                          options: {
                              limit: 2048,
                              outputPath: 'static/assets/',
                              publicPath: `${STATIC_PATH}/assets/`
                          }
                      }
                  ])
              },
              optimization: {
                splitChunks: {
                    chunks: 'all',
                    name: 'lib.min',
                    minSize: 20 * 1024 * 1024,
                },
                runtimeChunk: {
                    name: 'lib.min'
                }
            },
              plugins: base.plugins.concat([
                  new CopyWebpackPlugin({
                      patterns: [
                          {
                              from: 'extension-worker.{js,js.map}',
                              context: 'node_modules/scratch-vm/dist/web',
                              noErrorOnMissing: true
                          }
                      ]
                  }),
                  // Include library JSON files for scratch-desktop to use for downloading
                  new CopyWebpackPlugin({
                      patterns: [
                          {
                              from: 'src/lib/libraries/*.json',
                              to: 'libraries',
                              flatten: true
                          }
                      ]
                  })
              ])
          })
        : []
);
