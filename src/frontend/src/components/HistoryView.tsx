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
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertTriangle,
  Database,
  Download,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import {
  useClearAllScans,
  useDeleteScan,
  useGetAllScans,
} from "../hooks/useQueries";
import {
  exportToCSV,
  formatTimestamp,
  getGradeColorClass,
} from "../utils/colorAnalysis";

export default function HistoryView() {
  const { data: scans, isLoading, isError, refetch } = useGetAllScans();
  const deleteScan = useDeleteScan();
  const clearAll = useClearAllScans();
  const [deletingId, setDeletingId] = useState<bigint | null>(null);

  const handleDelete = async (id: bigint) => {
    setDeletingId(id);
    try {
      await deleteScan.mutateAsync(id);
      toast.success("Scan deleted");
    } catch {
      toast.error("Failed to delete scan");
    }
    setDeletingId(null);
  };

  const handleClearAll = async () => {
    try {
      await clearAll.mutateAsync();
      toast.success("All scans cleared");
    } catch {
      toast.error("Failed to clear scans");
    }
  };

  const handleExport = () => {
    if (!scans || scans.length === 0) {
      toast.error("No scans to export");
      return;
    }
    exportToCSV(scans);
    toast.success(`Exported ${scans.length} scans to CSV`);
  };

  return (
    <div className="flex flex-col gap-4 pb-6">
      {/* Toolbar */}
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <h2 className="font-display text-base font-bold text-foreground">
            Scan History
          </h2>
          {scans && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {scans.length} {scans.length === 1 ? "record" : "records"}
            </p>
          )}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleExport}
          disabled={!scans || scans.length === 0}
          className="gap-1.5 border-border hover:border-primary/50 text-xs"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </Button>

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
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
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
        <div className="rounded-xl border border-border bg-card p-8 text-center">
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
      ) : !scans || scans.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-xl border border-border bg-card p-10 text-center"
        >
          <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-4">
            <Database className="w-7 h-7 text-muted-foreground" />
          </div>
          <p className="font-display font-bold text-foreground mb-1">
            No scans yet
          </p>
          <p className="text-sm text-muted-foreground max-w-xs mx-auto">
            Calibrate and scan your first cotton sample to see results here.
          </p>
        </motion.div>
      ) : (
        <AnimatePresence initial={false}>
          <div className="space-y-2">
            {scans.map((scan, index) => (
              <motion.div
                key={scan.id.toString()}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20, scale: 0.95 }}
                transition={{ delay: index * 0.03, duration: 0.25 }}
                className="rounded-xl border border-border bg-card hover:bg-secondary/30 transition-colors overflow-hidden"
              >
                <div className="px-4 py-3 flex items-start gap-3">
                  {/* Data columns */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {formatTimestamp(scan.timestamp)}
                      </span>
                    </div>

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
                  >
                    {deletingId === scan.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        </AnimatePresence>
      )}
    </div>
  );
}
