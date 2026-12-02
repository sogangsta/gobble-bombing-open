import { chooseMove } from './ai.js';

self.onmessage = (e) => {
  const { id, state, level } = e.data;
  const move = chooseMove(state, level);
  self.postMessage({ id, move });
};
