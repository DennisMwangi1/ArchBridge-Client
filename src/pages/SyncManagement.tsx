import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import { SyncHistoryStats } from '@/components/sync-history/SyncHistoryStats';
import { SyncHistoryFilters } from '@/components/sync-history/SyncHistoryFilters';
import { SyncHistoryTable } from '@/components/sync-history/SyncHistoryTable';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { useSyncHistoryList, useSyncHistoryStats } from '@/hooks/useSyncHistory';
import { azureDevOpsApi } from '@/lib/api/azure-devops';
import { useQueryClient } from '@tanstack/react-query';
import { History, RefreshCw } from 'lucide-react';
import type { SyncHistoryFilters as SyncHistoryFiltersType } from '@/types/sync-history';
import type { SyncHistory } from '@/types/sync-history';

const DEFAULT_LIMIT = 50;

export default function SyncManagement() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<SyncHistoryFiltersType>({
    limit: DEFAULT_LIMIT,
    offset: 0,
  });

  const {
    data: syncHistoryData,
    isLoading,
    error,
    refetch,
  } = useSyncHistoryList(filters);

  const {
    data: stats,
    isLoading: statsLoading,
  } = useSyncHistoryStats(filters.start_date, filters.end_date);

  // Track job states for syncs (to detect paused jobs even if sync history doesn't reflect it)
  const [jobStates, setJobStates] = useState<Record<string, 'waiting' | 'active' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'delayed'>>({});
  // Track deletion status for active syncs
  const [deletionStatuses, setDeletionStatuses] = useState<Record<string, { isDeleting: boolean; deleted?: number; total?: number }>>({});

  // Check job status for stale in_progress syncs and detect paused jobs
  useEffect(() => {
    if (!syncHistoryData?.data) return;

    const checkStaleSyncs = async () => {
      const activeSyncs = syncHistoryData.data.filter(
        (sync: SyncHistory) =>
          (sync.status === 'in_progress' || sync.status === 'pending' || sync.status === 'paused') &&
          sync.jobId &&
          sync.project_name &&
          jobStates[sync.id] !== 'cancelled' // Exclude if we know it's cancelled
      );

      if (activeSyncs.length === 0) return;

      // Check job status for each active sync
      const statusChecks = activeSyncs.map(async (sync: SyncHistory) => {
        try {
          const response = await azureDevOpsApi.getSyncJobStatus(
            sync.project_name,
            sync.jobId!
          );

          if (response.success && response.data) {
            const jobState = response.data.state;

            // If job is cancelled, mark it and stop checking
            if (jobState === 'cancelled') {
              setJobStates(prev => ({
                ...prev,
                [sync.id]: 'cancelled'
              }));
              // Clear deletion status for cancelled jobs
              setDeletionStatuses(prev => {
                const next = { ...prev };
                delete next[sync.id];
                return next;
              });
              // Invalidate to refresh sync history
              queryClient.invalidateQueries({ queryKey: ['sync-management'] });
              return;
            }

            // Store job state for UI decisions
            setJobStates(prev => ({
              ...prev,
              [sync.id]: jobState
            }));

            // Track deletion status if available
            if (response.data.deletion) {
              setDeletionStatuses(prev => ({
                ...prev,
                [sync.id]: {
                  isDeleting: response.data.deletion!.isDeleting,
                  deleted: response.data.deletion!.deleted,
                  total: response.data.deletion!.total,
                }
              }));
            } else {
              // Clear deletion status if not deleting
              setDeletionStatuses(prev => {
                const next = { ...prev };
                delete next[sync.id];
                return next;
              });
            }

            // If job is in terminal state but sync history says in_progress, refresh
            if ((jobState === 'completed' || jobState === 'failed') &&
              sync.status === 'in_progress') {
              // Invalidate queries to trigger refresh
              queryClient.invalidateQueries({ queryKey: ['sync-management'] });
            }
          }
        } catch (error) {
          // If job doesn't exist (404), it might be cancelled - mark as cancelled
          if (error instanceof Error && error.message.includes('404')) {
            setJobStates(prev => ({
              ...prev,
              [sync.id]: 'cancelled'
            }));
            queryClient.invalidateQueries({ queryKey: ['sync-management'] });
          } else {
            // Silently fail for other errors - job might not exist anymore
            console.debug('Failed to check job status for sync:', sync.id, error);
          }
        }
      });

      await Promise.all(statusChecks);
    };

    // Check stale syncs every 10 seconds
    const interval = setInterval(checkStaleSyncs, 10000);
    checkStaleSyncs(); // Check immediately

    return () => clearInterval(interval);
  }, [syncHistoryData?.data, queryClient]);

  const handleFiltersChange = (newFilters: SyncHistoryFiltersType) => {
    setFilters(newFilters);
  };

  const handleResetFilters = () => {
    setFilters({
      limit: DEFAULT_LIMIT,
      offset: 0,
    });
  };

  const handlePageChange = (newOffset: number) => {
    setFilters({
      ...filters,
      offset: newOffset,
    });
  };

  const pagination = syncHistoryData?.pagination;
  const hasMore = pagination?.has_more || false;
  const currentPage = Math.floor((filters.offset || 0) / (filters.limit || DEFAULT_LIMIT)) + 1;
  const totalPages = pagination
    ? Math.ceil(pagination.total / (filters.limit || DEFAULT_LIMIT))
    : 1;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground mb-2 flex items-center gap-2">
          <History className="w-8 h-8" />
          Sync Management
        </h1>
        <p className="text-muted-foreground">
          View, manage, and track all synchronization operations and their results.
        </p>
      </div>

      {/* Stats */}
      <SyncHistoryStats stats={stats} isLoading={statsLoading} />

      {/* Filters */}
      <SyncHistoryFilters
        filters={filters}
        onFiltersChange={handleFiltersChange}
        onReset={handleResetFilters}
      />

      {/* Main Content */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Sync Management</CardTitle>
              <CardDescription>
                {pagination && (
                  <>
                    Showing {filters.offset! + 1} to{' '}
                    {Math.min(filters.offset! + (filters.limit || DEFAULT_LIMIT), pagination.total)}{' '}
                    of {pagination.total} syncs
                  </>
                )}
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {error ? (
            <ErrorState
              title="Failed to load sync management"
              description="There was an error loading the sync management. Please try again."
              error={error}
              retry={{ onClick: () => refetch() }}
            />
          ) : isLoading ? (
            <SyncHistoryTable
              syncHistory={[]}
              isLoading={true}
            />
          ) : !syncHistoryData || !syncHistoryData.data || syncHistoryData.data.length === 0 || (syncHistoryData.pagination && syncHistoryData.pagination.total === 0) ? (
            <EmptyState
              icon={<History className="w-16 h-16 text-muted-foreground" />}
              title="No syncs found"
              description="Sync operations will appear here once you start syncing work items from Ardoq to Azure DevOps."
              action={{
                label: 'Start a Sync',
                onClick: () => navigate('/workflow'),
              }}
            />
          ) : (
            <>
              <SyncHistoryTable
                syncHistory={syncHistoryData.data}
                isLoading={false}
                jobStates={jobStates}
                deletionStatuses={deletionStatuses}
                onJobStateUpdate={(syncId, state) => {
                  setJobStates(prev => ({
                    ...prev,
                    [syncId]: state
                  }));
                }}
              />

              {/* Pagination */}
              {pagination && pagination.total > 0 && (
                <div className="flex items-center justify-between mt-4">
                  <div className="text-sm text-muted-foreground">
                    Page {currentPage} of {totalPages}
                  </div>
                  <Pagination>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            if (filters.offset! > 0) {
                              handlePageChange(Math.max(0, filters.offset! - (filters.limit || DEFAULT_LIMIT)));
                            }
                          }}
                          className={
                            filters.offset === 0 ? 'pointer-events-none opacity-50' : 'cursor-pointer'
                          }
                        />
                      </PaginationItem>
                      <PaginationItem>
                        <PaginationNext
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            if (hasMore) {
                              handlePageChange(filters.offset! + (filters.limit || DEFAULT_LIMIT));
                            }
                          }}
                          className={!hasMore ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

