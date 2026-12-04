'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { PERMISSIONS } from '@/constants/rbac';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import PageHeader from '@/components/common/PageHeader';
import Toast from '@/components/Common/Toast';
import TableActionButton from '@/components/Common/TableActionButton';
import { Button, Input, Badge, Card, ConfirmModal } from '@/components/ui';
import apiClient from '@/lib/api';
import TeamService from '@/services/admin/teamService';
import {
  ArrowLeft,
  Users2,
  Shield,
  Trash2,
  X,
  Loader2,
  UserPlus,
  Search,
  RefreshCw,
  AlertCircle,
  Edit2,
  Ban,
  UserCheck,
  CheckCircle2,
  ChevronDown,
} from '@/components/icons';

const POSITION_PRESETS = {
  OPERATIONAL: ['Lead', 'Co-Lead', 'Member'],
  GLOBAL: ['Club Secretary', 'Joint Secretary', 'Coordinator', 'Co-Coordinator', 'Member'],
  FACULTY: ['Professor-In-Charge', 'Faculty Advisor', 'Faculty Mentor'],
};

const EXTRA_RESOURCE_OPTIONS = [
  { id: 'cms_gallery', label: 'Gallery' },
  { id: 'cms_notices', label: 'Notices' },
  { id: 'cms_incubations', label: 'Incubation' },
  { id: 'cms_events', label: 'Events' },
  { id: 'cms_talks', label: 'Entrepreneurship Talks' },
  { id: 'cms_faqs', label: 'FAQs' },
  { id: 'cms_queries', label: 'Inquiries' },
  { id: 'cms_team', label: 'Public Team' },
  { id: 'induction', label: 'Induction & Evaluation' },
  { id: 'documents', label: 'Documents' },
];

const RESOURCE_LABEL_MAP = Object.fromEntries(
  EXTRA_RESOURCE_OPTIONS.map((r) => [r.id, r.label])
);

function getResourceLabel(resource) {
  return (
    RESOURCE_LABEL_MAP[resource] ||
    String(resource || '')
      .replace(/^cms_/, '')
      .replace(/_/g, ' ')
  );
}

function sectionBadge(type) {
  if (type === 'GLOBAL') return { label: 'Global Executive', variant: 'purple' };
  if (type === 'FACULTY') return { label: 'Faculty Team', variant: 'amber' };
  return { label: 'Operational', variant: 'blue' };
}

export default function TeamDetailPage() {
  const { id: teamId } = useParams();
  const router = useRouter();

  const [team, setTeam] = useState(null);
  const [allUsers, setAllUsers] = useState([]);
  const [allRoles, setAllRoles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const [memberSearch, setMemberSearch] = useState('');

  // Add Member panel state
  const [showAddForm, setShowAddForm] = useState(false);
  const [addMode, setAddMode] = useState('existing'); // 'existing' | 'new'
  const [addingMember, setAddingMember] = useState(false);
  const [addExistingUserId, setAddExistingUserId] = useState('');
  const [addExistingPosition, setAddExistingPosition] = useState('Member');

  const [newMemberForm, setNewMemberForm] = useState({
    name: '',
    email: '',
    phoneNumber: '',
    department: '',
    post: '',
    position: 'Member',
  });

  // Member Info & Extra Roles modal, Suspend Confirm & Remove Confirm
  const [accessModalMember, setAccessModalMember] = useState(null);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [rolesDropdownOpen, setRolesDropdownOpen] = useState(false);
  const [savingAccess, setSavingAccess] = useState(false);
  const [suspendConfirmMember, setSuspendConfirmMember] = useState(null);
  const [removeConfirmMember, setRemoveConfirmMember] = useState(null);

  const loadData = useCallback(async () => {
    if (!teamId) return;
    setIsLoading(true);
    setError('');
    try {
      const [teamData, availableUsers, rolesRes] = await Promise.all([
        TeamService.getTeamById(teamId),
        TeamService.getAvailableUsers(teamId).catch(() => []),
        apiClient.get('/roles').catch(() => ({ roles: [] })),
      ]);
      if (!teamData) {
        setError('Team not found.');
      } else {
        setTeam(teamData);
      }
      setAllUsers(availableUsers || []);
      setAllRoles(rolesRes?.roles || []);
    } catch (err) {
      console.error('Failed to load team details:', err);
      setError(err?.response?.data?.error || err?.message || 'Failed to load team details.');
    } finally {
      setIsLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const members = useMemo(() => team?.members || [], [team]);

  const teamHasFullAccess = useMemo(
    () =>
      (team?.roles || []).some((r) =>
        ['super admin', 'super_admin', 'developer'].includes(
          (r.name || '').trim().toLowerCase()
        )
      ),
    [team]
  );

  const teamResources = useMemo(() => {
    const direct = (team?.permissions || []).map((p) => p.resource).filter(Boolean);
    const fromRoles = (team?.roles || [])
      .flatMap((r) => r.permissions || [])
      .map((p) => p.resource)
      .filter(Boolean);
    return Array.from(new Set([...direct, ...fromRoles]));
  }, [team]);

  const existingMemberIds = useMemo(
    () => new Set(members.map((m) => m.id)),
    [members]
  );

  const nonMembers = useMemo(
    () => allUsers.filter((u) => !existingMemberIds.has(u.id)),
    [allUsers, existingMemberIds]
  );

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name?.toLowerCase().includes(q) ||
        m.email?.toLowerCase().includes(q) ||
        m.position?.toLowerCase().includes(q) ||
        m.department?.toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  const positionOptions =
    POSITION_PRESETS[team?.type || 'OPERATIONAL'] || POSITION_PRESETS.OPERATIONAL;

  const handleAddExistingMember = async (e) => {
    e.preventDefault();
    if (!addExistingUserId) return;
    setAddingMember(true);
    try {
      await TeamService.addMembers(teamId, [addExistingUserId], addExistingPosition);
      setAddExistingUserId('');
      setAddExistingPosition('Member');
      setShowAddForm(false);
      setToast({ type: 'success', message: 'Member added to team.' });
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.response?.data?.error || err?.message || 'Failed to add member.',
      });
    } finally {
      setAddingMember(false);
    }
  };

  const handleCreateAndAddMember = async (e) => {
    e.preventDefault();
    if (!newMemberForm.name.trim() || !newMemberForm.email.trim()) return;
    setAddingMember(true);
    try {
      await TeamService.createAndAddMember(teamId, {
        ...newMemberForm,
        name: newMemberForm.name.trim(),
        email: newMemberForm.email.trim().toLowerCase(),
      });
      setNewMemberForm({
        name: '',
        email: '',
        phoneNumber: '',
        department: '',
        post: '',
        position: 'Member',
      });
      setShowAddForm(false);
      setToast({
        type: 'success',
        message: `Member "${newMemberForm.name.trim()}" created and added to ${team.name}.`,
      });
      await loadData();
    } catch (err) {
      const errData = err?.response?.data?.error;
      const msg =
        typeof errData === 'string'
          ? errData
          : errData?.formErrors?.[0] || err?.message || 'Failed to create member.';
      setToast({ type: 'error', message: msg });
    } finally {
      setAddingMember(false);
    }
  };

  const handlePositionChange = async (userId, position) => {
    try {
      await TeamService.updateMemberPosition(teamId, userId, position);
      setToast({ type: 'success', message: `Position updated to "${position}".` });
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.response?.data?.error || err?.message || 'Failed to update position.',
      });
    }
  };

  const handleToggleSuspendMember = async () => {
    const member = suspendConfirmMember;
    if (!member) return;
    setSuspendConfirmMember(null);
    try {
      if (member.banned) {
        await apiClient.delete(`/users/${member.id}/ban`);
        setToast({ type: 'success', message: `Unsuspended ${member.name || member.email}.` });
      } else {
        await apiClient.post(`/users/${member.id}/ban`, { reason: 'Suspended by admin' });
        setToast({ type: 'success', message: `Suspended ${member.name || member.email}.` });
      }
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.response?.data?.error || err?.message || 'Failed to update suspension status.',
      });
    }
  };

  const handleRemoveMember = async () => {
    if (!removeConfirmMember) return;
    try {
      await TeamService.removeMember(teamId, removeConfirmMember.id);
      setToast({
        type: 'success',
        message: `${removeConfirmMember.name || removeConfirmMember.email} removed from team.`,
      });
      setRemoveConfirmMember(null);
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.response?.data?.error || err?.message || 'Failed to remove member.',
      });
      setRemoveConfirmMember(null);
    }
  };

  const openAdditionalAccessModal = (member) => {
    setAccessModalMember(member);
    setRolesDropdownOpen(false);
    const currentIds =
      member.roleIds && member.roleIds.length > 0
        ? member.roleIds
        : allRoles
            .filter((r) => (member.roles || []).includes(r.name))
            .map((r) => r.id);
    setSelectedRoleIds(currentIds);
  };

  const handleSaveAdditionalAccess = async () => {
    if (!accessModalMember) return;
    setSavingAccess(true);
    try {
      await TeamService.updateMemberRoles(teamId, accessModalMember.id, selectedRoleIds);
      setToast({
        type: 'success',
        message: `Extra roles updated for ${accessModalMember.name || accessModalMember.email}.`,
      });
      setAccessModalMember(null);
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message:
          err?.response?.data?.error || err?.message || 'Failed to update extra roles.',
      });
    } finally {
      setSavingAccess(false);
    }
  };

  const secInfo = sectionBadge(team?.type);

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_TEAMS} allowTeamAdmin>
      <div className="space-y-4 agy-fade-up">
        <Toast toast={toast} onClose={() => setToast(null)} />

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 bg-white rounded-xl border border-[#E2E8F0]">
            <Loader2 className="w-8 h-8 animate-spin text-[#1E40AF]" />
            <p className="text-xs text-slate-500 mt-3 font-semibold">Loading team details...</p>
          </div>
        ) : error || !team ? (
          <div className="p-8 bg-white rounded-xl border border-rose-200 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900">{error || 'Team not found'}</h3>
            <Button variant="outline" size="sm" onClick={() => router.push('/team-management')}>
              Return to Teams Management
            </Button>
          </div>
        ) : (
          <>
            <PageHeader
              icon={Users2}
              title={team.name}
              description={`${secInfo.label} · ${members.length} ${members.length === 1 ? 'Member' : 'Members'}${team.description ? ` — ${team.description}` : ''}`}
              actions={
                <div className="flex items-center gap-2">
                  <TableActionButton
                    icon={ArrowLeft}
                    label="Back to Teams"
                    size="md"
                    tooltipSide="bottom"
                    onClick={() => router.push('/team-management')}
                  />
                  <TableActionButton
                    icon={RefreshCw}
                    label="Refresh"
                    size="md"
                    tooltipSide="bottom"
                    onClick={loadData}
                    disabled={isLoading}
                    iconClassName={isLoading ? 'animate-spin' : ''}
                  />
                  <TableActionButton
                    icon={UserPlus}
                    label={showAddForm ? 'Close Add Panel' : 'Add Member'}
                    tone="primary"
                    size="md"
                    tooltipSide="bottom"
                    onClick={() => setShowAddForm((prev) => !prev)}
                  />
                </div>
              }
            />

            {/* Team Resource Access + Search Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1 shrink-0">
                  <Shield className="w-3.5 h-3.5 text-[#1E40AF]" />
                  Team Access:
                </span>
                {teamHasFullAccess ? (
                  <Badge variant="emerald" size="xs">
                    All Resources (Full Access)
                  </Badge>
                ) : teamResources.length > 0 ? (
                  teamResources.map((res) => (
                    <Badge key={res} variant="blue" size="xs">
                      {getResourceLabel(res)}
                    </Badge>
                  ))
                ) : (
                  <span className="text-[11px] text-slate-400 italic">
                    No team-level resources
                  </span>
                )}
              </div>

              <div className="relative w-full sm:w-64 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search members..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#1E40AF]"
                />
              </div>
            </div>

            {/* Expandable Add Member Panel */}
            {showAddForm && (
              <Card className="p-4 border border-blue-200 bg-blue-50/30 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAddMode('existing')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        addMode === 'existing'
                          ? 'bg-[#1E40AF] text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Add Existing User
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddMode('new')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        addMode === 'new'
                          ? 'bg-[#1E40AF] text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Create New Member
                    </button>
                  </div>
                </div>

                {addMode === 'existing' ? (
                  <form onSubmit={handleAddExistingMember} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Select User <span className="text-rose-500">*</span>
                        </label>
                        <select
                          value={addExistingUserId}
                          onChange={(e) => setAddExistingUserId(e.target.value)}
                          required
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E40AF]"
                        >
                          <option value="">Choose an existing user...</option>
                          {nonMembers.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name || u.email} ({u.email})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Team Position
                        </label>
                        <select
                          value={addExistingPosition}
                          onChange={(e) => setAddExistingPosition(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E40AF]"
                        >
                          {positionOptions.map((pos) => (
                            <option key={pos} value={pos}>
                              {pos}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={addingMember || !addExistingUserId}
                      >
                        {addingMember ? 'Adding...' : 'Add to Team'}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleCreateAndAddMember} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Full Name <span className="text-rose-500">*</span>
                        </label>
                        <Input
                          type="text"
                          placeholder="e.g. Aarav Sharma"
                          value={newMemberForm.name}
                          onChange={(e) =>
                            setNewMemberForm((f) => ({ ...f, name: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Email <span className="text-rose-500">*</span>
                        </label>
                        <Input
                          type="email"
                          placeholder="aarav@college.edu"
                          value={newMemberForm.email}
                          onChange={(e) =>
                            setNewMemberForm((f) => ({ ...f, email: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Team Position
                        </label>
                        <select
                          value={newMemberForm.position}
                          onChange={(e) =>
                            setNewMemberForm((f) => ({ ...f, position: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E40AF]"
                        >
                          {positionOptions.map((pos) => (
                            <option key={pos} value={pos}>
                              {pos}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Phone Number
                        </label>
                        <Input
                          type="text"
                          placeholder="+91 9876543210"
                          value={newMemberForm.phoneNumber}
                          onChange={(e) =>
                            setNewMemberForm((f) => ({ ...f, phoneNumber: e.target.value }))
                          }
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Department
                        </label>
                        <Input
                          type="text"
                          placeholder="e.g. Computer Science"
                          value={newMemberForm.department}
                          onChange={(e) =>
                            setNewMemberForm((f) => ({ ...f, department: e.target.value }))
                          }
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Post / Designation
                        </label>
                        <Input
                          type="text"
                          placeholder="e.g. Graphic Designer"
                          value={newMemberForm.post}
                          onChange={(e) =>
                            setNewMemberForm((f) => ({ ...f, post: e.target.value }))
                          }
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={addingMember}
                      >
                        {addingMember ? 'Creating...' : 'Create & Add Member'}
                      </Button>
                    </div>
                  </form>
                )}
              </Card>
            )}

            {/* Team Members Tabular List */}
            <Card className="bg-white border border-[#E2E8F0] shadow-2xs overflow-hidden">
              {filteredMembers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-center p-6">
                  <Users2 className="w-10 h-10 text-slate-300 mb-2" />
                  <h3 className="text-sm font-bold text-slate-800">
                    {members.length === 0 ? 'No members in this team yet' : 'No matching members'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 mb-4">
                    Add members to this team to manage their positions and additional resource access.
                  </p>
                  {members.length === 0 && (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={UserPlus}
                      onClick={() => setShowAddForm(true)}
                    >
                      Add First Member
                    </Button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-[#E2E8F0] text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                        <th className="py-3 px-4">Member</th>
                        <th className="py-3 px-4">Position</th>
                        <th className="py-3 px-4">Additional Resources</th>
                        <th className="py-3 px-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredMembers.map((member) => {
                        const personalRoles = member.personalRoles || [];
                        return (
                          <tr
                            key={member.id}
                            onClick={() => openAdditionalAccessModal(member)}
                            className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                          >
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-3 min-w-[200px]">
                                <span className="w-8 h-8 rounded-full bg-[#1E40AF] text-white flex items-center justify-center font-bold text-xs shrink-0">
                                  {member.name?.[0] || member.email?.[0] || 'U'}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate flex items-center gap-1.5">
                                    <span className="truncate">{member.name || 'Unnamed User'}</span>
                                    {member.banned && (
                                      <Badge variant="rose" size="xs" icon={Ban}>
                                        Suspended
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {member.email}
                                  </div>
                                  {(member.department || member.post) && (
                                    <div className="text-[10px] text-slate-400 truncate">
                                      {[member.department, member.post].filter(Boolean).join(' · ')}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td
                              className="py-3.5 px-4 whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <select
                                value={member.position || 'Member'}
                                onChange={(e) => handlePositionChange(member.id, e.target.value)}
                                className="text-xs font-semibold text-[#1E40AF] bg-blue-50/60 border border-blue-200 rounded-md px-2 py-1 focus:outline-none cursor-pointer"
                              >
                                {!positionOptions.includes(member.position) && member.position && (
                                  <option value={member.position}>{member.position}</option>
                                )}
                                {positionOptions.map((pos) => (
                                  <option key={pos} value={pos}>
                                    {pos}
                                  </option>
                                ))}
                              </select>
                            </td>

                            <td className="py-3.5 px-4 max-w-[280px]">
                              <div className="flex flex-wrap items-center gap-1">
                                {personalRoles.length > 0 ? (
                                  personalRoles.map((r) => (
                                    <Badge key={r.id} variant="emerald" size="xs">
                                      {r.name}
                                    </Badge>
                                  ))
                                ) : (
                                  <span className="text-[11px] text-slate-400 italic">
                                    No extra roles
                                  </span>
                                )}
                              </div>
                            </td>

                            <td
                              className="py-3.5 px-4 text-center whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center justify-center gap-1.5">
                                <TableActionButton
                                  icon={Edit2}
                                  label="Edit"
                                  onClick={() => openAdditionalAccessModal(member)}
                                />
                                <TableActionButton
                                  icon={member.banned ? UserCheck : Ban}
                                  label={member.banned ? 'Unsuspend' : 'Suspend'}
                                  tone={member.banned ? 'success' : 'warning'}
                                  onClick={() => setSuspendConfirmMember(member)}
                                />
                                <TableActionButton
                                  icon={Trash2}
                                  label="Delete"
                                  tone="danger"
                                  onClick={() => setRemoveConfirmMember(member)}
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}

        {/* Whole Member Information & Additional Resources Modal */}
        {accessModalMember && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4"
            onClick={() => setAccessModalMember(null)}
          >
            <div
              className="fixed inset-0 agy-backdrop-in"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
            />
            <div
              className="relative bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[88vh] flex flex-col border border-[#E2E8F0] overflow-hidden agy-modal-in"
              style={{ backgroundColor: '#ffffff', zIndex: 1 }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
                <div className="flex items-center gap-3 min-w-0">
                  {accessModalMember.image ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={accessModalMember.image}
                      alt={accessModalMember.name || 'Member'}
                      className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <span className="w-10 h-10 rounded-full bg-[#1E40AF] text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-2xs">
                      {accessModalMember.name?.[0] || accessModalMember.email?.[0] || 'U'}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-bold text-slate-900 truncate">
                        {accessModalMember.name || 'Unnamed Member'}
                      </h3>
                      <Badge variant="blue" size="xs">
                        {accessModalMember.position || 'Member'}
                      </Badge>
                      {accessModalMember.banned ? (
                        <Badge variant="rose" size="xs" icon={Ban}>
                          Suspended
                        </Badge>
                      ) : (
                        <Badge variant="emerald" size="xs" icon={CheckCircle2}>
                          Active
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {accessModalMember.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAccessModalMember(null)}
                  className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                {/* Compact Member Information Card */}
                <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/50 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Email
                    </div>
                    <div className="font-semibold text-slate-800 mt-0.5 break-all">
                      {accessModalMember.email}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Phone
                    </div>
                    <div className="font-semibold text-slate-800 mt-0.5">
                      {accessModalMember.phoneNumber || (
                        <span className="text-slate-400 font-normal italic">Not provided</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Department &amp; Post
                    </div>
                    <div className="font-semibold text-slate-800 mt-0.5">
                      {[accessModalMember.department, accessModalMember.post]
                        .filter(Boolean)
                        .join(' · ') || (
                        <span className="text-slate-400 font-normal italic">Not specified</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Team &amp; Position
                    </div>
                    <div className="font-semibold text-slate-800 mt-0.5">
                      {team?.name} · {accessModalMember.position || 'Member'}
                    </div>
                  </div>
                </div>

                {/* Bio & Social Links (only if present) */}
                {(accessModalMember.bio ||
                  accessModalMember.linkedin ||
                  accessModalMember.github ||
                  accessModalMember.instagram) && (
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-2">
                    {accessModalMember.bio && (
                      <p className="text-slate-600 leading-relaxed text-[11px]">
                        {accessModalMember.bio}
                      </p>
                    )}
                    {(accessModalMember.linkedin ||
                      accessModalMember.github ||
                      accessModalMember.instagram) && (
                      <div className="flex flex-wrap gap-1.5">
                        {accessModalMember.linkedin && (
                          <a
                            href={accessModalMember.linkedin}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-blue-50 text-[11px] font-semibold text-[#1E40AF]"
                          >
                            LinkedIn
                          </a>
                        )}
                        {accessModalMember.github && (
                          <a
                            href={accessModalMember.github}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-800"
                          >
                            GitHub
                          </a>
                        )}
                        {accessModalMember.instagram && (
                          <a
                            href={accessModalMember.instagram}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-rose-50 text-[11px] font-semibold text-rose-700"
                          >
                            Instagram
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Access & Additional Resources */}
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-3">
                  {(teamHasFullAccess || teamResources.length > 0) && (
                    <div className="flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-slate-100">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1">
                        Team Access:
                      </span>
                      {teamHasFullAccess ? (
                        <Badge variant="emerald" size="xs">
                          All Resources (Full Access)
                        </Badge>
                      ) : (
                        teamResources.map((res) => (
                          <Badge key={res} variant="blue" size="xs">
                            {getResourceLabel(res)}
                          </Badge>
                        ))
                      )}
                    </div>
                  )}

                  <div className="relative">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                        Additional Resources (Extra Roles)
                      </label>
                      {selectedRoleIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedRoleIds([])}
                          className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                        >
                          Clear All
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setRolesDropdownOpen((prev) => !prev)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/60 hover:bg-white text-xs text-slate-800 flex items-center justify-between gap-2 hover:border-slate-300 focus:outline-none focus:border-[#1E40AF] transition-colors cursor-pointer"
                    >
                      <span className="truncate text-left">
                        {selectedRoleIds.length === 0 ? (
                          <span className="text-slate-400">Select extra roles...</span>
                        ) : (
                          selectedRoleIds
                            .map((id) => allRoles.find((r) => r.id === id)?.name || id)
                            .join(', ')
                        )}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                          rolesDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {rolesDropdownOpen && (
                      <div className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white shadow-lg max-h-40 overflow-y-auto divide-y divide-slate-100">
                        {allRoles.length === 0 ? (
                          <div className="px-3 py-2.5 text-[11px] text-slate-400 italic">
                            No roles available
                          </div>
                        ) : (
                          allRoles.map((role) => {
                            const checked = selectedRoleIds.includes(role.id);
                            return (
                              <label
                                key={role.id}
                                className={`flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-blue-50/70 text-[#1E40AF] font-semibold'
                                    : 'text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedRoleIds((prev) =>
                                      prev.includes(role.id)
                                        ? prev.filter((id) => id !== role.id)
                                        : [...prev, role.id]
                                    )
                                  }
                                  className="rounded border-slate-300 text-[#1E40AF] focus:ring-0"
                                />
                                <span className="truncate">{role.name}</span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  {selectedRoleIds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {selectedRoleIds.map((roleId) => {
                        const roleObj = allRoles.find((r) => r.id === roleId);
                        return (
                          <span
                            key={roleId}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold"
                          >
                            {roleObj?.name || roleId}
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedRoleIds((prev) =>
                                  prev.filter((id) => id !== roleId)
                                )
                              }
                              className="hover:text-rose-600 cursor-pointer"
                              aria-label={`Remove ${roleObj?.name || roleId}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={accessModalMember.banned ? UserCheck : Ban}
                    className={
                      accessModalMember.banned
                        ? 'text-emerald-600 border-emerald-200 hover:bg-emerald-50'
                        : 'text-amber-600 border-amber-200 hover:bg-amber-50'
                    }
                    onClick={() => {
                      const target = accessModalMember;
                      setAccessModalMember(null);
                      setSuspendConfirmMember(target);
                    }}
                  >
                    {accessModalMember.banned ? 'Unsuspend' : 'Suspend'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={Trash2}
                    className="text-rose-600 border-rose-200 hover:bg-rose-50"
                    onClick={() => {
                      const target = accessModalMember;
                      setAccessModalMember(null);
                      setRemoveConfirmMember(target);
                    }}
                  >
                    Delete
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAccessModalMember(null)}
                    disabled={savingAccess}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleSaveAdditionalAccess}
                    disabled={savingAccess}
                  >
                    {savingAccess ? 'Saving...' : 'Save Changes'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={Boolean(suspendConfirmMember)}
          onClose={() => setSuspendConfirmMember(null)}
          onConfirm={handleToggleSuspendMember}
          title={suspendConfirmMember?.banned ? 'Unsuspend Member' : 'Suspend Member'}
          message={
            suspendConfirmMember?.banned
              ? `Restore access for "${suspendConfirmMember?.name || suspendConfirmMember?.email}"?`
              : `Suspend "${suspendConfirmMember?.name || suspendConfirmMember?.email}" and revoke their active sessions?`
          }
          confirmText={suspendConfirmMember?.banned ? 'Unsuspend' : 'Suspend'}
          variant={suspendConfirmMember?.banned ? 'primary' : 'danger'}
        />

        <ConfirmModal
          isOpen={Boolean(removeConfirmMember)}
          onClose={() => setRemoveConfirmMember(null)}
          onConfirm={handleRemoveMember}
          title="Remove Team Member"
          message={`Remove "${removeConfirmMember?.name || removeConfirmMember?.email}" from ${team?.name}? They will lose access inherited from this team.`}
          confirmText="Remove Member"
          variant="danger"
        />
      </div>
    </ProtectedRoute>
  );
}
