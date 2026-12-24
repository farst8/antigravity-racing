/** Órdenes de conducción de un paso. Las puede generar un jugador, la IA o una prueba. */
export interface DriveInput {
  /** -1 izquierda, 1 derecha. */
  steer: number;
  /** -1 morro abajo, 1 morro arriba (solo en el aire). */
  pitch: number;
  accelerate: boolean;
  acceleratePressed: boolean;
  brake: boolean;
  boostPressed: boolean;
  strafeLeft: boolean;
  strafeRight: boolean;
  /** Pulsación en este paso: dos seguidas lanzan un ataque. */
  strafeLeftPressed: boolean;
  strafeRightPressed: boolean;
  /** Atajo de un solo botón para el giro. */
  spinPressed: boolean;
}

export const neutralInput = (): DriveInput => ({
  steer: 0, pitch: 0, accelerate: false, acceleratePressed: false,
  brake: false, boostPressed: false, strafeLeft: false, strafeRight: false,
  strafeLeftPressed: false, strafeRightPressed: false, spinPressed: false,
});
