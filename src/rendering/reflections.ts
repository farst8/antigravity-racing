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
      `outgoingLight += envColor.xyz * ${tint} * specularStrength * reflectivity * mix( ${facing.toFixed(2)}, 1.0, pow( max( 0.0, 1.0 - abs( dot( cameraToFrag, worldNormal ) ) ), 2.5 ) );`);
  material.combine = THREE.AddOperation;
  material.reflectivity = strength;
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <envmap_fragment>', chunk);
  };
  material.customProgramCacheKey = () => `${material.type}.${blur}.${facing}.${before.toString().length}`;
}

/**
 * Repasa la fotografía y borra los píxeles sin valor: una luz con un cálculo imposible (0/0, la raíz de un número negativo) deja alguno en ciertas
 * tarjetas gráficas, y al reducir la imagen cada uno se convierte en un cuadrado negro sobre el asfalto que la refleja.
 */
function sound(raw: THREE.Texture): THREE.Mesh {
  const box = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { raw: { value: raw } },
    vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * viewMatrix * vec4( position + cameraPosition, 1.0 ); }',
    fragmentShader: `
uniform samplerCube raw;
varying vec3 vWay;
void main() {
  vec3 color = textureCube( raw, vWay ).rgb;
  if ( any( isnan( color ) ) || any( isinf( color ) ) || !( dot( color, vec3( 1.0 ) ) < 3000.0 ) ) color = vec3( 0.0 );
  gl_FragColor = vec4( max( color, vec3( 0.0 ) ), 1.0 );
}`,
  }));
  // Se coloca sola alrededor de la cámara, así que no hay que descartarla por dónde esté.
  box.frustumCulled = false;
  return box;
}

/** Fotografía la ciudad en las seis direcciones desde un punto. Se hace una sola vez, al cargar. */
export function captureCity(renderer: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3): THREE.CubeTexture {
  const shoot = (target: THREE.WebGLCubeRenderTarget, what: THREE.Scene): void => {
    const camera = new THREE.CubeCamera(20, 30000, target);
    camera.position.copy(at);
    what.add(camera);
    camera.update(renderer, what);
    what.remove(camera);
  };
  const raw = new THREE.WebGLCubeRenderTarget(FACE_SIZE, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType });
  const clean = new THREE.WebGLCubeRenderTarget(FACE_SIZE, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, type: THREE.HalfFloatType });
  shoot(raw, scene);
  const box = sound(raw.texture), room = new THREE.Scene();
  room.add(box);
  shoot(clean, room);
  box.geometry.dispose();
  (box.material as THREE.Material).dispose();
  raw.dispose();
  return clean.texture as THREE.CubeTexture;
}
