// Patch Cesium 1.140 _createTileImagerySkeletons crash:
// "can't access property 'west', e is undefined".
//
// The bundled minified Cesium 1.140 lacks three `defined(clippedImageryRectangle)`
// guards that current Cesium main has inside _createTileImagerySkeletons. When a
// base imagery layer's rectangle does not cover a terrain tile (e.g. the local
// Shanghai basemap while the camera pans/zooms out beyond it), Rectangle.intersection
// returns undefined and the render loop stops. This script rewrites the three
// spots to match upstream behavior, and is safe to run repeatedly.
//
// Wired via npm scripts: "postinstall" and after "vite build" in "build".
import { readFileSync, writeFileSync, existsSync } from 'fs';

const REPLACEMENTS = [
  [
    'b.rectangleToNativeRectangle(G,G),b.rectangleToNativeRectangle(s,s),v=b.tileXYToNativeRectangle.bind(b)',
    'l(G)&&b.rectangleToNativeRectangle(G,G),b.rectangleToNativeRectangle(s,s),v=b.tileXYToNativeRectangle.bind(b)',
  ],
  [
    '!this.isBaseLayer()&&Math.abs(G.west-V.west)>=_&&(X=Math.min(1,(G.west-V.west)/V.width))',
    '!this.isBaseLayer()&&l(G)&&Math.abs(G.west-V.west)>=_&&(X=Math.min(1,(G.west-V.west)/V.width))',
  ],
  [
    '!this.isBaseLayer()&&Math.abs(G.north-V.north)>=S&&(N=Math.max(0,(G.north-V.south)/V.height))',
    '!this.isBaseLayer()&&l(G)&&Math.abs(G.north-V.north)>=S&&(N=Math.max(0,(G.north-V.south)/V.height))',
  ],
  // CesiumUnminified (dev) readable variants
  [
    `imageryTilingScheme.rectangleToNativeRectangle(
        clippedImageryRectangle,
        clippedImageryRectangle
      );`,
    `if (defined_default(clippedImageryRectangle)) {
        imageryTilingScheme.rectangleToNativeRectangle(
          clippedImageryRectangle,
          clippedImageryRectangle
        );
      }`,
  ],
  [
    'if (!this.isBaseLayer() && Math.abs(clippedImageryRectangle.west - terrainRectangle.west) >= veryCloseX) {',
    'if (!this.isBaseLayer() && defined_default(clippedImageryRectangle) && Math.abs(clippedImageryRectangle.west - terrainRectangle.west) >= veryCloseX) {',
  ],
  [
    'if (!this.isBaseLayer() && Math.abs(clippedImageryRectangle.north - terrainRectangle.north) >= veryCloseY) {',
    'if (!this.isBaseLayer() && defined_default(clippedImageryRectangle) && Math.abs(clippedImageryRectangle.north - terrainRectangle.north) >= veryCloseY) {',
  ],
];

const targets = process.argv.slice(2).filter(existsSync);
for (const path of targets) {
  let s = readFileSync(path, 'utf8');
  let changed = 0;
  for (const [oldStr, newStr] of REPLACEMENTS) {
    if (s.includes(newStr)) { changed++; continue; } // already patched
    const count = s.split(oldStr).length - 1;
    if (count === 1) { s = s.replace(oldStr, newStr); changed++; }
  }
  if (changed) writeFileSync(path, s);
  console.log(`[patch-cesium] ${path}: ${changed}/3 guards ensured`);
}
if (!targets.length) console.log('[patch-cesium] no Cesium.js found, skipped');
