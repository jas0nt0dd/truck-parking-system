"use client";

import { useEffect, useState } from "react";
import { Plus, ToggleLeft, ToggleRight, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import {
  fetchUsers,
  fetchTenants,
  createUser,
  setUserStatus,
  resetUserPassword,
  deleteUser,
  ManagedUser,
  type Tenant,
} from "@/lib/admin";
import { formatDateTime } from "@/lib/utils";
import { apiErrorMessage } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";

const EMPTY_FORM = { name: "", mobile: "", email: "", role: "gatekeeper" as const, password: "" };

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users,    setUsers]    = useState<ManagedUser[]>([]);
  const [tenants,  setTenants]  = useState<Record<string, Pick<Tenant, "name" | "status">>>({});
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);
  const columnCount = 6 + (currentUser?.is_root && !currentUser?.tenant_id ? 1 : 0);
  const [showForm, setShowForm] = useState(false);
  const [form,     setForm]     = useState(EMPTY_FORM);
  const [saving,   setSaving]   = useState(false);
  const [resetUser, setResetUser] = useState<ManagedUser | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const isPlatformAdmin = Boolean(currentUser?.is_root && !currentUser?.tenant_id);

  async function load() {
    setLoading(true);
    try { setUsers(await fetchUsers()); }
    catch (err) { setError(apiErrorMessage(err)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!currentUser?.is_root || currentUser?.tenant_id) return;

    async function loadTenants() {
      try {
        const tenantList = await fetchTenants();
        setTenants(Object.fromEntries(
          tenantList.map((tenant) => [tenant.id, { name: tenant.name, status: tenant.status }])
        ));
      } catch (err) {
        setError(apiErrorMessage(err, "Could not load tenant subscription statuses."));
      }
    }

    loadTenants();
  }, [currentUser]);

  function set<K extends keyof typeof EMPTY_FORM>(k: K, v: typeof EMPTY_FORM[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function handleCreate() {
    setSaving(true);
    setError(null);
    try {
      await createUser(form as any);
      setShowForm(false);
      setForm(EMPTY_FORM);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(u: ManagedUser) {
    try {
      const updated = await setUserStatus(u.id, !u.is_active);
      setUsers((list) => list.map((x) => (x.id === updated.id ? updated : x)));
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  function accountStatusFor(user: ManagedUser) {
    if (!user.is_active) return "User disabled";
    if (!isPlatformAdmin || !user.tenant_id) return "Active";

    const tenant = tenants[user.tenant_id];
    if (!tenant) return "Subscription status unavailable";
    return tenant.status === "active" ? "Active" : "Subscription disabled";
  }

  function handleResetPwd(u: ManagedUser) {
    setError(null);
    setResetUser(u);
    setResetPassword("");
    setResetPasswordConfirm("");
  }

  async function applyPasswordReset() {
    if (!resetUser) return;
    if (resetPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (resetPassword !== resetPasswordConfirm) {
      setError("Passwords do not match.");
      return;
    }

    setResetLoading(true);
    setError(null);
    try {
      await resetUserPassword(resetUser.id, resetPassword);
      setResetUser(null);
      setResetPassword("");
      setResetPasswordConfirm("");
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setResetLoading(false);
    }
  }

  async function handleDelete(u: ManagedUser) {
    if (!confirm(`Delete user ${u.name}? This cannot be undone.`)) return;
    try {
      await deleteUser(u.id);
      setUsers((list) => list.filter((x) => x.id !== u.id));
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-yard-900">Users</h1>
          <p className="mt-1 text-sm text-yard-500">
            User controls affect one person; disabling a subscription blocks everyone in that parking account.
          </p>
        </div>
        <Button onClick={() => setShowForm(true)} size="sm"><Plus size={16} /> Add User</Button>
      </div>

      {error && <p className="mb-4 rounded bg-warn-light px-4 py-3 text-sm text-warn">{error}</p>}

      {/* Temporary password modal */}
      {resetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="card w-full max-w-sm p-6 text-center">
            <h2 className="mb-2 text-base font-semibold">Reset password for {resetUser.name}</h2>
            <div className="space-y-4 text-left">
              <Field label="New password" required>
                <Input
                  type="password"
                  placeholder="Min 6 characters"
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                />
              </Field>
              <Field label="Confirm password" required>
                <Input
                  type="password"
                  placeholder="Repeat new password"
                  value={resetPasswordConfirm}
                  onChange={(e) => setResetPasswordConfirm(e.target.value)}
                />
              </Field>
            </div>
            <div className="mt-5 flex gap-2">
              <Button size="sm" className="flex-1" loading={resetLoading} onClick={applyPasswordReset}>
                Update Password
              </Button>
              <Button size="sm" variant="secondary" className="flex-1" onClick={() => setResetUser(null)}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Create user form */}
      {showForm && (
        <div className="card mb-6 p-5">
          <h2 className="mb-4 text-base font-semibold">New User</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name" required><Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Full name" /></Field>
            <Field label="Mobile" required><Input value={form.mobile} onChange={(e) => set("mobile", e.target.value)} type="tel" inputMode="numeric" placeholder="10-digit" /></Field>
            <Field label="Email"><Input value={form.email} onChange={(e) => set("email", e.target.value)} type="email" placeholder="Optional" /></Field>
            <Field label="Role" required>
              <select value={form.role} onChange={(e) => set("role", e.target.value as any)} className="input">
                <option value="gatekeeper">Gatekeeper</option>
                <option value="admin">Admin</option>
              </select>
            </Field>
            <Field label="Password" required>
              <Input value={form.password} onChange={(e) => set("password", e.target.value)} type="password" placeholder="Min 6 characters" />
            </Field>
          </div>
          <div className="mt-4 flex gap-2">
            <Button size="sm" onClick={handleCreate} loading={saving}>Create User</Button>
            <Button size="sm" variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
          </div>
        </div>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-yard-100 text-xs font-semibold uppercase tracking-wide text-yard-500">
              <th className="px-4 py-3 text-left">Name</th>
              {currentUser?.is_root && !currentUser?.tenant_id && (
                <th className="px-4 py-3 text-left">Tenant</th>
              )}
              <th className="px-4 py-3 text-left">Mobile</th>
              <th className="px-4 py-3 text-left">Role</th>
              <th className="px-4 py-3 text-left">Account Access</th>
              <th className="px-4 py-3 text-left">Created</th>
              <th className="px-4 py-3 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i} className="border-b border-yard-50">
                  {Array.from({ length: columnCount }).map((_, j) => (
                    <td key={j} className="px-4 py-3"><div className="h-4 w-20 animate-pulse rounded bg-yard-100" /></td>
                  ))}
                </tr>
              ))
            ) : users.length === 0 ? (
              <tr><td colSpan={columnCount} className="py-10 text-center text-yard-500">No users yet.</td></tr>
            ) : (
              users.map((u) => {
                const accountStatus = accountStatusFor(u);
                return (
                  <tr key={u.id} className="border-b border-yard-50 hover:bg-yard-50">
                    <td className="px-4 py-3 font-medium text-yard-900">
                      {u.name} {u.is_root && <span className="ml-1 text-xs text-signal">(Root)</span>}
                    </td>
                    {isPlatformAdmin && (
                      <td className="px-4 py-3 text-yard-700">
                        {u.tenant_id ? tenants[u.tenant_id]?.name ?? u.tenant_id : "Platform"}
                      </td>
                    )}
                    <td className="px-4 py-3 text-yard-700">{u.mobile}</td>
                    <td className="px-4 py-3 capitalize text-yard-700">{u.role}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        accountStatus === "Active" ? "bg-ok-light text-ok" : "bg-yard-100 text-yard-500"
                      }`}>
                        {accountStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-yard-500">{formatDateTime(u.created_at)}</td>
                    <td className="px-4 py-3">
                      {u.id !== currentUser?.id && (
                        <div className="flex gap-2">
                          <button onClick={() => toggleStatus(u)} title={u.is_active ? "Disable user" : "Enable user"} className="rounded p-1.5 text-yard-500 hover:bg-yard-100">
                            {u.is_active ? <ToggleRight size={16} className="text-ok" /> : <ToggleLeft size={16} />}
                          </button>
                          <button onClick={() => handleResetPwd(u)} title="Reset password" className="rounded p-1.5 text-yard-500 hover:bg-yard-100">
                            <KeyRound size={15} />
                          </button>
                          <button onClick={() => handleDelete(u)} title="Delete user" className="rounded p-1.5 text-red-600 hover:bg-red-50">
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
