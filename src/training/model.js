import data from "./behavior.json" with { type: "json" };

export const recording = data.recording;
export const initialPositions = [[-2.22, -1.42], [2.22, -1.42]];
export const initialState = () => ({
  values: [0.5, 0.5],
  picks: [0, 0],
  previous: null,
  count: 0,
});

export function probabilities(state, enabled) {
  if (!enabled[0] || !enabled[1]) return enabled.map(Number);
  const [offset, repeat, value] = data.demonstrator.parameters;
  const previous = state.previous === null ? 0 : 2 * state.previous - 1;
  const logit = offset + repeat * previous + value * (state.values[1] - state.values[0]);
  const b = 1 / (1 + Math.exp(-logit));
  return [1 - b, b];
}

export function previewTrial(state, enabled, chances, random = Math.random) {
  if (!enabled.some(Boolean)) return null;
  const choice = random() >= probabilities(state, enabled)[0] && enabled[1] ? 1 : 0;
  return { choice, reward: Number(random() < chances[choice]), expected: state.values[choice] };
}

export function finishTrial(state, outcome, simulation) {
  const { choice, reward } = outcome;
  const values = [...state.values];
  const picks = [...state.picks];
  if (simulation) values[choice] += data.demonstrator.rate * (reward - values[choice]);
  picks[choice] += 1;
  return { values, picks, previous: choice, count: state.count + 1 };
}
