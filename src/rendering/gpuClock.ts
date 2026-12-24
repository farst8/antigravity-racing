/** Medidas que pueden estar en marcha a la vez. La respuesta tarda unos fotogramas en llegar. */
const QUERIES = 8;

interface TimerExtension { readonly TIME_ELAPSED_EXT: number; readonly GPU_DISJOINT_EXT: number }

/** Mide cuánto trabaja la tarjeta gráfica en cada fotograma, sin hacerla esperar. No todos los navegadores lo permiten. */
export class GpuClock {
  /** Último tiempo conocido, en ms; 0 si no se puede medir. */
  ms = 0;
  private readonly timer: TimerExtension | null;
  private readonly free: WebGLQuery[] = [];
  private readonly waiting: WebGLQuery[] = [];
  private running = false;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExtension | null;
    if (this.timer) for (let i = 0; i < QUERIES; i++) this.free.push(gl.createQuery());
  }

  begin(): void {
    const { gl, timer, free, waiting } = this;
    if (!timer) return;
    this.collect(timer);
    const query = free.pop();
    if (!query) return;
    gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    waiting.push(query);
    this.running = true;
  }

  end(): void {
    if (!this.timer || !this.running) return;
    this.gl.endQuery(this.timer.TIME_ELAPSED_EXT);
    this.running = false;
  }

  private collect(timer: TimerExtension): void {
    const { gl, waiting, free } = this;
    while (waiting.length > 0 && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
      const query = waiting.shift()!, ns = gl.getQueryParameter(query, gl.QUERY_RESULT) as number;
      // Si la tarjeta cambió de ritmo a mitad de la medida, el dato no vale.
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) this.ms = ns / 1e6;
      free.push(query);
    }
  }
}
