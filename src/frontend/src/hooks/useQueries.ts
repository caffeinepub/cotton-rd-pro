import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { AppUser, CottonScan } from "../backend.d.ts";
import {
  type OfflineScan,
  getOfflineScans,
  removeOfflineScan,
  saveOfflineScan,
} from "../utils/offlineStorage";
import { useActor } from "./useActor";

export type { AppUser, CottonScan };

export function useGetAllScans() {
  const { actor, isFetching } = useActor();
  return useQuery<CottonScan[]>({
    queryKey: ["scans"],
    queryFn: async () => {
      // Start with offline scans
      const offlineScans = getOfflineScans();

      if (!actor) {
        // No backend — return offline scans only (as CottonScan shape)
        return offlineScans
          .map(offlineScanToCottonScan)
          .sort((a, b) => (b.timestamp > a.timestamp ? 1 : -1));
      }

      const backendScans = await actor.getAllScans();

      // Merge: prefer backend version when both have the same id
      const backendIds = new Set(backendScans.map((s) => s.id.toString()));
      const mergedOffline = offlineScans
        .filter((os) => !backendIds.has(os.id))
        .map(offlineScanToCottonScan);

      return [...backendScans, ...mergedOffline].sort((a, b) =>
        b.timestamp > a.timestamp ? 1 : -1,
      );
    },
    enabled: !isFetching,
  });
}

export function useGetScansByUser(userId: bigint | undefined) {
  const { actor, isFetching } = useActor();
  return useQuery<CottonScan[]>({
    queryKey: ["scans", "user", userId?.toString()],
    queryFn: async () => {
      if (!actor || userId === undefined) return [];
      const scans = await actor.getScansByUser(userId);
      return scans.sort((a, b) => (b.timestamp > a.timestamp ? 1 : -1));
    },
    enabled: !isFetching && userId !== undefined,
  });
}

function offlineScanToCottonScan(os: OfflineScan): CottonScan {
  return {
    id: BigInt(os.id),
    timestamp: BigInt(os.timestamp),
    rdValue: os.rdValue,
    plusBValue: os.plusBValue,
    grade: os.grade,
    note: os.note,
    companyName: os.companyName,
    lotNo: os.lotNo,
    prNo: os.prNo,
    userId: 0n,
  };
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
      companyName: string;
      lotNo: string;
      prNo: string;
      userId: bigint;
    }) => {
      if (!actor) {
        // Offline fallback — save to localStorage
        saveOfflineScan({
          id: scan.id.toString(),
          timestamp: scan.timestamp.toString(),
          rdValue: scan.rdValue,
          plusBValue: scan.plusBValue,
          grade: scan.grade,
          note: scan.note,
          companyName: scan.companyName,
          lotNo: scan.lotNo,
          prNo: scan.prNo,
        });
        return;
      }

      try {
        await actor.addScan(
          scan.id,
          scan.timestamp,
          scan.rdValue,
          scan.plusBValue,
          scan.grade,
          scan.note,
          scan.companyName,
          scan.lotNo,
          scan.prNo,
          scan.userId,
        );
      } catch {
        // Backend call failed — fall back to offline storage
        saveOfflineScan({
          id: scan.id.toString(),
          timestamp: scan.timestamp.toString(),
          rdValue: scan.rdValue,
          plusBValue: scan.plusBValue,
          grade: scan.grade,
          note: scan.note,
          companyName: scan.companyName,
          lotNo: scan.lotNo,
          prNo: scan.prNo,
        });
      }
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
    mutationFn: async (params: { id: bigint; requestingUserId: bigint }) => {
      if (!actor) throw new Error("Actor not available");
      await actor.deleteScan(params.id, params.requestingUserId);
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
    mutationFn: async (requestingUserId: bigint) => {
      if (!actor) throw new Error("Actor not available");
      await actor.clearAllScans(requestingUserId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["scans"] });
    },
  });
}

// ─── User management hooks ───────────────────────────────────────────────────

export function useListUsers() {
  const { actor, isFetching } = useActor();
  return useQuery<AppUser[]>({
    queryKey: ["users"],
    queryFn: async () => {
      if (!actor) return [];
      return actor.listUsers();
    },
    enabled: !isFetching,
  });
}

export function useGetUserById(userId: bigint | undefined) {
  const { actor, isFetching } = useActor();
  return useQuery<AppUser | null>({
    queryKey: ["users", userId?.toString()],
    queryFn: async () => {
      if (!actor || userId === undefined) return null;
      return actor.getUserById(userId);
    },
    enabled: !isFetching && userId !== undefined,
  });
}

export function useCreateUser() {
  const { actor } = useActor();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      name: string;
      pin: string;
      isAdmin: boolean;
      requestingUserId: bigint;
    }) => {
      if (!actor) throw new Error("Actor not available");
      return actor.createUser(
        params.name,
        params.pin,
        params.isAdmin,
        params.requestingUserId,
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });
}

export function useUpdateUserPin() {
  const { actor } = useActor();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      userId: bigint;
      newPin: string;
      requestingUserId: bigint;
    }) => {
      if (!actor) throw new Error("Actor not available");
      return actor.updateUserPin(
        params.userId,
        params.newPin,
        params.requestingUserId,
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });
}

export function useDeleteUser() {
  const { actor } = useActor();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      userId: bigint;
      requestingUserId: bigint;
    }) => {
      if (!actor) throw new Error("Actor not available");
      return actor.deleteUser(params.userId, params.requestingUserId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      queryClient.invalidateQueries({ queryKey: ["scans"] });
    },
  });
}

/**
 * On mount, attempt to push any locally-saved offline scans to the backend.
 * Removes each scan from localStorage after a successful push.
 */
export function useSyncOfflineScans() {
  const { actor, isFetching } = useActor();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!actor || isFetching) return;

    const offlineScans = getOfflineScans();
    if (offlineScans.length === 0) return;

    (async () => {
      let synced = 0;
      for (const scan of offlineScans) {
        try {
          await actor.addScan(
            BigInt(scan.id),
            BigInt(scan.timestamp),
            scan.rdValue,
            scan.plusBValue,
            scan.grade,
            scan.note,
            scan.companyName,
            scan.lotNo,
            scan.prNo,
            0n,
          );
          removeOfflineScan(scan.id);
          synced++;
        } catch {
          // Leave in offline storage for next sync attempt
        }
      }

      if (synced > 0) {
        queryClient.invalidateQueries({ queryKey: ["scans"] });
      }
    })();
  }, [actor, isFetching, queryClient]);
}
