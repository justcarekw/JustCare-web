import { useState, useEffect, useRef, useCallback } from "react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Check, Minimize2, Maximize2, X, RotateCcw, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type JobStatus = "pending" | "uploading" | "success" | "failed";

export interface UploadJob {
  id: string;
  label: string;
  status: JobStatus;
  error?: string;
}

interface BulkUploadProgressProps {
  jobs: UploadJob[];
  isRunning: boolean;
  onCancel: () => void;
  onRetryFailed: () => void;
  onClose: () => void;
}

export default function BulkUploadProgress({
  jobs,
  isRunning,
  onCancel,
  onRetryFailed,
  onClose,
}: BulkUploadProgressProps) {
  const [minimized, setMinimized] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const startTimeRef = useRef<number>(Date.now());

  const completed = jobs.filter((j) => j.status === "success").length;
  const failed = jobs.filter((j) => j.status === "failed").length;
  const total = jobs.length;
  const processed = completed + failed;
  const remaining = total - processed;
  const percent = total > 0 ? Math.round((processed / total) * 100) : 0;
  const isDone = !isRunning && processed === total;
  const hasFailed = failed > 0;

  // Estimated time remaining
  const [eta, setEta] = useState("");
  useEffect(() => {
    if (!isRunning || processed === 0) {
      setEta("--:--");
      return;
    }
    const elapsed = (Date.now() - startTimeRef.current) / 1000;
    const avgPerItem = elapsed / processed;
    const remainingSec = Math.round(avgPerItem * remaining);
    const mins = Math.floor(remainingSec / 60);
    const secs = remainingSec % 60;
    setEta(`${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`);
  }, [processed, remaining, isRunning]);

  useEffect(() => {
    if (isRunning) startTimeRef.current = Date.now();
  }, [isRunning]);

  // Prevent page close during upload
  useEffect(() => {
    if (!isRunning) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isRunning]);

  // Minimized floating bar
  if (minimized) {
    return (
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9999] bg-card border border-border shadow-2xl rounded-2xl px-4 py-3 flex items-center gap-3 min-w-[320px] max-w-[90vw]">
        {isRunning && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
        {isDone && !hasFailed && <Check className="w-4 h-4 text-green-500" />}
        {isDone && hasFailed && <AlertTriangle className="w-4 h-4 text-destructive" />}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 text-sm font-medium">
            <span>{isRunning ? "Uploading..." : "Upload Complete"}</span>
            <Badge variant="secondary" className="text-[10px]">{completed}/{total}</Badge>
            {hasFailed && <Badge variant="destructive" className="text-[10px]">{failed} failed</Badge>}
          </div>
          <Progress value={percent} className="h-1.5 mt-1" />
        </div>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMinimized(false)}>
          <Maximize2 className="w-3.5 h-3.5" />
        </Button>
      </div>
    );
  }

  return (
    <>
      {/* Backdrop - blocks all interaction behind */}
      {isRunning && (
        <div className="fixed inset-0 z-[9998] bg-black/60 backdrop-blur-sm" />
      )}

      {/* Modal */}
      <div className={cn(
        "fixed z-[9999] bg-card border border-border shadow-2xl rounded-2xl p-6 w-[90vw] max-w-md",
        isRunning ? "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" : "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      )}>
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-foreground flex items-center gap-2">
            {isRunning && <Loader2 className="w-5 h-5 animate-spin text-primary" />}
            {isDone && !hasFailed && <Check className="w-5 h-5 text-green-500" />}
            {isDone && hasFailed && <AlertTriangle className="w-5 h-5 text-destructive" />}
            {isRunning ? "Uploading Bookings..." : hasFailed ? "Upload Completed with Errors" : "Upload Complete!"}
          </h3>
          <div className="flex items-center gap-1">
            {isRunning && (
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMinimized(true)}>
                <Minimize2 className="w-3.5 h-3.5" />
              </Button>
            )}
            {isDone && (
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
                <X className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>

        {/* Progress bar */}
        <Progress value={percent} className="h-3 mb-3" />

        {/* Stats */}
        <div className="grid grid-cols-2 gap-2 text-sm mb-4">
          <div className="bg-muted/50 rounded-lg p-2 text-center">
            <p className="text-muted-foreground text-[11px]">Progress</p>
            <p className="font-bold text-foreground text-lg">{percent}%</p>
          </div>
          <div className="bg-muted/50 rounded-lg p-2 text-center">
            <p className="text-muted-foreground text-[11px]">ETA</p>
            <p className="font-bold text-foreground text-lg">{isRunning ? eta : "Done"}</p>
          </div>
          <div className="bg-muted/50 rounded-lg p-2 text-center">
            <p className="text-muted-foreground text-[11px]">Uploaded</p>
            <p className="font-bold text-green-600 text-lg">{completed} <span className="text-muted-foreground font-normal text-xs">/ {total}</span></p>
          </div>
          <div className="bg-muted/50 rounded-lg p-2 text-center">
            <p className="text-muted-foreground text-[11px]">Remaining</p>
            <p className="font-bold text-foreground text-lg">{remaining}</p>
          </div>
        </div>

        {/* Failed items */}
        {hasFailed && (
          <div className="mb-4 max-h-32 overflow-y-auto space-y-1 border border-destructive/20 rounded-lg p-2">
            <p className="text-xs font-medium text-destructive mb-1">{failed} Failed:</p>
            {jobs.filter(j => j.status === "failed").map(j => (
              <div key={j.id} className="text-xs text-muted-foreground flex items-start gap-1">
                <AlertTriangle className="w-3 h-3 text-destructive shrink-0 mt-0.5" />
                <span><strong>{j.label}</strong>: {j.error || "Unknown error"}</span>
              </div>
            ))}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2">
          {isRunning && (
            <>
              {!showCancelConfirm ? (
                <Button
                  variant="destructive"
                  className="flex-1 rounded-full"
                  onClick={() => setShowCancelConfirm(true)}
                >
                  Cancel Upload
                </Button>
              ) : (
                <div className="flex-1 space-y-2">
                  <p className="text-xs text-destructive text-center">
                    هل تريد إلغاء الرفع؟ سيتم حفظ ما تم رفعه فقط.
                  </p>
                  <div className="flex gap-2">
                    <Button variant="destructive" size="sm" className="flex-1 rounded-full" onClick={() => { setShowCancelConfirm(false); onCancel(); }}>
                      Yes, Cancel
                    </Button>
                    <Button variant="outline" size="sm" className="flex-1 rounded-full" onClick={() => setShowCancelConfirm(false)}>
                      Continue
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}

          {isDone && hasFailed && (
            <Button className="flex-1 rounded-full gap-2" onClick={onRetryFailed}>
              <RotateCcw className="w-4 h-4" /> Retry Failed ({failed})
            </Button>
          )}

          {isDone && (
            <Button variant={hasFailed ? "outline" : "default"} className="flex-1 rounded-full" onClick={onClose}>
              {hasFailed ? "Close" : "Done ✓"}
            </Button>
          )}
        </div>
      </div>
    </>
  );
}
