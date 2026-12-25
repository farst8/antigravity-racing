import * as THREE from 'three';

const FACE_SIZE = 512;

/**
 * Hace que una carrocería refleje la ciudad, más cuanto más rasante es la mirada.
 * @param blur niveles de desenfoque; @param facing brillo mirando de frente
 * @param tint por cuánto se multiplica el reflejo: una expresión del sombreador, si el material la calcula
 */
export function reflective(material: THREE.MeshLambertMaterial | THREE.MeshPhongMaterial, strength: number, blur: number, facing: number, tint = '1.0'): void {
  const chunk = THREE.ShaderChunk.envmap_fragment
    .replace('envMapRotation * reflectVec )', `envMapRotation * reflectVec, ${blur.toFixed(1)} )`)
    .replace('outgoingLight += envColor.xyz * specularStrength * reflectivity;',
      `outgoingLight += envColor.xyz * ${tint} * specularStrength * reflectivity * mix( ${facing.toFixed(2)}, 1.0, pow( 1.0 - abs( dot( cameraToFrag, worldNormal ) ), 2.5 ) );`);
  material.combine = THREE.AddOperation;
  material.reflectivity = strength;
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <envmap_fragment>', chunk);
  };
  material.customProgramCacheKey = () => `${material.type}.${blur}.${facing}.${before.toString().length}`;
}

/** Fotografía la ciudad en las seis direcciones desde un punto. Se hace una sola vez, al cargar. */
export function captureCity(renderer: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3): THREE.CubeTexture {
  const target = new THREE.WebGLCubeRenderTarget(FACE_SIZE, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, type: THREE.HalfFloatType });
  const camera = new THREE.CubeCamera(20, 30000, target);
  camera.position.copy(at);
  scene.add(camera);
  camera.update(renderer, scene);
  scene.remove(camera);
  return target.texture as THREE.CubeTexture;
}
