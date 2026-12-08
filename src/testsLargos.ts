// Tests largos (partidas completas, IA contra IA y equilibrio): solo se ejecutan con
// «npm run test:todo» (vitest --mode todo), para que «npm test» vaya rápido.
import { describe, it } from 'vitest';

export const TESTS_LARGOS = import.meta.env.MODE === 'todo';

/** Como `it`, pero solo con «npm run test:todo». */
export const itLargo = TESTS_LARGOS ? it : it.skip;

/** Como `describe`, pero solo con «npm run test:todo». */
export const describeLargo = TESTS_LARGOS ? describe : describe.skip;
