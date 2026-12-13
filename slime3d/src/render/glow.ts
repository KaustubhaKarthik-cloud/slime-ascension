import * as THREE from 'three';

/** A soft ball of light: hot centre fading to nothing. Shared by sparks, shots and orbs. */
export const GLOW_TEX = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.18, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.22)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
})();

/** A camera-facing halo of the given colour; size is its full width. */
export function halo(color: number, size: number, k = 1.4): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW_TEX, color: new THREE.Color(color).multiplyScalar(k), transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
  }));
  s.scale.setScalar(size);
  return s;
}
