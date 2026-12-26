import * as THREE from 'three';
import { leafTexture } from './leafTexture';

/**
 * Caras planas con el dibujo de la maleza por encima, a dos tamaños para que no se vea la repetición: el suelo y las copas gigantes.
 * @param tile lo que mide el dibujo, en unidades
 */
export function brushMaterial(tile: number): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), brush = { value: leafTexture() }, size = { value: tile };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.brush = brush;
    shader.uniforms.tile = size;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSoil;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSoil = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D brush;\nuniform float tile;\nvarying vec3 vSoil;')
      .replace('#include <color_fragment>', `diffuseColor.rgb *= vColor.rgb;
  vec3 side = abs( cross( dFdx( vSoil ), dFdy( vSoil ) ) );
  vec2 soilAt = ( side.y * 1.3 > max( side.x, side.z ) ? vSoil.xz : side.x > side.z ? vSoil.zy : vSoil.xy ) / tile;
  diffuseColor.rgb *= 0.25 + 0.85 * texture2D( brush, soilAt ).r + 0.75 * texture2D( brush, soilAt.yx * 0.31 ).r;`);
  };
  return material;
}
