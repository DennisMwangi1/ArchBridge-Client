import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  Clock,
  ExternalLink,
  AlertTriangle,
  Loader2,
  Package,
  Layers,
  FileText,
  ChevronDown,
  ChevronRight,
  X,
  Pause,
  Play,
  Trash2,
} from 'lucide-react';
import { useSyncHistory, useSyncHistoryItems } from '@/hooks/useSyncHistory';
import { ErrorState } from '@/components/ErrorState';
import { CancelSyncModal } from '@/components/CancelSyncModal';
import { usePauseSyncJob, useResumeSyncJob } from '@/hooks/useAzureDevOps';
import { azureDevOpsApi } from '@/lib/api/azure-devops';
import { useToast } from '@/hooks/use-toast';
import { useQueryClient } from '@tanstack/react-query';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import type { SyncHistoryItem } from '@/types/sync-history';

const statusConfig: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; icon: React.ReactNode; }> = {
  completed: { label: 'Completed', variant: 'default', icon: <CheckCircle className="h-4 w-4" /> },
  failed: { label: 'Failed', variant: 'destructive', icon: <XCircle className="h-4 w-4" /> },
  in_progress: { label: 'In Progress', variant: 'secondary', icon: <Loader2 className="h-4 w-4 animate-spin" /> },
  cancelled: { label: 'Cancelled', variant: 'outline', icon: <XCircle className="h-4 w-4" /> },
  pending: { label: 'Pending', variant: 'outline', icon: <Clock className="h-4 w-4" /> },
  paused: { label: 'Paused', variant: 'outline', icon: <Pause className="h-4 w-4" /> },
};

const itemTypeIcons: Record<string, React.ReactNode> = {
  epic: <Layers className="h-4 w-4" />,
  feature: <Package className="h-4 w-4" />,
  user_story: <FileText className="h-4 w-4" />,
};

function formatDuration(durationMs?: number): string {
  if (!durationMs) return '-';
  const seconds = Math.floor(durationMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  } else {
    return `${seconds}s`;
  }
}

export default function SyncManagementDetail() {
  const { id } = useParams<{ id: string; }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(['epic', 'feature', 'user_story']) // All sections expanded by default
  );
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const pauseMutation = usePauseSyncJob();
  const resumeMutation = useResumeSyncJob();

  const {
    data: syncHistory,
    isLoading,
    error,
    refetch: refetchSyncHistory,
  } = useSyncHistory(id);

  const {
    data: itemsData,
    isLoading: itemsLoading,
    refetch: refetchItems,
  } = useSyncHistoryItems(id);

  const toggleSection = (type: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  };

  const handleCancelClick = () => {
    if (!syncHistory?.jobId || !syncHistory?.project_name) {
      toast({
        title: 'Cannot cancel sync',
        description: 'Job ID or project name is missing.',
        variant: 'destructive',
      });
      return;
    }
    setCancelModalOpen(true);
  };

  const handleCancelConfirm = async () => {
    if (!syncHistory?.jobId || !syncHistory?.project_name) {
      setCancelModalOpen(false);
      return;
    }
    setCancelling(true);
    try {
      const response = await azureDevOpsApi.cancelSyncJob(syncHistory.project_name, syncHistory.jobId);
      if (response.success) {
        // Immediately mark job as cancelled to stop polling
        setActualJobState('cancelled');

        toast({
          title: 'Sync cancelled',
          description: 'The sync job has been cancelled successfully.',
        });

        // Invalidate and refetch to get updated status
        await queryClient.invalidateQueries({ queryKey: ['sync-management'] });
        await queryClient.invalidateQueries({ queryKey: ['sync-management', id] });
        await refetchSyncHistory();

        setCancelModalOpen(false);
      } else {
        throw new Error(response.error || 'Failed to cancel sync job');
      }
    } catch (error) {
      toast({
        title: 'Failed to cancel sync',
        description: error instanceof Error ? error.message : 'An error occurred',
        variant: 'destructive',
      });
    } finally {
      setCancelling(false);
    }
  };

  const handlePause = async () => {
    if (!syncHistory?.jobId || !syncHistory?.project_name) return;
    try {
      await pauseMutation.mutateAsync({
        projectName: syncHistory.project_name,
        jobId: syncHistory.jobId,
      });
      toast({
        title: 'Sync paused',
        description: 'The sync job has been paused successfully.',
      });
      queryClient.invalidateQueries({ queryKey: ['sync-management'] });
      queryClient.invalidateQueries({ queryKey: ['sync-management', id] });
      refetchSyncHistory();
    } catch (error) {
      toast({
        title: 'Failed to pause sync',
        description: error instanceof Error ? error.message : 'An error occurred',
        variant: 'destructive',
      });
    }
  };

  const handleResume = async () => {
    if (!syncHistory?.jobId || !syncHistory?.project_name) return;
    try {
      await resumeMutation.mutateAsync({
        projectName: syncHistory.project_name,
        jobId: syncHistory.jobId,
      });
      toast({
        title: 'Sync resumed',
        description: 'The sync job has been resumed successfully.',
      });
      queryClient.invalidateQueries({ queryKey: ['sync-management'] });
      queryClient.invalidateQueries({ queryKey: ['sync-management', id] });
      refetchSyncHistory();
    } catch (error) {
      toast({
        title: 'Failed to resume sync',
        description: error instanceof Error ? error.message : 'An error occurred',
        variant: 'destructive',
      });
    }
  };

  // Track actual job state (may differ from sync history status)
  const [actualJobState, setActualJobState] = useState<'waiting' | 'active' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'delayed' | null>(null);
  // Track deletion status
  const [deletionStatus, setDeletionStatus] = useState<{ isDeleting: boolean; deleted?: number; total?: number } | null>(null);

  // Check job status if sync is active to detect paused jobs and stale syncs
  useEffect(() => {
    if (!syncHistory || !syncHistory.jobId || !syncHistory.project_name) {
      return;
    }

    // Don't check if already cancelled
    if (syncHistory.status === 'cancelled') {
      if (actualJobState !== 'cancelled') {
        setActualJobState('cancelled');
      }
      return;
    }

    // Don't check if job state is cancelled
    if (actualJobState === 'cancelled') {
      return;
    }

    // Check for active syncs (in_progress, pending, or paused)
    const isActive = syncHistory.status === 'in_progress' || syncHistory.status === 'pending' || syncHistory.status === 'paused';
    if (!isActive) {
      setActualJobState(null);
      setDeletionStatus(null);
      return;
    }

    const checkJobStatus = async () => {
      // Don't check if sync history shows cancelled (actualJobState check already handled above)
      if (syncHistory.status === 'cancelled') {
        return;
      }

      try {
        const response = await azureDevOpsApi.getSyncJobStatus(
          syncHistory.project_name,
          syncHistory.jobId
        );

        if (response.success && response.data) {
          const jobState = response.data.state;

          // If cancelled, stop polling immediately
          if (jobState === 'cancelled') {
            setActualJobState('cancelled');
            setDeletionStatus(null);
            refetchSyncHistory();
            return;
          }

          setActualJobState(jobState);

          // Track deletion status if available
          if (response.data.deletion) {
            setDeletionStatus({
              isDeleting: response.data.deletion.isDeleting,
              deleted: response.data.deletion.deleted,
              total: response.data.deletion.total,
            });
          } else {
            setDeletionStatus(null);
          }

          // If job is in terminal state but sync history says in_progress, refresh
          const isTerminalState = jobState === 'completed' || jobState === 'failed';
          if (isTerminalState && syncHistory.status === 'in_progress') {
            // Refresh sync history to get updated status
            refetchSyncHistory();
          }
        }
      } catch (error) {
        // If job doesn't exist (404), it might be cancelled
        if (error instanceof Error && (error.message.includes('404') || error.message.includes('not found'))) {
          setActualJobState('cancelled');
          refetchSyncHistory();
        } else {
          // Silently fail for other errors - job might not exist anymore
          console.debug('Failed to check job status:', error);
          setActualJobState(null);
        }
      }
    };

    // Check every 5 seconds for active syncs
    const interval = setInterval(checkJobStatus, 5000);
    checkJobStatus(); // Check immediately

    return () => clearInterval(interval);
  }, [syncHistory?.id, syncHistory?.status, syncHistory?.jobId, syncHistory?.project_name, actualJobState, refetchSyncHistory]);

  const shouldShowCancel = syncHistory && (syncHistory.status === 'in_progress' || syncHistory.status === 'pending' || syncHistory.status === 'paused');

  const shouldShowPause = syncHistory &&
    syncHistory.status !== 'cancelled' &&
    syncHistory.status !== 'failed' &&
    syncHistory.status !== 'completed' &&
    (syncHistory.status === 'in_progress' || syncHistory.status === 'pending') &&
    actualJobState !== 'paused' &&
    actualJobState !== 'cancelled' &&
    actualJobState !== 'failed' &&
    actualJobState !== 'completed';

  // Show resume if sync history says paused OR if actual job state is paused
  // But not if cancelled, failed, or completed
  const shouldShowResume = syncHistory &&
    syncHistory.status !== 'cancelled' &&
    syncHistory.status !== 'failed' &&
    syncHistory.status !== 'completed' &&
    (syncHistory.status === 'paused' || actualJobState === 'paused') &&
    actualJobState !== 'cancelled' &&
    actualJobState !== 'failed' &&
    actualJobState !== 'completed';

  const canCancel = syncHistory && syncHistory.jobId && shouldShowCancel;
  const canPause = syncHistory && syncHistory.jobId && shouldShowPause;
  const canResume = syncHistory && syncHistory.jobId && shouldShowResume;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !syncHistory) {
    return (
      <ErrorState
        title="Failed to load sync management"
        description="The sync management record could not be found or loaded."
        error={error}
        retry={{ onClick: () => window.location.reload() }}
      />
    );
  }

  const status = statusConfig[syncHistory.status] || statusConfig.pending;
  const startedAt = syncHistory.started_at ? new Date(syncHistory.started_at) : null;
  const completedAt = syncHistory.completed_at ? new Date(syncHistory.completed_at) : null;
  const items = itemsData?.data || [];

  // Group items by type
  const itemsByType = items.reduce((acc, item) => {
    if (!acc[item.item_type]) {
      acc[item.item_type] = { created: 0, failed: 0, items: [] };
    }
    if (item.status === 'created') {
      acc[item.item_type].created++;
    } else if (item.status === 'failed') {
      acc[item.item_type].failed++;
    }
    acc[item.item_type].items.push(item);
    return acc;
  }, {} as Record<string, { created: number; failed: number; items: SyncHistoryItem[]; }>);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate('/sync-management')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-foreground">Sync Details</h1>
            <p className="text-muted-foreground">
              {syncHistory.project_name} • {startedAt && format(startedAt, 'MMM dd, yyyy HH:mm:ss')}
            </p>
          </div>
        </div>
        <TooltipProvider>
          <div className="flex items-center gap-3">
            {shouldShowCancel && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    onClick={handleCancelClick}
                    disabled={cancelling || !syncHistory?.jobId}
                    className="flex items-center gap-2"
                  >
                    <X className="h-4 w-4" />
                    Cancel
                  </Button>
                </TooltipTrigger>
                {!syncHistory?.jobId && (
                  <TooltipContent>
                    <p>Job ID is missing. Cannot cancel this sync.</p>
                  </TooltipContent>
                )}
              </Tooltip>
            )}
            {shouldShowPause && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    onClick={handlePause}
                    disabled={pauseMutation.isPending || !syncHistory?.jobId}
                    className="flex items-center gap-2"
                  >
                    <Pause className="h-4 w-4" />
                    Pause
                  </Button>
                </TooltipTrigger>
                {!syncHistory?.jobId && (
                  <TooltipContent>
                    <p>Job ID is missing. Cannot pause this sync.</p>
                  </TooltipContent>
                )}
              </Tooltip>
            )}
            {shouldShowResume && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    onClick={handleResume}
                    disabled={resumeMutation.isPending || !syncHistory?.jobId}
                    className="flex items-center gap-2"
                  >
                    <Play className="h-4 w-4" />
                    Resume
                  </Button>
                </TooltipTrigger>
                {!syncHistory?.jobId && (
                  <TooltipContent>
                    <p>Job ID is missing. Cannot resume this sync.</p>
                  </TooltipContent>
                )}
              </Tooltip>
            )}
            <div className="flex items-center gap-2">
              <Badge variant={status.variant} className="flex items-center gap-2">
                {status.icon}
                {status.label}
              </Badge>
              {deletionStatus?.isDeleting && (
                <Badge variant="outline" className="flex items-center gap-1 text-orange-600 dark:text-orange-400 border-orange-200 dark:border-orange-800">
                  <Trash2 className="h-3 w-3" />
                  <span>Deleting items...</span>
                </Badge>
              )}
            </div>
          </div>
        </TooltipProvider>
      </div>

      {/* Summary Card */}
      <Card>
        <CardHeader>
          <CardTitle>Summary</CardTitle>
          <CardDescription>Overview of the synchronization operation</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-sm text-muted-foreground mb-1">Source → Target</div>
              <div className="text-lg font-semibold capitalize">
                {syncHistory.source_type} → {syncHistory.target_type}
              </div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground mb-1">Project</div>
              <div className="text-lg font-semibold">{syncHistory.project_name}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground mb-1">Duration</div>
              <div className="text-lg font-semibold">
                {syncHistory.duration_ms ? formatDuration(syncHistory.duration_ms) : '-'}
              </div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground mb-1">Success Rate</div>
              <div className="text-lg font-semibold">
                {syncHistory.total_items > 0
                  ? ((syncHistory.items_created / syncHistory.total_items) * 100).toFixed(1)
                  : '0'}
                %
              </div>
            </div>
          </div>

          {/* Show deletion status for active syncs */}
          {deletionStatus?.isDeleting && (
            <Alert className="mt-4 border-orange-200 dark:border-orange-800 bg-orange-50 dark:bg-orange-950">
              <Trash2 className="h-4 w-4 text-orange-600 dark:text-orange-400" />
              <AlertDescription>
                <div className="flex items-center justify-between">
                  <div>
                    <strong className="text-orange-700 dark:text-orange-300">Deleting items...</strong>
                    {deletionStatus.total !== undefined && deletionStatus.deleted !== undefined && (
                      <p className="text-sm text-orange-600 dark:text-orange-400 mt-1">
                        Deleted {deletionStatus.deleted} of {deletionStatus.total} work items
                      </p>
                    )}
                  </div>
                </div>
              </AlertDescription>
            </Alert>
          )}

          {/* Show deletion information for completed syncs or when deletion is not active */}
          {syncHistory.overwrite_mode && syncHistory.deletion_count > 0 && !deletionStatus?.isDeleting && (
            <Alert className="mt-4">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                <strong>Overwrite Mode:</strong> {syncHistory.deletion_count} existing work items were deleted before syncing.
              </AlertDescription>
            </Alert>
          )}

          {/* Show preparing deletion message for active syncs with overwrite mode but no deletion yet */}
          {syncHistory.overwrite_mode && 
           syncHistory.deletion_count === 0 && 
           (syncHistory.status === 'pending' || syncHistory.status === 'in_progress') &&
           !deletionStatus?.isDeleting && (
            <Alert className="mt-4 border-orange-200 dark:border-orange-800 bg-orange-50 dark:bg-orange-950">
              <Trash2 className="h-4 w-4 text-orange-600 dark:text-orange-400" />
              <AlertDescription>
                <strong className="text-orange-700 dark:text-orange-300">Preparing deletion...</strong>
                <p className="text-sm text-orange-600 dark:text-orange-400 mt-1">
                  Checking for existing work items to delete before syncing.
                </p>
              </AlertDescription>
            </Alert>
          )}

          {syncHistory.error_message && (
            <Alert variant="destructive" className="mt-4">
              <XCircle className="h-4 w-4" />
              <AlertDescription>
                <strong>Error:</strong> {syncHistory.error_message}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Breakdown by Type */}
      <Card>
        <CardHeader>
          <CardTitle>Breakdown by Type</CardTitle>
          <CardDescription>Items created and failed by work item type</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="p-4 border rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <Layers className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <span className="font-semibold">Epics</span>
              </div>
              <div className="text-2xl font-bold">
                {syncHistory.epics_created}/{syncHistory.epics_created + syncHistory.epics_failed}
              </div>
              {syncHistory.epics_failed > 0 && (
                <div className="text-sm text-destructive mt-1">
                  {syncHistory.epics_failed} failed
                </div>
              )}
            </div>
            <div className="p-4 border rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <Package className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                <span className="font-semibold">Features</span>
              </div>
              <div className="text-2xl font-bold">
                {syncHistory.features_created}/{syncHistory.features_created + syncHistory.features_failed}
              </div>
              {syncHistory.features_failed > 0 && (
                <div className="text-sm text-destructive mt-1">
                  {syncHistory.features_failed} failed
                </div>
              )}
            </div>
            <div className="p-4 border rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <FileText className="h-5 w-5 text-orange-600 dark:text-orange-400" />
                <span className="font-semibold">User Stories</span>
              </div>
              <div className="text-2xl font-bold">
                {syncHistory.user_stories_created}/{syncHistory.user_stories_created + syncHistory.user_stories_failed}
              </div>
              {syncHistory.user_stories_failed > 0 && (
                <div className="text-sm text-destructive mt-1">
                  {syncHistory.user_stories_failed} failed
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Items List */}
      <Card>
        <CardHeader>
          <CardTitle>Items</CardTitle>
          <CardDescription>
            Detailed list of all items processed during this sync
          </CardDescription>
        </CardHeader>
        <CardContent>
          {itemsLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              No items found for this sync
            </div>
          ) : (
            <div className="space-y-4">
              {Object.entries(itemsByType).map(([type, typeData]) => {
                const isExpanded = expandedSections.has(type);
                return (
                  <Collapsible
                    key={type}
                    open={isExpanded}
                    onOpenChange={() => toggleSection(type)}
                  >
                    <CollapsibleTrigger asChild>
                      <Button
                        variant="ghost"
                        className="w-full justify-between p-4 h-auto hover:bg-muted/50"
                      >
                        <div className="flex items-center gap-2">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                          {itemTypeIcons[type]}
                          <h3 className="text-lg font-semibold capitalize">
                            {type.replace('_', ' ')} ({typeData.items.length})
                          </h3>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <span className="text-green-600 dark:text-green-400">
                            {typeData.created} created
                          </span>
                          {typeData.failed > 0 && (
                            <span className="text-red-600 dark:text-red-400">
                              {typeData.failed} failed
                            </span>
                          )}
                        </div>
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="rounded-md border mt-2">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Name</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Azure DevOps ID</TableHead>
                              <TableHead>Created By</TableHead>
                              <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {typeData.items.map((item) => (
                              <TableRow key={item.id}>
                                <TableCell className="font-medium">{item.item_name}</TableCell>
                                <TableCell>
                                  <Badge
                                    variant={
                                      item.status === 'created'
                                        ? 'default'
                                        : item.status === 'undone'
                                          ? 'secondary'
                                          : 'destructive'
                                    }
                                  >
                                    {item.status === 'created' ? (
                                      <CheckCircle className="h-3 w-3 mr-1" />
                                    ) : item.status === 'undone' ? (
                                      <XCircle className="h-3 w-3 mr-1" />
                                    ) : (
                                      <XCircle className="h-3 w-3 mr-1" />
                                    )}
                                    {item.status}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  {item.azure_devops_id ? (
                                    <span className="font-mono">{item.azure_devops_id}</span>
                                  ) : (
                                    <span className="text-muted-foreground">-</span>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {item.changed_by_user ? (
                                    <div className="flex items-center gap-2">
                                      {(item.changed_by_user.imageUrl || item.changed_by_user._links?.avatar?.href) && (
                                        <img
                                          src={item.changed_by_user.imageUrl || item.changed_by_user._links?.avatar?.href}
                                          alt={item.changed_by_user.displayName || 'User'}
                                          className="w-6 h-6 rounded-full"
                                          onError={(e) => {
                                            // Hide image if it fails to load
                                            e.currentTarget.style.display = 'none';
                                          }}
                                        />
                                      )}
                                      <div className="flex flex-col">
                                        <span className="text-sm font-medium">
                                          {item.changed_by_user.displayName || item.changed_by_user.uniqueName || 'Unknown'}
                                        </span>
                                        {item.changed_by_user.uniqueName && item.changed_by_user.displayName && (
                                          <span className="text-xs text-muted-foreground">
                                            {item.changed_by_user.uniqueName}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-muted-foreground">-</span>
                                  )}
                                </TableCell>
                                <TableCell className="text-right">
                                  {item.azure_devops_url && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      asChild
                                    >
                                      <a
                                        href={item.azure_devops_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                      >
                                        <ExternalLink className="h-4 w-4 mr-2" />
                                        View
                                      </a>
                                    </Button>
                                  )}
                                  {item.error_message && (
                                    <div className="text-xs text-destructive mt-1">
                                      {item.error_message}
                                    </div>
                                  )}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Timing Information */}
      <Card>
        <CardHeader>
          <CardTitle>Timing Information</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <div className="text-sm text-muted-foreground mb-1">Started At</div>
              <div className="font-medium">
                {startedAt ? format(startedAt, 'PPpp') : '-'}
              </div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground mb-1">Completed At</div>
              <div className="font-medium">
                {completedAt ? format(completedAt, 'PPpp') : '-'}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Cancel Confirmation Modal */}
      <CancelSyncModal
        open={cancelModalOpen}
        onOpenChange={setCancelModalOpen}
        onConfirm={handleCancelConfirm}
        isCancelling={cancelling}
        projectName={syncHistory?.project_name}
      />

    </div>
  );
}

