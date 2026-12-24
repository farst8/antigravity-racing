import * as THREE from 'three';
import { GpuClock } from './gpuClock';
import type { MirrorSource } from './wetRoad';

/** Muestras por píxel para suavizar bordes, las mismas que usa el navegador. */
const SAMPLES = 4;

/**
 * Dibuja la escena en una imagen propia, la copia a la pantalla y encima repasa las superficies mojadas, que
 * reflejan esa misma imagen. Con la pantalla partida lo hace una vez por franja, sobre la misma imagen.
 */
export class Stage {
  readonly mirror: MirrorSource;
  /** Superficies mojadas. Se dibujan sobre la imagen terminada. */
  readonly wet = new THREE.Scene();
  private readonly target: THREE.WebGLRenderTarget;
  private readonly screen = new THREE.Scene();
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly clock: GpuClock;
  /** Dibujos del último fotograma. */
  draws = 0;
  /** Partes iguales en que se divide la pantalla, y si van una encima de otra en vez de una al lado de otra. */
  private strips = 1;
  private stacked = false;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.clock = new GpuClock(renderer.getContext() as WebGL2RenderingContext);
    const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      samples: SAMPLES, depthTexture: depth, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8',
      generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.target.storeMultisampledDepthBuffer = false;
    // Three.js guarda en lineal lo que no va a la pantalla, y eso cambiaría cómo se suman las luces. Con esta
    // marca, la que usa para los visores, guarda los colores tal como se verán.
    Object.assign(this.target, { isXRRenderTarget: true });
    this.mirror = {
      image: { value: this.target.texture }, depth: { value: depth },
      viewProjection: { value: new THREE.Matrix4() }, lens: { value: new THREE.Vector2(-1, -1) }, follow: { value: 1 }, corner: { value: new THREE.Vector2() },
    };

    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const copy = new THREE.Mesh(triangle, new THREE.RawShaderMaterial({
      uniforms: { image: this.mirror.image, corner: this.mirror.corner }, depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3,
      vertexShader: 'in vec3 position; void main() { gl_Position = vec4( position, 1.0 ); }',
      fragmentShader: `precision highp float; uniform sampler2D image; uniform ivec2 corner; out vec4 color;
        void main() { color = vec4( texelFetch( image, ivec2( gl_FragCoord.xy ) - corner, 0 ).rgb, 1.0 ); }`,
    }));
    copy.frustumCulled = false;
    this.screen.add(copy);
  }

  dispose(): void { this.target.dispose(); }

  /** Lo que tardó la tarjeta gráfica en un fotograma reciente, en ms. */
  get gpuMs(): number { return this.clock.ms; }

  /** Tamaño de cada franja, en píxeles. */
  private get strip(): THREE.Vector2 {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    return this.stacked ? size.set(size.x, Math.floor(size.y / this.strips)) : size.set(Math.floor(size.x / this.strips), size.y);
  }

  /** Muestras por píxel para suavizar bordes. */
  set samples(count: number) {
    if (count === this.target.samples) return;
    this.target.samples = count;
    // La imagen se vuelve a pedir a la tarjeta gráfica al dibujar en ella.
    this.target.dispose();
  }

  resize(): void {
    const { x, y } = this.strip;
    this.target.setSize(x, y);
  }

  /** Reparte la pantalla. @param stacked una franja encima de otra; @returns la proporción de cada franja */
  split(strips: number, stacked: boolean): number {
    if (strips !== this.strips || stacked !== this.stacked) {
      this.strips = strips;
      this.stacked = stacked;
      this.resize();
    }
    return this.target.width / this.target.height;
  }

  /** Empieza un fotograma; después se pinta cada franja y se cierra con `end`. */
  begin(): void {
    this.draws = 0;
    this.clock.begin();
  }

  end(): void { this.clock.end(); }

  /** @param strip franja en la que se pinta, desde la izquierda o desde arriba */
  paint(scene: THREE.Scene, camera: THREE.PerspectiveCamera, strip = 0): void {
    const { renderer, mirror, target: { width, height } } = this, { info } = renderer, ratio = renderer.getPixelRatio();
    renderer.setRenderTarget(this.target);
    renderer.autoClear = true;
    renderer.render(scene, camera);
    this.draws += info.render.calls;
    renderer.setRenderTarget(null);
    renderer.autoClear = false;
    // En WebGL las filas se cuentan desde abajo.
    const { x, y } = this.stacked ? mirror.corner.value.set(0, (this.strips - 1 - strip) * height) : mirror.corner.value.set(strip * width, 0);
    renderer.setViewport(x / ratio, y / ratio, width / ratio, height / ratio);
    renderer.render(this.screen, this.flat);
    if (this.wet.children.length === 0) return;
    mirror.viewProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    mirror.lens.value.set(camera.projectionMatrix.elements[10], camera.projectionMatrix.elements[14]);
    this.wet.fog = scene.fog;
    renderer.render(this.wet, camera);
    this.draws += info.render.calls;
  }
}
