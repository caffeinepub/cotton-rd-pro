import { Toaster } from "@/components/ui/sonner";
import { Camera, History } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import HistoryView from "./components/HistoryView";
import ScannerView from "./components/ScannerView";

type Tab = "scanner" | "history";

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>("scanner");

  return (
    <div className="min-h-screen bg-mesh flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {/* Logo mark */}
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center shrink-0">
              <span className="font-display font-black text-primary-foreground text-xs leading-none">
                Rd
              </span>
            </div>
            <div>
              <h1 className="font-display font-black text-sm text-foreground leading-none tracking-tight">
                Cotton Rd Pro
              </h1>
              <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-mono mt-0.5">
                HVI Color Grader
              </p>
            </div>
          </div>

          {/* Calibration indicator in header */}
          <div className="flex items-center gap-1.5">
            <div
              className="w-1.5 h-1.5 rounded-full bg-muted-foreground/40"
              id="cal-dot"
            />
            <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-wide">
              v1.0
            </span>
          </div>
        </div>

        {/* Tab bar */}
        <div className="max-w-lg mx-auto px-4 pb-0 flex">
          {(["scanner", "history"] as Tab[]).map((tab) => (
            <button
              type="button"
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`relative flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium transition-colors capitalize ${
                activeTab === tab
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground/70"
              }`}
            >
              {tab === "scanner" ? (
                <Camera className="w-3.5 h-3.5" />
              ) : (
                <History className="w-3.5 h-3.5" />
              )}
              {tab === "scanner" ? "Scanner" : "History"}
              {activeTab === tab && (
                <motion.div
                  layoutId="tab-indicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-t-full"
                  transition={{ type: "spring", stiffness: 400, damping: 35 }}
                />
              )}
            </button>
          ))}
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 max-w-lg mx-auto w-full px-4 pt-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: activeTab === "scanner" ? -12 : 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: activeTab === "scanner" ? 12 : -12 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
          >
            {activeTab === "scanner" ? <ScannerView /> : <HistoryView />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="max-w-lg mx-auto w-full px-4 py-4 mt-auto">
        <p className="text-center text-[10px] text-muted-foreground">
          © {new Date().getFullYear()}.{" "}
          <a
            href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(window.location.hostname)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-primary transition-colors"
          >
            Built with ♥ using caffeine.ai
          </a>
        </p>
      </footer>

      <Toaster
        theme="dark"
        position="bottom-center"
        toastOptions={{
          style: {
            background: "oklch(0.18 0.012 248)",
            border: "1px solid oklch(0.28 0.015 250)",
            color: "oklch(0.94 0.01 240)",
          },
        }}
      />
    </div>
  );
}
