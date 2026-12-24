import * as THREE from 'three';
import { valueNoise } from '../math/noise';
import type { Theme } from './palette';

const SIZE = 256;
/** Alturas de las dos capas sobre las calles, y tamaño de su dibujo. */
const LAYERS = [{ height: 620, tile: 9000, opacity: 0.62 }, { height: 1180, tile: 14500, opacity: 0.36 }] as const;

/** Jirones que se repiten sin costuras. */
function shreds(): THREE.DataTexture {
  const noise = valueNoise(77), data = new Uint8Array(SIZE * SIZE * 4);
  // Se recorre un toro: así los bordes casan solos.
  const wrapped = (u: number, v: number, scale: number): number => {
    const mix = (p: number, q: number, t: number): number => p + (q - p) * t, x = u * scale, y = v * scale;
    return mix(mix(noise(x, y), noise(x - scale, y), u), mix(noise(x, y - scale), noise(x - scale, y - scale), u), v);
  };
  for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i += 4) {
    const u = x / SIZE, v = y / SIZE;
    const value = wrapped(u, v, 5) * 0.5 + wrapped(u, v, 11) * 0.3 + wrapped(u, v, 26) * 0.2;
    data.set([Math.round(Math.max(0, Math.min(1, value)) * 255), 0, 0, 255], i);
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Bruma del abismo: dos capas de jirones entre las torres, encendidas desde abajo por las calles que no se ven. */
export class AbyssMist {
  readonly group = new THREE.Group();
  private readonly time = { value: 0 };

  constructor(theme: Theme, ground: number, center: THREE.Vector2, size: number) {
    const relief = { value: shreds() }, { warm = 0, cold = 0 } = theme.smog ?? {};
    for (const { height, tile, opacity } of LAYERS) {
      const material = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { relief, time: this.time, warm: { value: new THREE.Color(warm) }, cold: { value: new THREE.Color(cold) } },
        vertexShader: `
varying vec3 vPlace;
void main() {
  vPlace = position;
  gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 );
}`,
        fragmentShader: `
uniform sampler2D relief;
uniform float time;
uniform vec3 warm;
uniform vec3 cold;
varying vec3 vPlace;
void main() {
  vec2 drift = time * vec2( 26.0, 11.0 );
  float wide = texture2D( relief, ( vPlace.xz + drift ) / ${tile.toFixed(1)} ).r;
  float fine = texture2D( relief, ( vPlace.zx - drift * 1.7 ) / ${(tile * 0.29).toFixed(1)} ).r;
  float body = wide * 0.68 + fine * 0.32, cover = smoothstep( 0.4, 0.68, body );
  // Los claros dejan pasar la luz de las calles; el cuerpo de la nube queda más oscuro.
  vec3 tint = mix( warm, cold, smoothstep( 0.35, 0.65, texture2D( relief, vPlace.xz / 38000.0 ).r ) );
  float away = distance( vPlace, cameraPosition );
  // De canto o a lo lejos se deshace: no debe verse que es una lámina.
  float grazing = smoothstep( 0.02, 0.2, abs( cameraPosition.y - vPlace.y ) / away );
  gl_FragColor = vec4( tint * ( 1.7 - 0.8 * body ), cover * ${opacity.toFixed(2)} * grazing * ( 1.0 - smoothstep( 9000.0, 20000.0, away ) ) );
  #include <colorspace_fragment>
}`,
      });
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2).translate(center.x, ground + height, center.y), material);
      sheet.matrixAutoUpdate = false;
      sheet.frustumCulled = false;
      this.group.add(sheet);
    }
  }

  animate(seconds: number): void { this.time.value = seconds; }
}
