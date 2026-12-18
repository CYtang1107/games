const fs = require('node:fs')
const js = require('esbuild').buildSync({
  entryPoints: ['sky.js'],
  bundle: true,
  minify: true,
  write: false,
}).outputFiles[0].text
fs.mkdirSync('dist', { recursive: true })
fs.writeFileSync(
  'dist/index.html',
  fs
    .readFileSync('shell.html', 'utf8')
    .replace(
      '/*game*/',
      () =>
        js +
        '\n/*\n' +
        fs.readFileSync('node_modules/three/LICENSE', 'utf8') +
        '\n*/',
    ),
)
