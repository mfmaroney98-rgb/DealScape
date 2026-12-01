import { useState } from 'react';
import { organizationService } from '../services/organizationService';
import {
  Users,
  Loader2,
  AlertCircle,
  UserPlus,
  Trash2,
  Mail,
  Briefcase,
  User
} from 'lucide-react';

/**
 * Shared organization user management section (add member form + members list).
 */
export default function OrganizationUsersSection({
  orgId,
  userId,
  organizationName,
  role = 'seller',
  orgUsers = [],
  onOrgUsersChange
}) {
  const [newUser, setNewUser] = useState({
    firstName: '',
    lastName: '',
    title: '',
    email: ''
  });
  const [addingUser, setAddingUser] = useState(false);
  const [removingUserId, setRemovingUserId] = useState(null);
  const [userError, setUserError] = useState(null);
  const [userSuccess, setUserSuccess] = useState(null);

  const handleNewUserChange = (e) => {
    const { name, value } = e.target;
    setNewUser((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    if (!newUser.firstName.trim() || !newUser.lastName.trim() || !newUser.email.trim()) return;

    setAddingUser(true);
    setUserError(null);
    setUserSuccess(null);

    try {
      const created = await organizationService.addOrganizationUser(orgId, {
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        title: newUser.title,
        email: newUser.email,
        role
      });

      onOrgUsersChange((prev) =>
        [...prev, created].sort((a, b) => {
          const aName = (a.first_name || a.name || a.email || '').trim().toLowerCase();
          const bName = (b.first_name || b.name || b.email || '').trim().toLowerCase();
          return aName.localeCompare(bName);
        })
      );
      setNewUser({ firstName: '', lastName: '', title: '', email: '' });
      setUserSuccess(`Added ${created.name} to the organization.`);
      setTimeout(() => setUserSuccess(null), 3500);
    } catch (err) {
      console.error('Failed to add user:', err);
      setUserError(err.message || 'Failed to add user to organization.');
    } finally {
      setAddingUser(false);
    }
  };

  const handleRemoveUser = async (member) => {
    if (member.id === userId) {
      if (!window.confirm('Are you sure you want to remove yourself from this organization?')) {
        return;
      }
    } else if (!window.confirm(`Remove ${member.name || member.email || 'this user'} from the organization?`)) {
      return;
    }

    setRemovingUserId(member.id);
    setUserError(null);
    setUserSuccess(null);

    try {
      await organizationService.removeOrganizationUser(member.id);
      onOrgUsersChange((prev) => prev.filter((u) => u.id !== member.id));
      setUserSuccess(`Removed ${member.name || member.email || 'user'} from the organization.`);
      setTimeout(() => setUserSuccess(null), 3500);
    } catch (err) {
      console.error('Failed to remove user:', err);
      setUserError(err.message || 'Failed to remove user.');
    } finally {
      setRemovingUserId(null);
    }
  };

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Add User Card */}
      <div className="glass p-8 rounded-3xl shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-400">
            <UserPlus size={20} />
          </div>
          <div>
            <h2 className="text-xl font-bold">Add User to Organization</h2>
            <p className="text-xs text-slate-400">
              Add a team member to {organizationName || 'your organization'}.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddUser} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="field-group">
              <label className="form-label mb-2 flex items-center gap-2">
                <User size={15} className="text-slate-500" />
                First Name
              </label>
              <input
                type="text"
                name="firstName"
                className="form-input"
                value={newUser.firstName}
                onChange={handleNewUserChange}
                required
              />
            </div>

            <div className="field-group">
              <label className="form-label mb-2 flex items-center gap-2">
                <User size={15} className="text-slate-500" />
                Last Name
              </label>
              <input
                type="text"
                name="lastName"
                className="form-input"
                value={newUser.lastName}
                onChange={handleNewUserChange}
                required
              />
            </div>

            <div className="field-group">
              <label className="form-label mb-2 flex items-center gap-2">
                <Briefcase size={15} className="text-slate-500" />
                Title
              </label>
              <input
                type="text"
                name="title"
                className="form-input"
                value={newUser.title}
                onChange={handleNewUserChange}
              />
            </div>

            <div className="field-group">
              <label className="form-label mb-2 flex items-center gap-2">
                <Mail size={15} className="text-slate-500" />
                Email Address
              </label>
              <input
                type="email"
                name="email"
                className="form-input"
                value={newUser.email}
                onChange={handleNewUserChange}
                required
              />
            </div>
          </div>

          {userError && (
            <div className="flex items-start gap-2 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{userError}</span>
            </div>
          )}

          {userSuccess && (
            <div className="flex items-start gap-2 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm animate-fade-in">
              <UserPlus size={18} className="shrink-0 mt-0.5" />
              <span>{userSuccess}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={addingUser || !newUser.firstName.trim() || !newUser.lastName.trim() || !newUser.email.trim()}
              className="btn-primary flex items-center justify-center gap-2 px-6 py-3 font-bold shadow-lg shadow-indigo-500/20 cursor-pointer"
            >
              {addingUser ? (
                <Loader2 className="animate-spin" size={18} />
              ) : (
                <>
                  <UserPlus size={18} /> Add User
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Current Members List */}
      <div className="glass p-8 rounded-3xl shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold">Organization Members</h2>
            <p className="text-xs text-slate-400">
              {orgUsers.length} {orgUsers.length === 1 ? 'member' : 'members'} in {organizationName || 'this organization'}
            </p>
          </div>
        </div>

        {orgUsers.length === 0 ? (
          <div className="text-center py-10 text-slate-400">
            <Users className="mx-auto mb-3 text-slate-500" size={36} />
            <p className="font-medium">No users found in this organization.</p>
            <p className="text-xs text-slate-500 mt-1">Use the form above to add team members.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
            {orgUsers.map((member) => {
              const isCurrentUser = member.id === userId;
              return (
                <div
                  key={member.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 font-bold shrink-0">
                      {(member.name || member.email || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          {member.name || 'Unnamed User'}
                        </span>
                        {member.title && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                            {member.title}
                          </span>
                        )}
                        {isCurrentUser && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            You
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {member.email || 'No email provided'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => handleRemoveUser(member)}
                      disabled={removingUserId === member.id}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-red-500 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition-colors cursor-pointer disabled:opacity-50"
                      title="Remove user from organization"
                    >
                      {removingUserId === member.id ? (
                        <Loader2 className="animate-spin" size={15} />
                      ) : (
                        <>
                          <Trash2 size={15} />
                          Remove
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
