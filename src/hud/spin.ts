import type { Showroom } from '../rendering/showroom';

/** La nave que se enseña en grande también se gira arrastrándola, con el ratón o con el dedo. */
export function dragToSpin(stage: HTMLElement, showroom: Showroom, player: number): void {
  let x = 0, y = 0;
  stage.addEventListener('pointerdown', (event) => {
    stage.setPointerCapture(event.pointerId);
    x = event.clientX;
    y = event.clientY;
  });
  stage.addEventListener('pointermove', (event) => {
    if (!stage.hasPointerCapture(event.pointerId)) return;
    showroom.drag(player, event.clientX - x, event.clientY - y);
    x = event.clientX;
    y = event.clientY;
  });
}
