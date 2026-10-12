import { useRef } from "react";

// A background reload must never overwrite what the user just did. Every optimistic change calls edit(); every reload calls begin()
// before its requests and asks the returned function before applying its answer: it is stale if a newer reload started, or if the user
// changed something while it was in flight (the tap already shows the truth, the answer was read before it reached the server).
export function useFreshness() {
  const loads = useRef(0);
  const edits = useRef(0);
  return useRef({
    edit: () => { edits.current += 1; },
    begin: () => {
      const l = ++loads.current;
      const e = edits.current;
      return () => l === loads.current && e === edits.current;
    },
  }).current;
}
