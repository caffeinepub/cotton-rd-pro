import { Toaster } from "@/components/ui/sonner";
import { Camera, FileText, History, LogOut, Users } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import AdminPanel from "./components/AdminPanel";
import HistoryView from "./components/HistoryView";
import LoginScreen from "./components/LoginScreen";
import ReportView from "./components/ReportView";
import ScannerView from "./components/ScannerView";
import { AuthProvider, useAuth } from "./contexts/AuthContext";

type Tab = "scanner" | "history" | "report" | "users";

function MainApp() {
  const { currentUser, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("scanner");

  if (!currentUser) return null;

  const tabs: {
    id: Tab;
    label: string;
    icon: React.ReactNode;
    adminOnly?: boolean;
  }[] = [
    {
      id: "scanner",
      label: "Scanner",
      icon: <Camera className="w-3.5 h-3.5" />,
    },
    {
      id: "history",
      label: "History",
      icon: <History className="w-3.5 h-3.5" />,
    },
    {
      id: "report",
      label: "Report",
      icon: <FileText className="w-3.5 h-3.5" />,
    },
    {
      id: "users",
      label: "Users",
      icon: <Users className="w-3.5 h-3.5" />,
      adminOnly: true,
    },
  ];

  const visibleTabs = tabs.filter((t) => !t.adminOnly || currentUser.isAdmin);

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

          {/* User info + logout */}
          <div className="flex items-center gap-2">
            <div className="text-right">
              <p className="text-xs font-medium text-foreground leading-none">
                {currentUser.name}
              </p>
              {currentUser.isAdmin && (
                <p className="text-[9px] text-primary font-mono uppercase tracking-wider mt-0.5">
                  Admin
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={logout}
              data-ocid="header.logout.button"
              className="w-7 h-7 rounded-lg bg-secondary/50 hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Log out"
              title="Log out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Tab bar */}
        <div className="max-w-lg mx-auto px-4 pb-0 flex">
          {visibleTabs.map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              data-ocid={
                tab.id === "users" ? "nav.users.tab" : `nav.${tab.id}.tab`
              }
              className={`relative flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground/70"
              }`}
            >
              {tab.icon}
              {tab.label}
              {activeTab === tab.id && (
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
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
          >
            {activeTab === "scanner" ? (
              <ScannerView currentUser={currentUser} />
            ) : activeTab === "history" ? (
              <HistoryView currentUser={currentUser} />
            ) : activeTab === "report" ? (
              <ReportView currentUser={currentUser} />
            ) : activeTab === "users" && currentUser.isAdmin ? (
              <AdminPanel currentUser={currentUser} />
            ) : null}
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

function AppInner() {
  const { currentUser, isInitializing } = useAuth();

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-mesh flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center">
            <span className="font-display font-black text-primary text-base leading-none">
              Rd
            </span>
          </div>
          <p className="text-xs text-muted-foreground font-mono uppercase tracking-widest animate-pulse">
            Loading…
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginScreen />;
  }

  return <MainApp />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppInner />
    </AuthProvider>
  );
}
