import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CottonScan } from "../backend.d.ts";
import { useActor } from "./useActor";

export type { CottonScan };

export function useGetAllScans() {
  const { actor, isFetching } = useActor();
  return useQuery<CottonScan[]>({
    queryKey: ["scans"],
    queryFn: async () => {
      if (!actor) return [];
      const scans = await actor.getAllScans();
      return [...scans].sort((a, b) => (b.timestamp > a.timestamp ? 1 : -1));
    },
    enabled: !!actor && !isFetching,
  });
}

export function useAddScan() {
  const { actor } = useActor();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (scan: {
      id: bigint;
      timestamp: bigint;
      rdValue: number;
      plusBValue: number;
      grade: string;
      note: string;
    }) => {
      if (!actor) throw new Error("Actor not available");
      await actor.addScan(
        scan.id,
        scan.timestamp,
        scan.rdValue,
        scan.plusBValue,
        scan.grade,
        scan.note,
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["scans"] });
    },
  });
}

export function useDeleteScan() {
  const { actor } = useActor();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: bigint) => {
      if (!actor) throw new Error("Actor not available");
      await actor.deleteScan(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["scans"] });
    },
  });
}

export function useClearAllScans() {
  const { actor } = useActor();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!actor) throw new Error("Actor not available");
      await actor.clearAllScans();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["scans"] });
    },
  });
}
