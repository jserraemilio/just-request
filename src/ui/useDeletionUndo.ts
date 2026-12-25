import { useLayoutEffect, useRef } from "react";
import { toast } from "sonner";
import type { Deletion } from "../deletion";

// Sonner retains a notification history. Its callbacks must never retain deleted
// tokens, bodies or a render's project after a notification is gone.
type Queue = Map<string, Deletion>;
function actions(
  id: string,
  queue: Queue,
  handler: { current: (d: Deletion) => boolean },
) {
  const release = () => {
    queue.delete(id);
  };
  return {
    id,
    duration: 8000,
    onDismiss: release,
    onAutoClose: release,
    action: {
      label: "Undo",
      onClick(event: React.MouseEvent) {
        const deletion = queue.get(id);
        if (!deletion) return;
        if (handler.current(deletion)) release();
        else {
          event.preventDefault();
          toast.error(
            "Restore the environment first to recover this variable.",
            { id: "missing-environment" },
          );
        }
      },
    },
  };
}
export function useDeletionUndo(
  session: number,
  restore: (d: Deletion) => boolean,
) {
  const queue = useRef<Queue>(new Map());
  const handler = useRef(restore);
  useLayoutEffect(() => {
    handler.current = restore;
  });
  useLayoutEffect(() => {
    const entries = queue.current;
    return () => {
      for (const id of entries.keys()) toast.dismiss(id);
      entries.clear();
      handler.current = () => false;
    };
  }, [session]);
  return (deleted: Deletion) => {
    const entries = queue.current;
    if (entries.size >= 3) {
      const oldest = entries.keys().next().value!;
      entries.delete(oldest);
      toast.dismiss(oldest);
    }
    const id = crypto.randomUUID();
    entries.set(id, deleted);
    const kind =
      deleted.kind === "request"
        ? "Request"
        : deleted.kind === "environment"
          ? "Environment"
          : "Variable";
    toast.success(
      `${kind} “${deleted.item.name}” deleted`,
      actions(id, entries, handler),
    );
  };
}
