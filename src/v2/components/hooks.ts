import { useCallback, useRef, useState, useSyncExternalStore } from "react";

const subscribeToNothing = () => () => {};

/** False on the server and while hydrating: what is kept in the browser does not exist there. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
}

/**
 * Like `useReducer`, but the new state is known as soon as the action is applied, to send it to
 * the room. Messages that arrive together are applied one after the other.
 */
export function useRefReducer<State, Action>(reducer: (state: State, action: Action) => State, init: () => State) {
  const [initial] = useState(init);
  const [state, setState] = useState(initial);
  const ref = useRef(initial);
  const apply = useCallback(
    (action: Action) => {
      const previous = ref.current;
      const next = reducer(previous, action);
      ref.current = next;
      setState(next);
      return { previous, next };
    },
    [reducer],
  );
  const read = useCallback(() => ref.current, []);
  return [state, apply, read] as const;
}
