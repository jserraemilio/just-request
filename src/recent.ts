// Display order stays stable when revisiting a request. Recency determines where to return when the active request closes.
export type Recent = { order: string[]; history: string[] };
export function startSession(id: string): Recent {
  return { order: [id], history: [id] };
}
export function visit(state: Recent, id: string): Recent {
  if (state.history[0] === id) return state;
  const history = [id, ...state.history.filter((x) => x !== id)];
  const order = state.order.includes(id) ? state.order : [...state.order, id];
  return { order, history };
}
export function dismiss(state: Recent, id: string): Recent {
  return {
    order: state.order.filter((x) => x !== id),
    history: state.history.filter((x) => x !== id),
  };
}
