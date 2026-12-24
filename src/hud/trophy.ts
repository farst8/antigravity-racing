const INK = '#07060d';
const METALS = [
  { base: '#ffc62a', light: '#fff0a8', dark: '#c47a08' },
  { base: '#cfd8ea', light: '#ffffff', dark: '#7f8cab' },
  { base: '#e08a4a', light: '#ffd2a6', dark: '#96481a' },
] as const;

/** Copa de oro, plata o bronce, con el mismo trazo que los retratos. @param rank puesto, de 1 a 3 */
export function trophy(rank: number): string {
  const { base, light, dark } = METALS[rank - 1];
  return `<svg class="trophy" viewBox="-50 -52 100 108" aria-hidden="true"><g stroke="${INK}" stroke-width="4.4" stroke-linejoin="round" stroke-linecap="round">
    <path d="M-28 -34C-52 -38 -50 4 -18 4M28 -34C52 -38 50 4 18 4" fill="none" stroke-width="13"/><path d="M-28 -34C-52 -38 -50 4 -18 4M28 -34C52 -38 50 4 18 4" fill="none" stroke="${base}" stroke-width="5"/>
    <path d="M-8 14L8 14L10 32L-10 32Z" fill="${dark}"/>
    <path d="M-31 -44L31 -44C32 -10 22 18 0 20C-22 18 -32 -10 -31 -44Z" fill="${base}"/>
    <path d="M12 -44L31 -44C32 -10 22 18 0 20C14 8 16 -18 12 -44Z" fill="${dark}" stroke="none"/><path d="M-24 -36C-24 -18 -19 -4 -13 3" fill="none" stroke="${light}" stroke-width="5.5"/>
    <path d="M-34 -48h68v9h-68z" fill="${light}"/>
    <path d="M-20 31h40l5 11h-50z" fill="${base}"/><path d="M-30 41h60v12h-60z" fill="#2b3040"/>
    <path d="M0 -31L4.6 -20.5L16 -19.6L7.4 -12L10 -1L0 -7L-10 -1L-7.4 -12L-16 -19.6L-4.6 -20.5Z" fill="${light}" stroke-width="3"/>
  </g></svg>`;
}
