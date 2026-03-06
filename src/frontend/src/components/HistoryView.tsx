import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertTriangle,
  Database,
  Download,
  Loader2,
  RefreshCw,
  Trash2,
  WifiOff,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { AppUser } from "../backend.d.ts";
import {
  useClearAllScans,
  useDeleteScan,
  useGetAllScans,
  useGetScansByUser,
  useListUsers,
} from "../hooks/useQueries";
import {
  exportToCSV,
  formatTimestamp,
  getGradeColorClass,
} from "../utils/colorAnalysis";
import { getOfflineScans } from "../utils/offlineStorage";

interface HistoryViewProps {
  currentUser: AppUser;
}

export default function HistoryView({ currentUser }: HistoryViewProps) {
  const isAdmin = currentUser.isAdmin;

  // Admin: all scans with user filter; regular user: own scans only
  const allScansQuery = useGetAllScans();
  const userScansQuery = useGetScansByUser(
    !isAdmin ? currentUser.id : undefined,
  );
  const { data: users } = useListUsers();

  const activeQuery = isAdmin ? allScansQuery : userScansQuery;
  const { data: scans, isLoading, isError, refetch } = activeQuery;

  const deleteScan = useDeleteScan();
  const clearAll = useClearAllScans();
  const [deletingId, setDeletingId] = useState<bigint | null>(null);

  // Admin user filter
  const [filterUserId, setFilterUserId] = useState<string>("all");

  const offlineCount = getOfflineScans().length;

  const filteredScans = useMemo(() => {
    if (!scans) return [];
    if (!isAdmin || filterUserId === "all") return scans;
    return scans.filter((s) => s.userId.toString() === filterUserId);
  }, [scans, isAdmin, filterUserId]);

  const handleDelete = async (id: bigint) => {
    setDeletingId(id);
    try {
      await deleteScan.mutateAsync({ id, requestingUserId: currentUser.id });
      toast.success("Scan deleted");
    } catch {
      toast.error("Failed to delete scan");
    }
    setDeletingId(null);
  };

  const handleClearAll = async () => {
    try {
      await clearAll.mutateAsync(currentUser.id);
      toast.success("All scans cleared");
    } catch {
      toast.error("Failed to clear scans");
    }
  };

  const handleExport = () => {
    if (!filteredScans || filteredScans.length === 0) {
      toast.error("No scans to export");
      return;
    }
    exportToCSV(filteredScans);
    toast.success(`Exported ${filteredScans.length} scans to CSV`);
  };

  return (
    <div className="flex flex-col gap-4 pb-6">
      {/* Toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base font-bold text-foreground">
              Scan History
            </h2>
            {offlineCount > 0 && (
              <Badge
                variant="outline"
                className="gap-1 text-[10px] px-1.5 py-0 border-amber-500/40 bg-amber-500/10 text-amber-400 font-mono"
                title={`${offlineCount} scan${offlineCount > 1 ? "s" : ""} saved offline — will sync when connected`}
                data-ocid="history.offline.toast"
              >
                <WifiOff className="w-2.5 h-2.5" />
                {offlineCount} offline
              </Badge>
            )}
          </div>
          {filteredScans && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {filteredScans.length}{" "}
              {filteredScans.length === 1 ? "record" : "records"}
              {offlineCount > 0 && (
                <span className="text-amber-400/80">
                  {" "}
                  · {offlineCount} pending sync
                </span>
              )}
            </p>
          )}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleExport}
          disabled={!filteredScans || filteredScans.length === 0}
          className="gap-1.5 border-border hover:border-primary/50 text-xs"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </Button>

        {isAdmin && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                disabled={!scans || scans.length === 0 || clearAll.isPending}
                className="gap-1.5 border-border hover:border-destructive/50 text-xs text-muted-foreground hover:text-destructive"
              >
                {clearAll.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                Clear All
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="bg-card border-border">
              <AlertDialogHeader>
                <AlertDialogTitle className="font-display flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-destructive" />
                  Clear all scans?
                </AlertDialogTitle>
                <AlertDialogDescription className="text-muted-foreground">
                  This will permanently delete all {scans?.length ?? 0} scan
                  records. This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="border-border">
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleClearAll}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Delete All
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>

      {/* Admin: user filter */}
      {isAdmin && users && users.length > 1 && (
        <div className="rounded-lg border border-border bg-card/50 px-3 py-2.5 flex items-center gap-2.5">
          <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-wide shrink-0">
            Filter by User
          </span>
          <Select value={filterUserId} onValueChange={setFilterUserId}>
            <SelectTrigger
              className="h-7 text-xs border-border bg-secondary/30 flex-1"
              data-ocid="history.user.select"
            >
              <SelectValue placeholder="All Users" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Users</SelectItem>
              {users.map((u) => (
                <SelectItem key={u.id.toString()} value={u.id.toString()}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3" data-ocid="history.loading_state">
          {(["sk-a", "sk-b", "sk-c", "sk-d"] as const).map((skId) => (
            <div
              key={skId}
              className="rounded-xl border border-border bg-card p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-3 w-24 bg-muted" />
                  <div className="flex gap-4">
                    <Skeleton className="h-8 w-16 bg-muted" />
                    <Skeleton className="h-8 w-16 bg-muted" />
                  </div>
                  <Skeleton className="h-5 w-32 bg-muted rounded-full" />
                </div>
                <Skeleton className="h-8 w-8 rounded-lg bg-muted" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div
          className="rounded-xl border border-border bg-card p-8 text-center"
          data-ocid="history.error_state"
        >
          <AlertTriangle className="w-8 h-8 text-destructive mx-auto mb-3" />
          <p className="font-display font-semibold text-foreground mb-1">
            Failed to load scans
          </p>
          <p className="text-sm text-muted-foreground mb-4">
            Check your connection and try again.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            className="gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </Button>
        </div>
      ) : !filteredScans || filteredScans.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-xl border border-border bg-card p-10 text-center"
          data-ocid="history.empty_state"
        >
          <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-4">
            <Database className="w-7 h-7 text-muted-foreground" />
          </div>
          <p className="font-display font-bold text-foreground mb-1">
            No scans yet
          </p>
          <p className="text-sm text-muted-foreground max-w-xs mx-auto">
            {isAdmin && filterUserId !== "all"
              ? "No scans for the selected user."
              : "Calibrate and scan your first cotton sample to see results here."}
          </p>
        </motion.div>
      ) : (
        <AnimatePresence initial={false}>
          <div className="space-y-2">
            {filteredScans.map((scan, index) => {
              const scanUser = users?.find((u) => u.id === scan.userId);
              return (
                <motion.div
                  key={scan.id.toString()}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -20, scale: 0.95 }}
                  transition={{ delay: index * 0.03, duration: 0.25 }}
                  className="rounded-xl border border-border bg-card hover:bg-secondary/30 transition-colors overflow-hidden"
                  data-ocid={`history.item.${index + 1}`}
                >
                  <div className="px-4 py-3 flex items-start gap-3">
                    {/* Data columns */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className="text-[10px] text-muted-foreground font-mono">
                          {formatTimestamp(scan.timestamp)}
                        </span>
                        {isAdmin && scanUser && (
                          <span className="text-[10px] font-mono text-primary/70 bg-primary/10 border border-primary/20 rounded px-1.5 py-0">
                            {scanUser.name}
                          </span>
                        )}
                      </div>

                      {/* Company / Lot / PR details */}
                      {(scan.companyName || scan.lotNo || scan.prNo) && (
                        <div className="text-[10px] text-muted-foreground font-mono mb-2 flex flex-wrap gap-x-1.5 gap-y-0.5 leading-tight">
                          {scan.companyName && (
                            <span className="text-muted-foreground/80">
                              {scan.companyName}
                            </span>
                          )}
                          {scan.companyName && (scan.lotNo || scan.prNo) && (
                            <span className="text-border">·</span>
                          )}
                          {scan.lotNo && (
                            <span>
                              <span className="text-muted-foreground/60">
                                Lot:
                              </span>{" "}
                              {scan.lotNo}
                            </span>
                          )}
                          {scan.lotNo && scan.prNo && (
                            <span className="text-border">·</span>
                          )}
                          {scan.prNo && (
                            <span>
                              <span className="text-muted-foreground/60">
                                PR:
                              </span>{" "}
                              {scan.prNo}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex items-end gap-4 mb-2">
                        {/* Rd */}
                        <div>
                          <div className="text-[9px] text-muted-foreground uppercase tracking-widest font-mono mb-0.5">
                            Rd
                          </div>
                          <div className="font-mono-data text-2xl font-bold text-foreground leading-none">
                            {scan.rdValue.toFixed(1)}
                            <span className="text-xs text-muted-foreground ml-0.5">
                              %
                            </span>
                          </div>
                        </div>

                        <div className="w-px h-8 bg-border" />

                        {/* +b */}
                        <div>
                          <div className="text-[9px] text-muted-foreground uppercase tracking-widest font-mono mb-0.5">
                            +b
                          </div>
                          <div className="font-mono-data text-2xl font-bold text-foreground leading-none">
                            {scan.plusBValue.toFixed(1)}
                            <span className="text-xs text-muted-foreground ml-0.5">
                              b*
                            </span>
                          </div>
                        </div>
                      </div>

                      <Badge
                        variant="outline"
                        className={`text-xs px-2 py-0.5 border ${getGradeColorClass(scan.grade)}`}
                      >
                        {scan.grade}
                      </Badge>
                    </div>

                    {/* Delete button */}
                    <button
                      type="button"
                      onClick={() => handleDelete(scan.id)}
                      disabled={deletingId === scan.id}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50 shrink-0 mt-1"
                      aria-label="Delete scan"
                      data-ocid={`history.delete_button.${index + 1}`}
                    >
                      {deletingId === scan.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </AnimatePresence>
      )}
    </div>
  );
}
