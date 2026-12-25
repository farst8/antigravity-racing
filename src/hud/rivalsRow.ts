import type { Plan } from '../game/modes';
import { TRY_ALONE, TRY_RACE } from '../game/modes';
import type { Settings } from '../game/settings';
import { DIFFICULTIES } from '../race/difficulty';
import type { MenuRow } from './menu';

/**
 * Con quién se corre: el nivel de los rivales y, al probar lo que se está haciendo en Course Editor, también nadie.
 * @param turnTo se ha cambiado: con qué plan se correrá ahora
 */
export function rivalsRow(settings: Settings, plan: () => Plan, turnTo: (plan: Plan) => void, accept?: () => void): MenuRow {
  const alone = (): boolean => plan().making === true && plan().mode === 'trial', levels = DIFFICULTIES.length;
  return {
    label: 'Rivals', accept, value: () => (alone() ? 'None' : DIFFICULTIES[settings.difficulty].name), hidden: () => plan().mode === 'trial' && !alone(),
    change: (d) => {
      if (!plan().making) {
        settings.difficulty = (settings.difficulty + d + levels) % levels;
        turnTo(plan());
        return;
      }
      // «None» va delante del más fácil, y se da la vuelta por los dos lados.
      const at = ((alone() ? 0 : settings.difficulty + 1) + d + levels + 1) % (levels + 1);
      if (at > 0) settings.difficulty = at - 1;
      turnTo(at > 0 ? TRY_RACE : TRY_ALONE);
    },
  };
}
