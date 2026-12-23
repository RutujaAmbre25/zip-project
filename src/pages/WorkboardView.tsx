import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  BadgeCheck,
  CheckCircle2,
  Eye,
  KanbanSquare,
  Plus,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import { TODAY_ISO } from '../data/seedData';
import { useAtelier } from '../context/AtelierContext';
import { WorkboardStage, WorkboardTask } from '../types/atelier';
import { Avatar, Modal } from '../components/ui/Common';

const WORKBOARD_STAGES: {
  stage: WorkboardStage;
  dotClass: string;
}[] = [
  { stage: 'Cutting', dotClass: 'bg-secondary' },
  { stage: 'Stitching', dotClass: 'bg-on-tertiary-container' },
  { stage: 'Fitting & Alteration', dotClass: 'bg-tertiary-fixed-dim' },
  { stage: 'Quality Check', dotClass: 'bg-primary' },
  { stage: 'Ready for Handover', dotClass: 'bg-on-tertiary-container' },
];

export const WorkboardView: React.FC = () => {
  const {
    tasks,
    orders,
    customers,
    staff,
    activeStaff,
    canPerform,
    addWorkboardTask,
    moveTaskStage,
    reassignTask,
    flagTaskBlocker,
    clearTaskBlocker,
    setSelectedOrderIdForDrawer,
    t,
  } = useAtelier();

  const isWorkerOnly = activeStaff.role === 'Worker';
  const canAssign = canPerform('assign_tasks');

  const [viewMode, setViewMode] = useState<'kanban' | 'workload'>('kanban');
  const [selectedWorkerFilter, setSelectedWorkerFilter] = useState<string>('ALL');
  const [activeMenuTaskId, setActiveMenuTaskId] = useState<string | null>(null);

  // Add Task Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [taskOrderNum, setTaskOrderNum] = useState('');
  const [taskGarment, setTaskGarment] = useState('');
  const [taskClient, setTaskClient] = useState('');
  const [taskStage, setTaskStage] = useState<WorkboardStage>('Cutting');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskDueDate, setTaskDueDate] = useState(TODAY_ISO);
  const [taskError, setTaskError] = useState('');

  // Blocker Modal
  const [blockerTask, setBlockerTask] = useState<WorkboardTask | null>(null);
  const [blockerReason, setBlockerReason] = useState('');
  const [blockerError, setBlockerError] = useState('');

  // Manage Worker Drawer/Modal
  const [manageWorkerId, setManageWorkerId] = useState<string | null>(null);

  const activeStaffMembers = useMemo(() => staff.filter((s) => s.active), [staff]);

  const visibleTasks = useMemo(() => {
    if (isWorkerOnly) {
      return tasks.filter((task) => task.assigneeId === activeStaff.id);
    }
    if (selectedWorkerFilter !== 'ALL') {
      return tasks.filter((task) => task.assigneeId === selectedWorkerFilter);
    }
    return tasks;
  }, [tasks, isWorkerOnly, activeStaff.id, selectedWorkerFilter]);

  const openAddTaskModal = (stage: WorkboardStage = 'Cutting') => {
    setTaskStage(stage);
    setTaskOrderNum('');
    setTaskGarment('');
    setTaskClient('');
    setTaskAssigneeId(activeStaffMembers[0]?.id || '');
    setTaskDueDate(TODAY_ISO);
    setTaskError('');
    setAddModalOpen(true);
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addWorkboardTask({
      orderNumber: taskOrderNum,
      garmentTitle: taskGarment,
      clientName: taskClient,
      stage: taskStage,
      assigneeId: taskAssigneeId,
      dueDate: taskDueDate,
      dueLabel: taskDueDate === TODAY_ISO ? 'Today' : taskDueDate,
    });
    if (!res.ok) {
      setTaskError(res.error || 'Could not assign task.');
      return;
    }
    setAddModalOpen(false);
  };

  const handleFlagBlockerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockerTask) return;
    const res = flagTaskBlocker(blockerTask.id, blockerReason);
    if (!res.ok) {
      setBlockerError(res.error || 'Blocker reason is required.');
      return;
    }
    setBlockerTask(null);
    setBlockerReason('');
    setBlockerError('');
  };

  const openLinkedOrderOrSpec = (task: WorkboardTask) => {
    const linked =
      orders.find((o) => o.id === task.orderId) ||
      orders.find((o) => o.orderNumber === task.orderNumber);
    if (linked) {
      setSelectedOrderIdForDrawer(linked.id);
    }
  };

  const managedWorker = useMemo(
    () => staff.find((s) => s.id === manageWorkerId) || null,
    [staff, manageWorkerId]
  );

  return (
    <div className="space-y-6">
      {/* Header + View Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-on-surface">
            {isWorkerOnly ? 'My Assigned Tasks' : t.headers.workboard.title}
          </h1>
          <p className="text-sm text-on-surface-variant">
            {isWorkerOnly
              ? `Focused production queue for ${activeStaff.name}. View instructions, update progress, or flag blockers.`
              : t.headers.workboard.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!isWorkerOnly && (
            <div className="flex items-center gap-1 bg-surface-container p-1 rounded-xl border border-outline-variant/60">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm transition-all whitespace-nowrap ${
                  viewMode === 'kanban'
                    ? 'bg-surface-container-lowest text-on-surface font-semibold shadow-sm'
                    : 'text-on-surface-variant font-medium hover:text-on-surface'
                }`}
              >
                <KanbanSquare className="w-4 h-4" />
                <span>Kanban Board</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('workload')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm transition-all whitespace-nowrap ${
                  viewMode === 'workload'
                    ? 'bg-surface-container-lowest text-on-surface font-semibold shadow-sm'
                    : 'text-on-surface-variant font-medium hover:text-on-surface'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Employee Workload</span>
              </button>
            </div>
          )}

          {canAssign && (
            <button
              type="button"
              onClick={() => openAddTaskModal('Cutting')}
              className="flex items-center gap-1.5 px-4 py-2 bg-primary text-on-primary rounded-xl text-sm font-semibold hover:opacity-95 whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Assign Task</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Workload Overview Strip (Manager/Owner/Designer) */}
      {!isWorkerOnly && (
        <div className="bg-surface-container-low border border-outline-variant rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-on-surface flex items-center gap-2">
              <BadgeCheck className="w-4 h-4 text-primary" />
              <span>Active Workload Overview</span>
            </h2>
            <div className="flex items-center gap-3">
              {selectedWorkerFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedWorkerFilter('ALL')}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Show All Staff
                </button>
              )}
              <span className="text-xs text-on-surface-variant tabular-nums">
                {tasks.length} Total Active Tasks Assigned
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {activeStaffMembers.slice(0, 6).map((member) => {
              const count = tasks.filter((tk) => tk.assigneeId === member.id).length;
              const isSelected = selectedWorkerFilter === member.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() =>
                    setSelectedWorkerFilter((prev) => (prev === member.id ? 'ALL' : member.id))
                  }
                  className={`p-2.5 rounded-lg border text-left flex items-center gap-2.5 transition-all ${
                    isSelected
                      ? 'bg-secondary-container/60 border-primary'
                      : 'bg-surface-container-lowest border-outline-variant hover:border-primary/60'
                  }`}
                >
                  <Avatar src={member.avatarUrl} name={member.name} size="md" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-on-surface truncate">{member.name}</p>
                    <p
                      className={`text-xs font-medium tabular-nums ${
                        count >= 4 ? 'text-on-tertiary-container' : 'text-on-surface-variant'
                      }`}
                    >
                      {count} active {count === 1 ? 'task' : 'tasks'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Kanban Board View */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-start">
          {WORKBOARD_STAGES.map(({ stage, dotClass }) => {
            const columnTasks = visibleTasks.filter((tk) => tk.stage === stage);

            return (
              <div
                key={stage}
                className="bg-surface-container-low border border-outline-variant/60 rounded-xl p-3.5 flex flex-col gap-3 min-w-0"
              >
                <div className="flex items-center justify-between pb-2 border-b border-outline-variant">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotClass}`} />
                    <h3 className="text-sm font-semibold text-on-surface truncate">{stage}</h3>
                  </div>
                  <span className="bg-surface-container-high text-on-surface px-2 py-0.5 rounded text-xs font-semibold tabular-nums">
                    {columnTasks.length}
                  </span>
                </div>

                <div className="flex flex-col gap-3">
                  {columnTasks.length === 0 ? (
                    <div className="py-6 text-center text-xs text-on-surface-variant border border-dashed border-outline-variant rounded-lg">
                      No tasks in {stage}
                    </div>
                  ) : (
                    columnTasks.map((task) => {
                      const assignee = staff.find((s) => s.id === task.assigneeId);
                      const isDeactivated = assignee && !assignee.active;
                      const linkedOrder =
                        orders.find((o) => o.id === task.orderId) ||
                        orders.find((o) => o.orderNumber === task.orderNumber);
                      const menuOpen = activeMenuTaskId === task.id;
                      const currentStageIdx = WORKBOARD_STAGES.findIndex((s) => s.stage === stage);

                      return (
                        <div
                          key={task.id}
                          className="bg-surface-container-lowest p-3.5 rounded-xl border border-outline-variant shadow-sm flex flex-col gap-2.5 hover:border-primary/70 transition-colors relative"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-mono font-semibold text-primary">
                              {task.orderNumber}
                            </span>
                            {task.blockerReason ? (
                              <span className="bg-error-container text-on-error-container text-[11px] px-2 py-0.5 rounded-md font-semibold flex items-center gap-1 whitespace-nowrap">
                                <AlertTriangle className="w-3 h-3" />
                                Blocker
                              </span>
                            ) : (
                              <span
                                className={`text-[11px] px-2 py-0.5 rounded-md font-medium whitespace-nowrap ${
                                  task.dueLabel === 'Today'
                                    ? 'bg-error-container text-on-error-container'
                                    : task.dueLabel === 'Ready'
                                    ? 'bg-tertiary-fixed text-on-tertiary-fixed'
                                    : 'bg-secondary-container text-on-secondary-container'
                                }`}
                              >
                                {task.dueLabel}
                              </span>
                            )}
                          </div>

                          <div>
                            <h4 className="text-sm font-semibold text-on-surface leading-snug">
                              {task.garmentTitle}
                            </h4>
                            <p className="text-xs text-on-surface-variant mt-0.5">
                              {isWorkerOnly
                                ? `Client Ref: ${task.clientName.split(' ')[0]} · Spec Only`
                                : `Client: ${task.clientName}`}
                            </p>
                          </div>

                          {task.blockerReason && (
                            <div className="bg-error-container/50 p-2 rounded-lg text-xs text-on-error-container font-medium flex items-start gap-1.5">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{task.blockerReason}</span>
                            </div>
                          )}

                          {isDeactivated && (
                            <div className="bg-error-container/40 p-2 rounded-lg text-xs text-on-error-container font-medium flex items-center gap-1.5">
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                              <span>Assigned worker deactivated — reassign required</span>
                            </div>
                          )}

                          <div className="flex items-center justify-between pt-2 border-t border-outline-variant/50">
                            <div className="flex items-center gap-2 min-w-0">
                              <Avatar
                                src={assignee?.avatarUrl}
                                name={assignee?.name || 'Unassigned'}
                                size="xs"
                              />
                              <span className="text-xs text-on-surface-variant truncate">
                                {assignee?.name || 'Unassigned'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1">
                              {linkedOrder && (
                                <button
                                  type="button"
                                  onClick={() => openLinkedOrderOrSpec(task)}
                                  className="p-1 rounded hover:bg-surface-variant text-on-surface-variant hover:text-on-surface"
                                  title="View garment instructions & measurements"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveMenuTaskId((prev) => (prev === task.id ? null : task.id))
                                }
                                className="px-2 py-1 rounded bg-surface-container hover:bg-surface-variant text-[11px] font-medium text-on-surface"
                              >
                                Update
                              </button>
                            </div>
                          </div>

                          {/* Inline Quick Action Controls */}
                          {menuOpen && (
                            <div className="mt-1 pt-2 border-t border-outline-variant space-y-2 text-xs">
                              <div className="flex flex-wrap gap-1.5">
                                {currentStageIdx > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      moveTaskStage(
                                        task.id,
                                        WORKBOARD_STAGES[currentStageIdx - 1].stage
                                      );
                                      setActiveMenuTaskId(null);
                                    }}
                                    className="px-2 py-1 rounded bg-surface-container hover:bg-surface-variant text-on-surface font-medium"
                                  >
                                    ← {WORKBOARD_STAGES[currentStageIdx - 1].stage}
                                  </button>
                                )}
                                {currentStageIdx < WORKBOARD_STAGES.length - 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      moveTaskStage(
                                        task.id,
                                        WORKBOARD_STAGES[currentStageIdx + 1].stage
                                      );
                                      setActiveMenuTaskId(null);
                                    }}
                                    className="px-2 py-1 rounded bg-primary text-on-primary font-medium"
                                  >
                                    → {WORKBOARD_STAGES[currentStageIdx + 1].stage}
                                  </button>
                                )}
                              </div>

                              {canAssign && (
                                <div className="flex items-center gap-1.5">
                                  <ArrowRightLeft className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                                  <select
                                    value={task.assigneeId}
                                    onChange={(e) => {
                                      reassignTask(task.id, e.target.value);
                                      setActiveMenuTaskId(null);
                                    }}
                                    className="flex-1 bg-surface-container-low border border-outline-variant rounded px-2 py-1 text-xs text-on-surface"
                                    aria-label="Reassign worker"
                                  >
                                    {activeStaffMembers.map((m) => (
                                      <option key={m.id} value={m.id}>
                                        {m.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}

                              <div className="flex items-center justify-between pt-1">
                                {task.blockerReason ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      clearTaskBlocker(task.id);
                                      setActiveMenuTaskId(null);
                                    }}
                                    className="text-on-tertiary-container font-semibold hover:underline flex items-center gap-1"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Clear Blocker
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBlockerTask(task);
                                      setBlockerReason('');
                                      setBlockerError('');
                                      setActiveMenuTaskId(null);
                                    }}
                                    className="text-error font-semibold hover:underline flex items-center gap-1"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    Flag Blocker
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setActiveMenuTaskId(null)}
                                  className="text-on-surface-variant hover:text-on-surface"
                                >
                                  Close
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {canAssign && (
                  <button
                    type="button"
                    onClick={() => openAddTaskModal(stage)}
                    className="w-full py-2 bg-surface-container-lowest hover:bg-surface-container text-on-surface border border-outline-variant rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Task</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Employee Workload Matrix View */
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden shadow-sm">
          <div className="p-4 border-b border-outline-variant flex items-center justify-between bg-surface-container-low">
            <h2 className="text-base font-semibold text-on-surface">
              Staff Allocation & Performance Matrix
            </h2>
            {canAssign && (
              <button
                type="button"
                onClick={() => openAddTaskModal('Cutting')}
                className="px-3.5 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-semibold flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Assign Task</span>
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant text-xs text-on-surface-variant bg-surface-container-low">
                  <th className="p-4 font-semibold">Worker Name</th>
                  <th className="p-4 font-semibold">Specialty</th>
                  <th className="p-4 font-semibold">Active Tasks</th>
                  <th className="p-4 font-semibold">Completed This Week</th>
                  <th className="p-4 font-semibold">Workload Status</th>
                  <th className="p-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60 text-sm text-on-surface">
                {staff.map((member) => {
                  const memberTasks = tasks.filter((tk) => tk.assigneeId === member.id);
                  const blockedCount = memberTasks.filter((tk) => tk.blockerReason).length;
                  const statusLabel = !member.active
                    ? 'Deactivated'
                    : memberTasks.length >= 5
                    ? 'Heavy Workload'
                    : memberTasks.length >= 3
                    ? 'Optimal'
                    : 'Available';
                  const statusStyle = !member.active
                    ? 'bg-surface-container-high text-on-surface-variant'
                    : memberTasks.length >= 5
                    ? 'bg-error-container text-on-error-container'
                    : memberTasks.length >= 3
                    ? 'bg-secondary-container text-on-secondary-container'
                    : 'bg-tertiary-fixed text-on-tertiary-fixed';

                  return (
                    <tr key={member.id} className="hover:bg-surface-container-low/50">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <Avatar src={member.avatarUrl} name={member.name} size="sm" />
                          <div>
                            <p className="font-semibold text-on-surface">{member.name}</p>
                            <p className="text-xs text-on-surface-variant">
                              {member.title} · {member.role}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-on-surface-variant">{member.specialty}</td>
                      <td className="p-4 font-semibold tabular-nums">
                        {memberTasks.length} tasks
                        {blockedCount > 0 && (
                          <span className="ml-2 text-xs text-error">({blockedCount} blocked)</span>
                        )}
                      </td>
                      <td className="p-4 tabular-nums">{member.completedThisWeek} tasks</td>
                      <td className="p-4">
                        <span className={`text-xs px-2.5 py-1 rounded-md font-medium ${statusStyle}`}>
                          {statusLabel}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <button
                          type="button"
                          onClick={() => setManageWorkerId(member.id)}
                          className="px-3 py-1.5 bg-surface-container hover:bg-surface-variant rounded-lg text-xs font-semibold text-on-surface"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Assign Task Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Assign Production Task"
        subtitle="Only active atelier staff can be assigned to live production queues."
      >
        <form onSubmit={handleCreateTask} className="space-y-4">
          {taskError && (
            <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {taskError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Quick Link Existing Order (Optional)
            </label>
            <select
              onChange={(e) => {
                const ord = orders.find((o) => o.id === e.target.value);
                if (ord) {
                  const cust = customers.find((c) => c.id === ord.customerId);
                  setTaskOrderNum(ord.orderNumber);
                  setTaskGarment(ord.garmentCategory);
                  setTaskClient(cust?.name || '');
                  setTaskDueDate(ord.promisedDate);
                }
              }}
              defaultValue=""
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
            >
              <option value="">-- Enter custom or select active order --</option>
              {orders
                .filter((o) => o.stage !== 'Cancelled' && o.stage !== 'Delivered')
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderNumber} · {o.garmentCategory}
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Order Reference #
              </label>
              <input
                type="text"
                value={taskOrderNum}
                onChange={(e) => setTaskOrderNum(e.target.value)}
                placeholder="#SE-9495"
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Production Stage
              </label>
              <select
                value={taskStage}
                onChange={(e) => setTaskStage(e.target.value as WorkboardStage)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
              >
                {WORKBOARD_STAGES.map((s) => (
                  <option key={s.stage} value={s.stage}>
                    {s.stage}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Garment / Task Title *
            </label>
            <input
              type="text"
              required
              value={taskGarment}
              onChange={(e) => setTaskGarment(e.target.value)}
              placeholder="e.g., Silk Dinner Jacket"
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Client Name *
            </label>
            <input
              type="text"
              required
              value={taskClient}
              onChange={(e) => setTaskClient(e.target.value)}
              placeholder="Client full name"
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Assign to Active Staff *
              </label>
              <select
                value={taskAssigneeId}
                onChange={(e) => setTaskAssigneeId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
              >
                {activeStaffMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Due Date *
              </label>
              <input
                type="date"
                required
                value={taskDueDate}
                onChange={(e) => setTaskDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-medium text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold"
            >
              Assign Task
            </button>
          </div>
        </form>
      </Modal>

      {/* Flag Blocker Modal (FR-EMP-05) */}
      <Modal
        open={Boolean(blockerTask)}
        onClose={() => setBlockerTask(null)}
        title={`Flag Production Blocker · ${blockerTask?.orderNumber || ''}`}
        subtitle="Provide a clear blocker reason so the studio manager can respond immediately."
      >
        <form onSubmit={handleFlagBlockerSubmit} className="space-y-4">
          {blockerError && (
            <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {blockerError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Blocker Reason *
            </label>
            <textarea
              required
              rows={3}
              value={blockerReason}
              onChange={(e) => setBlockerReason(e.target.value)}
              placeholder="e.g., Fabric shortage: 2m Silk Habotai missing or awaiting client sleeve confirmation..."
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBlockerTask(null)}
              className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-medium text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-error text-on-error text-sm font-semibold"
            >
              Flag Blocker
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage Worker Tasks Modal */}
      <Modal
        open={Boolean(managedWorker)}
        onClose={() => setManageWorkerId(null)}
        title={managedWorker ? `${managedWorker.name} · Workload` : 'Worker'}
        subtitle={managedWorker ? `${managedWorker.title} (${managedWorker.specialty})` : ''}
      >
        {managedWorker && (
          <div className="space-y-4">
            <div className="space-y-2">
              {tasks.filter((tk) => tk.assigneeId === managedWorker.id).length === 0 ? (
                <p className="text-sm text-on-surface-variant py-4 text-center">
                  No tasks currently assigned to {managedWorker.name}.
                </p>
              ) : (
                tasks
                  .filter((tk) => tk.assigneeId === managedWorker.id)
                  .map((tk) => (
                    <div
                      key={tk.id}
                      className="p-3 rounded-lg border border-outline-variant bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-sm font-semibold text-on-surface">
                          <span className="font-mono text-primary mr-1.5">{tk.orderNumber}</span>
                          {tk.garmentTitle}
                        </div>
                        <div className="text-xs text-on-surface-variant">
                          {tk.stage} · Due {tk.dueLabel}
                          {tk.blockerReason && (
                            <span className="text-error font-semibold ml-1.5">
                              ({tk.blockerReason})
                            </span>
                          )}
                        </div>
                      </div>
                      {canAssign && (
                        <select
                          value={tk.assigneeId}
                          onChange={(e) => reassignTask(tk.id, e.target.value)}
                          className="px-2.5 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-xs text-on-surface"
                          aria-label={`Reassign ${tk.orderNumber}`}
                        >
                          {activeStaffMembers.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  ))
              )}
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setManageWorkerId(null)}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
