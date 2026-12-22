import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";

type Res = { error: { message: string } | null };

/** Runs a write, shows the outcome and refreshes the lists it touches. */
export function useAction(keys: QueryKey[]) {
  const qc = useQueryClient();
  return async (run: () => PromiseLike<Res>, success?: string): Promise<boolean> => {
    try {
      const { error } = await run();
      if (error) {
        toast.error(friendly(error.message));
        return false;
      }
    } catch (e) {
      toast.error(e instanceof Error ? friendly(e.message) : "Something went wrong. Please try again.");
      return false;
    }
    await Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
    if (success) toast.success(success);
    return true;
  };
}

function friendly(message: string): string {
  return message || "Something went wrong. Please try again.";
}
