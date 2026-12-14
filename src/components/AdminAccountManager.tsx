import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { PublicUser, UserRole } from '../types.ts';
import { formatRoleLabel, formatTimestamp } from '../utils/api.ts';
import {
  getDepartmentLabel,
  localAdminCreateUser,
  localAdminDeleteUser,
  localAdminListUsers,
  localAdminUpdateUser,
} from '../utils/localDb.ts';

interface AdminAccountManagerProps {
  user: PublicUser;
  token: string;
  onSessionUpdate?: (nextToken: string, nextUser: PublicUser) => void;
}

const ALL_ROLES: Array<{ value: UserRole; label: string }> = [
  { value: 'ADMIN', label: 'System Administrator / Security Owner' },
  { value: 'DOJ', label: 'DOJ Prosecutor' },
  { value: 'SUPREME_COURT', label: 'Supreme Court Justice' },
  { value: 'RTC', label: 'Regional Trial Court Judge' },
  { value: 'CIDG', label: 'CIDG Personnel' },
  { value: 'CITIZEN', label: 'Citizen / Visitor' },
];

export const AdminAccountManager: React.FC<AdminAccountManagerProps> = ({
  user,
  token,
  onSessionUpdate,
}) => {
  const [accounts, setAccounts] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add account form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('RTC');
  const [newBadgeId, setNewBadgeId] = useState('');
  const [newDiscordHandle, setNewDiscordHandle] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit account modal / inline editor
  const [editingUser, setEditingUser] = useState<PublicUser | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('CITIZEN');
  const [editBadgeId, setEditBadgeId] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editDiscordHandle, setEditDiscordHandle] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<PublicUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAccounts = useCallback(async () => {
    if (user.role !== 'ADMIN') return;
    setLoading(true);
    try {
      const list = await localAdminListUsers(token);
      setAccounts(list);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load workstation accounts.',
      });
    } finally {
      setLoading(false);
    }
  }, [token, user.role]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (roleFilter !== 'ALL' && acc.role !== roleFilter) return false;
      if (!q) return true;
      return (
        acc.displayName.toLowerCase().includes(q) ||
        acc.username.toLowerCase().includes(q) ||
        acc.badgeId.toLowerCase().includes(q) ||
        (acc.email || '').toLowerCase().includes(q) ||
        acc.role.toLowerCase().includes(q)
      );
    });
  }, [accounts, roleFilter, searchQuery]);

  const stats = useMemo(() => {
    const officials = accounts.filter((a) =>
      ['DOJ', 'SUPREME_COURT', 'RTC', 'CIDG'].includes(a.role)
    ).length;
    const admins = accounts.filter((a) => a.role === 'ADMIN').length;
    const citizens = accounts.filter((a) => a.role === 'CITIZEN').length;
    return { total: accounts.length, officials, admins, citizens };
  }, [accounts]);

  if (user.role !== 'ADMIN') {
    return (
      <div className="max-w-3xl mx-auto p-6 my-8 rounded-lg border border-red-200 bg-red-50 text-red-900 text-xs">
        Access Denied: Only System Administrators / Security Owner accounts may manage users and roles.
      </div>
    );
  }

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setCreating(true);
    try {
      const created = await localAdminCreateUser(token, {
        displayName: newDisplayName,
        username: newUsername,
        password: newPassword,
        role: newRole,
        badgeId: newBadgeId,
        discordHandle: newDiscordHandle,
        email: newEmail,
      });
      setNewDisplayName('');
      setNewUsername('');
      setNewPassword('');
      setNewBadgeId('');
      setNewDiscordHandle('');
      setNewEmail('');
      setShowAddForm(false);
      setFeedback({
        type: 'ok',
        text: `Account "${created.username}" (${formatRoleLabel(created.role)}) saved to localStorage.`,
      });
      await loadAccounts();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to create account.',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleQuickRoleChange = async (target: PublicUser, nextRole: UserRole) => {
    setFeedback(null);
    try {
      const res = await localAdminUpdateUser(token, target.id, { role: nextRole });
      if (res.updatedCurrentSession && onSessionUpdate) {
        onSessionUpdate(res.updatedCurrentSession.token, res.updatedCurrentSession.user);
      }
      setFeedback({
        type: 'ok',
        text: `Updated "${target.username}" role to ${formatRoleLabel(nextRole)}.`,
      });
      await loadAccounts();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update role.',
      });
    }
  };

  const openEditModal = (target: PublicUser) => {
    setEditingUser(target);
    setEditDisplayName(target.displayName);
    setEditUsername(target.username);
    setEditRole(target.role);
    setEditBadgeId(target.badgeId);
    setEditDepartment(target.department);
    setEditDiscordHandle(target.discordHandle);
    setEditEmail(target.email || '');
    setEditPassword('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setFeedback(null);
    setSavingEdit(true);
    try {
      const res = await localAdminUpdateUser(token, editingUser.id, {
        displayName: editDisplayName,
        username: editUsername,
        role: editRole,
        badgeId: editBadgeId,
        department: editDepartment,
        discordHandle: editDiscordHandle,
        email: editEmail,
        newPassword: editPassword.trim() ? editPassword : undefined,
      });
      if (res.updatedCurrentSession && onSessionUpdate) {
        onSessionUpdate(res.updatedCurrentSession.token, res.updatedCurrentSession.user);
      }
      setEditingUser(null);
      setEditPassword('');
      setFeedback({
        type: 'ok',
        text: `Saved changes for "${res.updatedUser.username}" (${formatRoleLabel(
          res.updatedUser.role
        )}).`,
      });
      await loadAccounts();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save account changes.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteUser) return;
    setFeedback(null);
    setDeleting(true);
    try {
      await localAdminDeleteUser(token, confirmDeleteUser.id);
      setFeedback({
        type: 'ok',
        text: `Deleted account "${confirmDeleteUser.username}".`,
      });
      setConfirmDeleteUser(null);
      await loadAccounts();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete account.',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="border-b border-stone-200 pb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-amber-800 font-semibold mb-1">
            Administrator Console · Local Browser Registry
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900 flex items-center gap-2.5">
            <Users className="w-6 h-6 text-[#132B5B]" />
            <span>Admin Account Manager</span>
          </h2>
          <p className="text-xs text-stone-600 mt-1">
            Add, edit, delete, or reassign user accounts, passwords, and judicial clearances
            directly in browser <code className="font-mono">localStorage</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAccounts()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 rounded-lg bg-white hover:bg-stone-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setFeedback(null);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-lg transition-colors"
          >
            {showAddForm ? <X className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>{showAddForm ? 'Close Add Form' : 'Add User Account'}</span>
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-lg border border-stone-200 bg-white">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Total Accounts
          </p>
          <p className="text-2xl font-bold text-stone-900 mt-1 tabular-nums">{stats.total}</p>
        </div>
        <div className="p-4 rounded-lg border border-stone-200 bg-white">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Agency Officials
          </p>
          <p className="text-2xl font-bold text-[#132B5B] mt-1 tabular-nums">{stats.officials}</p>
        </div>
        <div className="p-4 rounded-lg border border-stone-200 bg-white">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Administrators
          </p>
          <p className="text-2xl font-bold text-amber-800 mt-1 tabular-nums">{stats.admins}</p>
        </div>
        <div className="p-4 rounded-lg border border-stone-200 bg-white">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Citizens
          </p>
          <p className="text-2xl font-bold text-stone-700 mt-1 tabular-nums">{stats.citizens}</p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-stone-500 hover:text-stone-900"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Create New Account Panel */}
      {showAddForm && (
        <form
          onSubmit={handleCreateAccount}
          className="p-5 rounded-xl border border-stone-300 bg-[#FAF6EE] space-y-4"
        >
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <h3 className="font-serif text-lg font-semibold text-stone-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#132B5B]" />
              <span>Create New Workstation Account</span>
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Full Display Name *
              </label>
              <input
                type="text"
                required
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="e.g. Hon. Judge Santos"
                className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Username *
              </label>
              <input
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="e.g. judge.santos"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Password (min. 6 chars) *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Set login password"
                className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Assigned Role *
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                {ALL_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Badge / ID (Optional)
              </label>
              <input
                type="text"
                value={newBadgeId}
                onChange={(e) => setNewBadgeId(e.target.value)}
                placeholder="e.g. RTC-NCR-002"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Discord Handle / Email (Optional)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newDiscordHandle}
                  onChange={(e) => setNewDiscordHandle(e.target.value)}
                  placeholder="@handle.prrp"
                  className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-stone-300 rounded-lg"
                />
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="email@domain"
                  className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3.5 py-2 text-xs font-medium border border-stone-300 rounded-lg bg-white hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-lg disabled:opacity-60"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{creating ? 'Creating...' : 'Create Account'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by username, name, badge ID, or email..."
            className="w-full pl-9 pr-14 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1.5 text-[11px] font-medium text-stone-500 hover:text-stone-900"
            >
              Clear
            </button>
          )}
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
          className="px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
        >
          <option value="ALL">All Roles ({accounts.length})</option>
          {ALL_ROLES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>

      {/* Accounts Table */}
      <div className="border border-stone-200 rounded-xl bg-white overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#FAF6EE] border-b border-stone-200 text-stone-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Personnel / User</th>
                <th className="py-3 px-4 font-semibold">Username</th>
                <th className="py-3 px-4 font-semibold">Badge ID</th>
                <th className="py-3 px-4 font-semibold">Role Clearance</th>
                <th className="py-3 px-4 font-semibold">Created</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-stone-500">
                    No accounts matched your filter.
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((acc) => {
                  const isSelf = acc.id === user.id;
                  return (
                    <tr key={acc.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-stone-900 flex items-center gap-1.5">
                          <span>{acc.displayName}</span>
                          {isSelf && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-900 rounded">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {acc.department}
                          {acc.email ? ` · ${acc.email}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-stone-800">{acc.username}</td>
                      <td className="py-3 px-4 font-mono text-stone-600">{acc.badgeId}</td>
                      <td className="py-3 px-4">
                        <select
                          value={acc.role}
                          disabled={isSelf}
                          onChange={(e) =>
                            void handleQuickRoleChange(acc, e.target.value as UserRole)
                          }
                          className="px-2.5 py-1 text-xs border border-stone-300 rounded bg-white disabled:opacity-60"
                        >
                          {ALL_ROLES.map((r) => (
                            <option key={r.value} value={r.value}>
                              {formatRoleLabel(r.value)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-stone-500 whitespace-nowrap tabular-nums">
                        {formatTimestamp(acc.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(acc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-stone-300 rounded-md hover:bg-stone-100 text-stone-800"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => setConfirmDeleteUser(acc)}
                            title={
                              isSelf
                                ? 'Cannot delete active signed-in session'
                                : `Delete ${acc.username}`
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-red-200 rounded-md hover:bg-red-50 text-red-700 disabled:opacity-40"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Account Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg rounded-xl bg-white border border-stone-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-serif text-lg font-bold text-stone-900">
                  Edit User Account
                </h3>
                <p className="text-xs text-stone-500 font-mono">{editingUser.username}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-stone-400 hover:text-stone-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Assigned Role
                </label>
                <select
                  value={editRole}
                  disabled={editingUser.id === user.id}
                  onChange={(e) => {
                    const next = e.target.value as UserRole;
                    setEditRole(next);
                    setEditDepartment(getDepartmentLabel(next));
                  }}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white disabled:opacity-60"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Badge / ID
                </label>
                <input
                  type="text"
                  required
                  value={editBadgeId}
                  onChange={(e) => setEditBadgeId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Department Label
                </label>
                <input
                  type="text"
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Discord Handle
                </label>
                <input
                  type="text"
                  value={editDiscordHandle}
                  onChange={(e) => setEditDiscordHandle(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-stone-200">
                <label className="flex items-center gap-1.5 text-xs font-medium text-stone-700 mb-1">
                  <KeyRound className="w-3.5 h-3.5 text-[#132B5B]" />
                  <span>Reset / Set New Password (Optional, min. 6 chars)</span>
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 text-xs font-medium border border-stone-300 rounded-lg hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-lg disabled:opacity-60"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{savingEdit ? 'Saving...' : 'Save Account'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white border border-stone-200 shadow-2xl p-6 space-y-4">
            <h3 className="font-serif text-lg font-bold text-stone-900">
              Delete User Account?
            </h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Are you sure you want to delete{' '}
              <strong className="text-stone-900">{confirmDeleteUser.displayName}</strong> (
              <span className="font-mono">{confirmDeleteUser.username}</span>)? This removes the
              account and role from localStorage.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteUser(null)}
                className="px-4 py-2 text-xs font-medium border border-stone-300 rounded-lg hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white rounded-lg disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
