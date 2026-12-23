// Display order, focus history and recently closed requests are independent.
export type Recent = { order: string[]; history: string[]; closed: string[] };
export type CloseScope = "one" | "others" | "left" | "right" | "all";
export function startSession(id?: string): Recent {
  return { order: id ? [id] : [], history: id ? [id] : [], closed: [] };
}
export function visit(state: Recent, id: string): Recent {
  if (state.history[0] === id) return state;
  const history = [id, ...state.history.filter((x) => x !== id)];
  const order = state.order.includes(id) ? state.order : [...state.order, id];
  return { order, history, closed: state.closed.filter((x) => x !== id) };
}

// Closing tabs only affects navigation. A batch reopens in order of last use.
export function closeTabs(
  state: Recent,
  id: string,
  scope: CloseScope,
): Recent {
  const index = state.order.indexOf(id);
  if (index < 0) return state;
  const order = state.order.filter((_, i) => {
    switch (scope) {
      case "one":
        return i !== index;
      case "others":
        return i === index;
      case "left":
        return i >= index;
      case "right":
        return i <= index;
      case "all":
        return false;
    }
  });
  const retained = new Set(order);
  const history = state.history.filter((x) => retained.has(x));
  const closed = state.history.filter((x) => !retained.has(x));
  return { order, history, closed: [...closed, ...state.closed] };
}

// Deleted requests must also disappear from the reopen list.
export function dismiss(state: Recent, id: string): Recent {
  return {
    order: state.order.filter((x) => x !== id),
    history: state.history.filter((x) => x !== id),
    closed: state.closed.filter((x) => x !== id),
  };
}
