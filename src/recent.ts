// Display order stays stable when revisiting a request. Recency drives eviction
// and determines where to return when the active request closes.
export type Recent = { order: string[]; history: string[] };
export const limit = 5;
export function startSession(id: string): Recent {
  return { order: [id], history: [id] };
}
export function visit(state: Recent, id: string): Recent {
  if (state.history[0] === id) return state;
  const history = [id, ...state.history.filter((x) => x !== id)].slice(
    0,
    limit,
  );
  const order = state.order.filter((x) => history.includes(x));
  if (!order.includes(id)) order.push(id);
  return { order, history };
}
export function dismiss(state: Recent, id: string): Recent {
  return {
    order: state.order.filter((x) => x !== id),
    history: state.history.filter((x) => x !== id),
  };
}
