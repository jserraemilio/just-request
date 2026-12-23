// Display order, focus history and recently closed requests are independent.
export type Recent = {
  order: string[];
  history: string[];
  closed: string[];
  pinned: number;
};
export type CloseScope = "one" | "others" | "left" | "right" | "all";
export function startSession(id?: string): Recent {
  return {
    order: id ? [id] : [],
    history: id ? [id] : [],
    closed: [],
    pinned: 0,
  };
}
export function visit(state: Recent, id: string): Recent {
  if (state.history[0] === id) return state;
  const history = [id, ...state.history.filter((x) => x !== id)];
  const order = state.order.includes(id) ? state.order : [...state.order, id];
  return {
    ...state,
    order,
    history,
    closed: state.closed.filter((x) => x !== id),
  };
}

// The first pinned entries form a separate drag group. Toggling moves
// a tab to the boundary without touching the active request or its history.
export function togglePin(state: Recent, id: string): Recent {
  const index = state.order.indexOf(id);
  if (index < 0) return state;
  const unpin = index < state.pinned;
  const order = state.order.slice();
  order.splice(index, 1);
  order.splice(unpin ? state.pinned - 1 : state.pinned, 0, id);
  return { ...state, order, pinned: state.pinned + (unpin ? -1 : 1) };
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
    if (scope !== "one" && i < state.pinned) return true;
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
  return {
    order,
    history,
    pinned: state.pinned - Number(scope === "one" && index < state.pinned),
    closed: [...closed, ...state.closed],
  };
}

// Deleted requests must also disappear from the reopen list.
export function dismiss(state: Recent, id: string): Recent {
  const index = state.order.indexOf(id);
  return {
    pinned: state.pinned - Number(index >= 0 && index < state.pinned),
    order: state.order.filter((x) => x !== id),
    history: state.history.filter((x) => x !== id),
    closed: state.closed.filter((x) => x !== id),
  };
}
