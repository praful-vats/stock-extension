const fs = require('fs');
const path = require('path');

const buildDir = path.join(__dirname, 'build/static');
const jsDir = path.join(buildDir, 'js');
const cssDir = path.join(buildDir, 'css');
const manifestPath = path.join(__dirname, 'build/manifest.json');

function getLatestFile(dir, ext) {
  const files = fs.readdirSync(dir).filter(file => file.endsWith(ext));
  if (files.length === 0) return null;
  return `/static/${path.basename(dir)}/${files[0]}`;
}

function updateManifest() {
  if (!fs.existsSync(manifestPath)) {
    console.error('❌ manifest.json not found in build directory!');
    return;
  }

  let manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const jsFile = getLatestFile(jsDir, '.js');

  if (jsFile) manifest.content_scripts[0].js = [jsFile];
  // CSS is no longer injected - using Shadow DOM for isolation instead

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log('✅ manifest.json updated with latest JS and CSS files.');
}

updateManifest();
