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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  AlertTriangle,
  Key,
  Loader2,
  Shield,
  ShieldOff,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { AppUser } from "../backend.d.ts";
import { useAuth } from "../contexts/AuthContext";
import {
  useCreateUser,
  useDeleteUser,
  useGetAllScans,
  useListUsers,
  useUpdateUserPin,
} from "../hooks/useQueries";

interface AdminPanelProps {
  currentUser: AppUser;
}

function formatDate(ts: bigint): string {
  const ms = Number(ts / 1_000_000n);
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(ms));
}

function validatePin(pin: string): string | null {
  if (!/^\d{4}$/.test(pin)) return "PIN must be exactly 4 digits";
  return null;
}

// ── Add User Dialog ───────────────────────────────────────────────────────────

function AddUserDialog({
  onCreated,
  currentUserId,
}: { onCreated?: () => void; currentUserId: bigint }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [nameError, setNameError] = useState("");
  const [pinError, setPinError] = useState("");

  const createUser = useCreateUser();

  const handleSubmit = async () => {
    setNameError("");
    setPinError("");

    let hasError = false;
    if (!name.trim()) {
      setNameError("Name is required");
      hasError = true;
    }
    const pinErr = validatePin(pin);
    if (pinErr) {
      setPinError(pinErr);
      hasError = true;
    }
    if (hasError) return;

    try {
      await createUser.mutateAsync({
        name: name.trim(),
        pin,
        isAdmin,
        requestingUserId: currentUserId,
      });
      toast.success(`User "${name.trim()}" created`);
      setOpen(false);
      setName("");
      setPin("");
      setIsAdmin(false);
      onCreated?.();
    } catch {
      toast.error("Failed to create user");
    }
  };

  const handleOpenChange = (v: boolean) => {
    setOpen(v);
    if (!v) {
      setName("");
      setPin("");
      setIsAdmin(false);
      setNameError("");
      setPinError("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          size="sm"
          className="gap-1.5 text-xs amber-glow"
          data-ocid="admin.add_user.open_modal_button"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Add User
        </Button>
      </DialogTrigger>
      <DialogContent
        className="bg-card border-border sm:max-w-sm"
        data-ocid="admin.create_user.dialog"
      >
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-primary" />
            Add New User
          </DialogTitle>
          <DialogDescription className="text-muted-foreground text-xs">
            Create a new account. The user will log in with their name and a
            4-digit PIN.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-2">
          {/* Name */}
          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor="new-user-name"
              className="text-xs text-muted-foreground"
            >
              Full Name
            </Label>
            <Input
              id="new-user-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              placeholder="e.g. Ahmed Raza"
              className="h-9 text-sm bg-secondary/50 border-border/60"
              data-ocid="admin.create_user.input"
            />
            {nameError && (
              <p
                className="text-xs text-destructive"
                data-ocid="admin.create_user.error_state"
              >
                {nameError}
              </p>
            )}
          </div>

          {/* PIN */}
          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor="new-user-pin"
              className="text-xs text-muted-foreground"
            >
              4-Digit PIN
            </Label>
            <Input
              id="new-user-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pin}
              onChange={(e) =>
                setPin(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              placeholder="••••"
              className="h-9 text-sm bg-secondary/50 border-border/60 tracking-[0.4em]"
              data-ocid="admin.create_user.pin.input"
            />
            {pinError && <p className="text-xs text-destructive">{pinError}</p>}
          </div>

          {/* Admin toggle */}
          <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/20 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">
                Administrator
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Admins can manage users and see all scans
              </p>
            </div>
            <Switch
              checked={isAdmin}
              onCheckedChange={setIsAdmin}
              data-ocid="admin.create_user.admin.switch"
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setOpen(false)}
            className="border-border text-xs"
            data-ocid="admin.create_user.cancel_button"
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={createUser.isPending}
            className="text-xs gap-1.5"
            data-ocid="admin.create_user.submit_button"
          >
            {createUser.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <UserPlus className="w-3.5 h-3.5" />
            )}
            {createUser.isPending ? "Creating…" : "Create User"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Change PIN Dialog ─────────────────────────────────────────────────────────

function ChangePinDialog({
  user,
  idx,
  currentUserId,
}: {
  user: AppUser;
  idx: number;
  currentUserId: bigint;
}) {
  const [open, setOpen] = useState(false);
  const [newPin, setNewPin] = useState("");
  const [pinError, setPinError] = useState("");
  const updatePin = useUpdateUserPin();

  const handleSubmit = async () => {
    const err = validatePin(newPin);
    if (err) {
      setPinError(err);
      return;
    }
    try {
      await updatePin.mutateAsync({
        userId: user.id,
        newPin,
        requestingUserId: currentUserId,
      });
      toast.success(`PIN updated for ${user.name}`);
      setOpen(false);
      setNewPin("");
      setPinError("");
    } catch {
      toast.error("Failed to update PIN");
    }
  };

  const handleOpenChange = (v: boolean) => {
    setOpen(v);
    if (!v) {
      setNewPin("");
      setPinError("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          data-ocid={`admin.user.edit_button.${idx}`}
          className="w-7 h-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
          title={`Change PIN for ${user.name}`}
          aria-label={`Change PIN for ${user.name}`}
        >
          <Key className="w-3.5 h-3.5" />
        </button>
      </DialogTrigger>
      <DialogContent className="bg-card border-border sm:max-w-xs">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <Key className="w-4 h-4 text-primary" />
            Change PIN
          </DialogTitle>
          <DialogDescription className="text-muted-foreground text-xs">
            Set a new 4-digit PIN for <strong>{user.name}</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 py-1">
          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={`pin-${user.id}`}
              className="text-xs text-muted-foreground"
            >
              New PIN
            </Label>
            <Input
              id={`pin-${user.id}`}
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) => {
                setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                setPinError("");
              }}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              placeholder="••••"
              className="h-9 text-sm bg-secondary/50 border-border/60 tracking-[0.4em]"
            />
            {pinError && <p className="text-xs text-destructive">{pinError}</p>}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setOpen(false)}
            className="border-border text-xs"
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={updatePin.isPending}
            className="text-xs gap-1.5"
          >
            {updatePin.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : null}
            {updatePin.isPending ? "Saving…" : "Save PIN"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Main AdminPanel ───────────────────────────────────────────────────────────

export default function AdminPanel({ currentUser }: AdminPanelProps) {
  const { data: users, isLoading, isError } = useListUsers();
  const { data: allScans } = useGetAllScans();
  const deleteUser = useDeleteUser();
  const { logout } = useAuth();

  const [deletingId, setDeletingId] = useState<bigint | null>(null);

  // Count scans per user
  const scanCountByUser = useMemo(() => {
    const counts: Record<string, number> = {};
    if (!allScans) return counts;
    for (const scan of allScans) {
      const key = scan.userId.toString();
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [allScans]);

  const handleDelete = async (userId: bigint, userName: string) => {
    setDeletingId(userId);
    try {
      await deleteUser.mutateAsync({
        userId,
        requestingUserId: currentUser.id,
      });
      toast.success(`User "${userName}" deleted`);
      // If admin deletes their own account (shouldn't happen, but just in case)
      if (userId === currentUser.id) {
        logout();
      }
    } catch {
      toast.error("Failed to delete user");
    }
    setDeletingId(null);
  };

  return (
    <div className="flex flex-col gap-4 pb-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-base font-bold text-foreground flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" />
            User Management
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {users?.length ?? 0} account{users?.length !== 1 ? "s" : ""}{" "}
            registered
          </p>
        </div>
        <AddUserDialog currentUserId={currentUser.id} />
      </div>

      {/* Content */}
      {isLoading ? (
        <div
          className="flex items-center justify-center py-12"
          data-ocid="admin.loading_state"
        >
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : isError ? (
        <div
          className="rounded-xl border border-border bg-card p-8 text-center"
          data-ocid="admin.error_state"
        >
          <AlertTriangle className="w-8 h-8 text-destructive mx-auto mb-3" />
          <p className="font-display font-semibold text-foreground mb-1">
            Failed to load users
          </p>
          <p className="text-sm text-muted-foreground">
            Check your connection and try again.
          </p>
        </div>
      ) : !users || users.length === 0 ? (
        <div
          className="rounded-xl border border-border bg-card p-10 text-center"
          data-ocid="admin.empty_state"
        >
          <Users className="w-8 h-8 text-muted-foreground mx-auto mb-3 opacity-40" />
          <p className="font-display font-bold text-foreground mb-1">
            No users yet
          </p>
          <p className="text-sm text-muted-foreground">
            Add the first user to get started.
          </p>
        </div>
      ) : (
        <AnimatePresence initial={false}>
          <div className="flex flex-col gap-2">
            {users.map((user, idx) => {
              const scanCount = scanCountByUser[user.id.toString()] ?? 0;
              const isSelf = user.id === currentUser.id;

              return (
                <motion.div
                  key={user.id.toString()}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -16, scale: 0.96 }}
                  transition={{ delay: idx * 0.04, duration: 0.2 }}
                  data-ocid={`admin.user.item.${idx + 1}`}
                  className="rounded-xl border border-border bg-card px-4 py-3 flex items-center gap-3"
                >
                  {/* Avatar */}
                  <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0">
                    <span className="font-display font-black text-primary text-sm leading-none">
                      {user.name.charAt(0).toUpperCase()}
                    </span>
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-foreground text-sm truncate">
                        {user.name}
                      </span>
                      {isSelf && (
                        <Badge
                          variant="outline"
                          className="text-[9px] px-1.5 py-0 border-primary/30 bg-primary/10 text-primary font-mono"
                        >
                          You
                        </Badge>
                      )}
                      {user.isAdmin ? (
                        <Badge
                          variant="outline"
                          className="text-[9px] px-1.5 py-0 border-amber-500/30 bg-amber-500/10 text-amber-400 font-mono flex items-center gap-1"
                        >
                          <Shield className="w-2.5 h-2.5" />
                          Admin
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-[9px] px-1.5 py-0 border-muted-foreground/20 bg-muted/10 text-muted-foreground font-mono flex items-center gap-1"
                        >
                          <ShieldOff className="w-2.5 h-2.5" />
                          User
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-0.5">
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {scanCount} scan{scanCount !== 1 ? "s" : ""}
                      </span>
                      <span className="text-border text-[10px]">·</span>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        Joined {formatDate(user.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    <ChangePinDialog
                      user={user}
                      idx={idx + 1}
                      currentUserId={currentUser.id}
                    />

                    {!isSelf && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <button
                            type="button"
                            disabled={deletingId === user.id}
                            data-ocid={`admin.user.delete_button.${idx + 1}`}
                            className="w-7 h-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-40"
                            title={`Delete ${user.name}`}
                            aria-label={`Delete ${user.name}`}
                          >
                            {deletingId === user.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </AlertDialogTrigger>
                        <AlertDialogContent className="bg-card border-border">
                          <AlertDialogHeader>
                            <AlertDialogTitle className="font-display flex items-center gap-2">
                              <AlertTriangle className="w-5 h-5 text-destructive" />
                              Delete user?
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-muted-foreground">
                              This will permanently delete{" "}
                              <strong className="text-foreground">
                                {user.name}
                              </strong>{" "}
                              and all their scan records. This cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel className="border-border text-xs">
                              Cancel
                            </AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleDelete(user.id, user.name)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 text-xs"
                            >
                              Delete User
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </AnimatePresence>
      )}

      {/* Info banner */}
      <div className="rounded-lg border border-border/50 bg-secondary/10 px-4 py-3 flex items-start gap-2.5">
        <Shield className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          Default admin account uses PIN{" "}
          <span className="font-mono text-foreground">0000</span>. Change it
          immediately for production use.
        </p>
      </div>
    </div>
  );
}
