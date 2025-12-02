import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Eye, ExternalLink, X, Pause, Play, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import type { SyncHistory } from '@/types/sync-history';
import { cn } from '@/lib/utils';
import { usePauseSyncJob, useResumeSyncJob } from '@/hooks/useAzureDevOps';
import { azureDevOpsApi } from '@/lib/api/azure-devops';
import { useToast } from '@/hooks/use-toast';
import { useQueryClient } from '@tanstack/react-query';
import { CancelSyncModal } from '@/components/CancelSyncModal';

interface SyncHistoryTableProps {
  syncHistory: SyncHistory[];
  isLoading: boolean;
  jobStates?: Record<string, 'waiting' | 'active' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'delayed'>;
  deletionStatuses?: Record<string, { isDeleting: boolean; deleted?: number; total?: number }>;
  onJobStateUpdate?: (syncId: string, state: 'waiting' | 'active' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'delayed') => void;
}

const statusConfig: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; }> = {
  completed: { label: 'Completed', variant: 'default' },
  failed: { label: 'Failed', variant: 'destructive' },
  in_progress: { label: 'In Progress', variant: 'secondary' },
  cancelled: { label: 'Cancelled', variant: 'outline' },
  pending: { label: 'Pending', variant: 'outline' },
  paused: { label: 'Paused', variant: 'outline' },
};

function formatDuration(durationMs?: number): string {
  if (!durationMs) return '-';
  const seconds = Math.floor(durationMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  } else {
    return `${seconds}s`;
  }
}

export function SyncHistoryTable({ syncHistory, isLoading, jobStates = {}, deletionStatuses = {}, onJobStateUpdate }: SyncHistoryTableProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [syncToCancel, setSyncToCancel] = useState<SyncHistory | null>(null);
  const pauseMutation = usePauseSyncJob();
  const resumeMutation = useResumeSyncJob();

  const handleCancelClick = (sync: SyncHistory) => {
    if (!sync.project_name) {
      toast({
        title: 'Cannot cancel sync',
        description: 'Project name is missing.',
        variant: 'destructive',
      });
      return;
    }

    // If no jobId, we can't cancel via API
    if (!sync.jobId) {
      toast({
        title: 'Cannot cancel sync',
        description: 'This sync does not have a job ID and cannot be cancelled via API.',
        variant: 'destructive',
      });
      return;
    }

    setSyncToCancel(sync);
    setCancelModalOpen(true);
  };

  const handleCancelConfirm = async () => {
    if (!syncToCancel || !syncToCancel.jobId || !syncToCancel.project_name) {
      setCancelModalOpen(false);
      return;
    }

    setCancelling(syncToCancel.id);
    try {
      const response = await azureDevOpsApi.cancelSyncJob(syncToCancel.project_name, syncToCancel.jobId);
      if (response.success) {
        // Immediately mark job as cancelled in job states to stop polling
        if (onJobStateUpdate) {
          onJobStateUpdate(syncToCancel.id, 'cancelled');
        }

        toast({
          title: 'Sync cancelled',
          description: 'The sync job has been cancelled successfully.',
        });

        // Invalidate and refetch to get updated status
        await queryClient.invalidateQueries({ queryKey: ['sync-management'] });
        await queryClient.refetchQueries({ queryKey: ['sync-management'] });

        setCancelModalOpen(false);
        setSyncToCancel(null);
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
      setCancelling(null);
    }
  };

  const handlePause = async (sync: SyncHistory) => {
    if (!sync.jobId || !sync.project_name) return;
    try {
      await pauseMutation.mutateAsync({
        projectName: sync.project_name,
        jobId: sync.jobId,
      });
      toast({
        title: 'Sync paused',
        description: 'The sync job has been paused successfully.',
      });
      queryClient.invalidateQueries({ queryKey: ['sync-management'] });
    } catch (error) {
      toast({
        title: 'Failed to pause sync',
        description: error instanceof Error ? error.message : 'An error occurred',
        variant: 'destructive',
      });
    }
  };

  const handleResume = async (sync: SyncHistory) => {
    if (!sync.jobId || !sync.project_name) return;
    try {
      await resumeMutation.mutateAsync({
        projectName: sync.project_name,
        jobId: sync.jobId,
      });
      toast({
        title: 'Sync resumed',
        description: 'The sync job has been resumed successfully.',
      });
      queryClient.invalidateQueries({ queryKey: ['sync-management'] });
    } catch (error) {
      toast({
        title: 'Failed to resume sync',
        description: error instanceof Error ? error.message : 'An error occurred',
        variant: 'destructive',
      });
    }
  };

  const canCancel = (sync: SyncHistory) => {
    // Check if sync is active
    const isActive = sync.status === 'in_progress' || sync.status === 'pending' || sync.status === 'paused';
    return isActive;
  };

  const shouldShowPause = (sync: SyncHistory) => {
    // Don't show pause button for cancelled or failed syncs
    if (sync.status === 'cancelled' || sync.status === 'failed' || sync.status === 'completed') {
      return false;
    }
    // Show pause button if status is in_progress or pending (even without jobId)
    // But don't show if the job is actually paused or cancelled
    const actualJobState = jobStates[sync.id];
    if (actualJobState === 'paused' || actualJobState === 'cancelled' || actualJobState === 'failed' || actualJobState === 'completed') {
      return false;
    }
    return sync.status === 'in_progress' || sync.status === 'pending';
  };

  const shouldShowResume = (sync: SyncHistory) => {
    // Don't show resume button for cancelled or failed syncs
    if (sync.status === 'cancelled' || sync.status === 'failed' || sync.status === 'completed') {
      return false;
    }
    // Show resume button if status is paused OR if job state is paused (even if sync history doesn't reflect it)
    // But not if the job is cancelled
    const actualJobState = jobStates[sync.id];
    if (actualJobState === 'cancelled' || actualJobState === 'failed' || actualJobState === 'completed') {
      return false;
    }
    return sync.status === 'paused' || actualJobState === 'paused';
  };

  const canPause = (sync: SyncHistory) => {
    // Can actually pause only if we have a jobId
    return sync.jobId && shouldShowPause(sync);
  };

  const canResume = (sync: SyncHistory) => {
    // Can actually resume only if we have a jobId
    return sync.jobId && shouldShowResume(sync);
  };

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-16 bg-muted animate-pulse rounded" />
        ))}
      </div>
    );
  }

  if (syncHistory.length === 0 && !isLoading) {
    return null; // Empty state is handled by parent component
  }

  return (
    <TooltipProvider>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date/Time</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Source → Target</TableHead>
              <TableHead>Project</TableHead>
              <TableHead>Items</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {syncHistory.map((sync) => {
              const status = statusConfig[sync.status] || statusConfig.pending;
              const createdAt = new Date(sync.created_at);
              const successRate = sync.total_items > 0
                ? ((sync.items_created / sync.total_items) * 100).toFixed(0)
                : '0';
              
              // Check if deletion is in progress for this sync
              const deletionStatus = deletionStatuses[sync.id];
              const isDeleting = deletionStatus?.isDeleting || false;
              const isActiveSync = sync.status === 'pending' || sync.status === 'in_progress';

              return (
                <TableRow key={sync.id}>
                  <TableCell className="font-medium">
                    <div className="flex flex-col">
                      <span>{format(createdAt, 'MMM dd, yyyy')}</span>
                      <span className="text-xs text-muted-foreground">
                        {format(createdAt, 'HH:mm:ss')}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <Badge variant={status.variant}>{status.label}</Badge>
                      {isDeleting && isActiveSync && (
                        <div className="flex items-center gap-1 text-xs text-orange-600 dark:text-orange-400">
                          <Trash2 className="w-3 h-3" />
                          <span>Deleting items...</span>
                        </div>
                      )}
                      {!isDeleting && isActiveSync && sync.overwrite_mode && sync.deletion_count === 0 && (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <span>Preparing deletion...</span>
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="text-sm capitalize">{sync.source_type}</span>
                      <span className="text-xs text-muted-foreground">→</span>
                      <span className="text-sm capitalize">{sync.target_type}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium">{sync.project_name}</span>
                      {sync.overwrite_mode && (
                        <Badge variant="outline" className="w-fit mt-1 text-xs">
                          Overwrite
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="text-sm">
                        {sync.items_created}/{sync.total_items} created
                      </span>
                      {sync.items_failed > 0 && (
                        <span className="text-xs text-destructive">
                          {sync.items_failed} failed
                        </span>
                      )}
                      {sync.overwrite_mode && sync.deletion_count > 0 && (
                        <span className="text-xs text-orange-600 dark:text-orange-400">
                          {sync.deletion_count} deleted
                        </span>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {successRate}% success
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    {sync.duration_ms ? formatDuration(sync.duration_ms) : '-'}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      {canCancel(sync) && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleCancelClick(sync)}
                              disabled={cancelling === sync.id || !sync.jobId}
                            >
                              <X className="h-4 w-4 mr-1" />
                              Cancel
                            </Button>
                          </TooltipTrigger>
                          {!sync.jobId && (
                            <TooltipContent>
                              <p>Job ID is missing. Cannot cancel this sync.</p>
                            </TooltipContent>
                          )}
                        </Tooltip>
                      )}
                      {shouldShowPause(sync) && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handlePause(sync)}
                              disabled={pauseMutation.isPending || !sync.jobId}
                            >
                              <Pause className="h-4 w-4 mr-1" />
                              Pause
                            </Button>
                          </TooltipTrigger>
                          {!sync.jobId && (
                            <TooltipContent>
                              <p>Job ID is missing. Cannot pause this sync.</p>
                            </TooltipContent>
                          )}
                        </Tooltip>
                      )}
                      {shouldShowResume(sync) && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleResume(sync)}
                              disabled={resumeMutation.isPending || !sync.jobId}
                            >
                              <Play className="h-4 w-4 mr-1" />
                              Resume
                            </Button>
                          </TooltipTrigger>
                          {!sync.jobId && (
                            <TooltipContent>
                              <p>Job ID is missing. Cannot resume this sync.</p>
                            </TooltipContent>
                          )}
                        </Tooltip>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(`/sync-management/${sync.id}`)}
                      >
                        <Eye className="h-4 w-4 mr-2" />
                        View
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <CancelSyncModal
        open={cancelModalOpen}
        onOpenChange={setCancelModalOpen}
        onConfirm={handleCancelConfirm}
        isCancelling={cancelling !== null}
        projectName={syncToCancel?.project_name}
      />
    </TooltipProvider>
  );
}

