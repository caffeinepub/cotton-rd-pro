import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  ChevronLeft,
  Delete,
  Loader2,
  Lock,
  User,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useListUsers } from "../hooks/useQueries";

const PIN_LENGTH = 4;

type LoginStep = "select-user" | "enter-pin";

export default function LoginScreen() {
  const { login } = useAuth();
  const { data: users, isLoading } = useListUsers();

  const [step, setStep] = useState<LoginStep>("select-user");
  const [selectedUserId, setSelectedUserId] = useState<bigint | null>(null);
  const [selectedUserName, setSelectedUserName] = useState("");
  const [pin, setPin] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [pinError, setPinError] = useState(false);

  const selectedUser = users?.find((u) => u.id === selectedUserId);

  const handleSelectUser = (userId: bigint, name: string) => {
    setSelectedUserId(userId);
    setSelectedUserName(name);
    setPin("");
    setPinError(false);
    setStep("enter-pin");
  };

  const handleBack = () => {
    setStep("select-user");
    setPin("");
    setPinError(false);
    setSelectedUserId(null);
  };

  const handlePinDigit = (digit: string) => {
    if (pin.length >= PIN_LENGTH) return;
    const newPin = pin + digit;
    setPin(newPin);
    setPinError(false);
    if (newPin.length === PIN_LENGTH) {
      handleLogin(newPin);
    }
  };

  const handlePinDelete = () => {
    setPin((prev) => prev.slice(0, -1));
    setPinError(false);
  };

  const handleLogin = async (pinValue: string) => {
    if (!selectedUserId || pinValue.length < PIN_LENGTH) return;
    setIsLoggingIn(true);
    const ok = await login(selectedUserId, pinValue);
    if (!ok) {
      setPin("");
      setPinError(true);
    }
    setIsLoggingIn(false);
  };

  const pinDisplay = Array.from({ length: PIN_LENGTH }, (_, i) =>
    i < pin.length ? "●" : "○",
  );

  const PAD_ROWS = [
    ["1", "2", "3"],
    ["4", "5", "6"],
    ["7", "8", "9"],
  ];

  return (
    <div className="min-h-screen bg-mesh flex flex-col items-center justify-center p-4">
      {/* Logo */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="flex flex-col items-center gap-3 mb-8"
      >
        <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center">
          <span className="font-display font-black text-primary text-xl leading-none">
            Rd
          </span>
        </div>
        <div className="text-center">
          <h1 className="font-display font-black text-2xl text-foreground tracking-tight">
            Cotton Rd Pro
          </h1>
          <p className="text-xs text-muted-foreground font-mono uppercase tracking-[0.2em] mt-0.5">
            HVI Color Grader
          </p>
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {step === "select-user" ? (
          /* ── User Selection ─────────────────────────────────────────────── */
          <motion.div
            key="select-user"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.25 }}
            className="w-full max-w-sm"
          >
            <div className="rounded-2xl border border-border bg-card panel-glow overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center gap-2">
                <Lock className="w-4 h-4 text-primary" />
                <h2 className="font-display font-bold text-sm text-foreground">
                  Select Your Account
                </h2>
              </div>

              {isLoading ? (
                <div
                  className="flex items-center justify-center py-12"
                  data-ocid="login.loading_state"
                >
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                </div>
              ) : !users || users.length === 0 ? (
                <div
                  className="px-5 py-10 text-center"
                  data-ocid="login.empty_state"
                >
                  <User className="w-8 h-8 text-muted-foreground mx-auto mb-3 opacity-40" />
                  <p className="font-display font-semibold text-foreground mb-1 text-sm">
                    No users found
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Contact your administrator to set up accounts.
                  </p>
                </div>
              ) : (
                <div className="p-3 flex flex-col gap-2">
                  {users.map((user, idx) => (
                    <motion.button
                      key={user.id.toString()}
                      type="button"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.05, duration: 0.2 }}
                      onClick={() => handleSelectUser(user.id, user.name)}
                      data-ocid={`login.user.item.${idx + 1}`}
                      className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl border border-border bg-secondary/20 hover:bg-secondary/50 hover:border-primary/40 transition-all text-left group"
                    >
                      <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0 group-hover:bg-primary/25 transition-colors">
                        <span className="font-display font-black text-primary text-sm leading-none">
                          {user.name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-foreground text-sm truncate">
                          {user.name}
                        </p>
                        {user.isAdmin && (
                          <p className="text-[10px] font-mono text-primary uppercase tracking-wider mt-0.5">
                            Administrator
                          </p>
                        )}
                      </div>
                      <ChevronLeft className="w-4 h-4 text-muted-foreground rotate-180 group-hover:text-primary transition-colors shrink-0" />
                    </motion.button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        ) : (
          /* ── PIN Entry ──────────────────────────────────────────────────── */
          <motion.div
            key="enter-pin"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.25 }}
            className="w-full max-w-xs"
          >
            <div className="rounded-2xl border border-border bg-card panel-glow overflow-hidden">
              {/* Header */}
              <div className="px-5 py-4 border-b border-border flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleBack}
                  className="w-7 h-7 rounded-lg bg-secondary/50 hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors shrink-0"
                  aria-label="Back to user selection"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0">
                    <span className="font-display font-black text-primary text-xs leading-none">
                      {selectedUserName.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div>
                    <p className="font-semibold text-foreground text-sm">
                      {selectedUserName}
                    </p>
                    {selectedUser?.isAdmin && (
                      <p className="text-[10px] font-mono text-primary uppercase tracking-wider">
                        Admin
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* PIN dots */}
              <div className="px-5 pt-6 pb-4 flex flex-col items-center gap-5">
                <div>
                  <p className="text-xs text-muted-foreground text-center mb-3 uppercase tracking-widest font-mono">
                    Enter PIN
                  </p>
                  <div className="flex gap-3 items-center justify-center">
                    {(["d0", "d1", "d2", "d3"] as const).map((dotId, i) => (
                      <motion.div
                        key={dotId}
                        animate={
                          pinError ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }
                        }
                        transition={{ duration: 0.35 }}
                        className={`w-10 h-10 rounded-full border-2 flex items-center justify-center text-lg font-bold transition-all ${
                          i < pin.length
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border text-muted-foreground/30"
                        }`}
                      >
                        {pinDisplay[i]}
                      </motion.div>
                    ))}
                  </div>

                  <AnimatePresence>
                    {pinError && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="flex items-center gap-1.5 mt-3 justify-center"
                        data-ocid="login.error_state"
                      >
                        <AlertCircle className="w-3.5 h-3.5 text-destructive" />
                        <p className="text-xs text-destructive font-medium">
                          Incorrect PIN. Try again.
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* PIN Pad */}
                <div className="flex flex-col gap-3 w-full">
                  {PAD_ROWS.map((row) => (
                    <div
                      key={row.join("")}
                      className="flex gap-3 justify-center"
                    >
                      {row.map((digit) => (
                        <motion.button
                          key={digit}
                          type="button"
                          whileTap={{ scale: 0.9 }}
                          onClick={() => handlePinDigit(digit)}
                          disabled={isLoggingIn || pin.length >= PIN_LENGTH}
                          data-ocid={`login.pin.${digit}.button`}
                          className="w-16 h-16 rounded-full border border-border bg-secondary/30 hover:bg-secondary/70 hover:border-primary/40 text-xl font-display font-black text-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed active:scale-90 select-none"
                          aria-label={`PIN digit ${digit}`}
                        >
                          {digit}
                        </motion.button>
                      ))}
                    </div>
                  ))}

                  {/* 0 row with delete */}
                  <div className="flex gap-3 justify-center">
                    <div className="w-16 h-16" />
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => handlePinDigit("0")}
                      disabled={isLoggingIn || pin.length >= PIN_LENGTH}
                      data-ocid="login.pin.0.button"
                      className="w-16 h-16 rounded-full border border-border bg-secondary/30 hover:bg-secondary/70 hover:border-primary/40 text-xl font-display font-black text-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed active:scale-90 select-none"
                      aria-label="PIN digit 0"
                    >
                      0
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={handlePinDelete}
                      disabled={isLoggingIn || pin.length === 0}
                      data-ocid="login.pin.button"
                      className="w-16 h-16 rounded-full border border-border bg-secondary/20 hover:bg-secondary/50 text-foreground transition-all disabled:opacity-30 disabled:cursor-not-allowed active:scale-90"
                      aria-label="Delete last digit"
                    >
                      <Delete className="w-5 h-5 mx-auto" />
                    </motion.button>
                  </div>
                </div>

                {/* Submit button (shown when all digits entered) */}
                <AnimatePresence>
                  {pin.length === PIN_LENGTH && !isLoggingIn && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      className="w-full"
                    >
                      <Button
                        className="w-full gap-2 amber-glow"
                        onClick={() => handleLogin(pin)}
                        data-ocid="login.submit.primary_button"
                      >
                        <Lock className="w-4 h-4" />
                        Sign In
                      </Button>
                    </motion.div>
                  )}
                  {isLoggingIn && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex items-center gap-2 text-sm text-muted-foreground"
                      data-ocid="login.loading_state"
                    >
                      <Loader2 className="w-4 h-4 animate-spin text-primary" />
                      Verifying…
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
        className="mt-8 text-center text-[10px] text-muted-foreground"
      >
        © {new Date().getFullYear()}.{" "}
        <a
          href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(window.location.hostname)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-primary transition-colors"
        >
          Built with ♥ using caffeine.ai
        </a>
      </motion.p>
    </div>
  );
}
