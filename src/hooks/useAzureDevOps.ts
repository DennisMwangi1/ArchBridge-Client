import { useState, useCallback, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { azureDevOpsApi } from "@/lib/api/azure-devops";
import type {
  ConfigurationCreateRequest,
  ConfigurationUpdateRequest,
  AzureDevOpsConfiguration,
  CreateProjectRequest,
  CreateProjectResponse,
  ProcessTemplate,
  Project,
  SyncWorkItemsRequest,
  SyncEvent,
  SyncSuccessEventData,
  SyncFailureEventData,
  SyncCompleteEventData,
  SyncErrorEventData,
  SyncSummary,
  WorkItemsCheckResponse,
  OverwriteProgressEventData,
  OverwriteErrorEventData,
  SyncJobResponse,
  SyncJobStatus,
  JobState,
  UndoSyncRequest,
  UndoSyncResponse,
} from "@/types/azure-devops";

// Query Keys
export const azureDevOpsKeys = {
  all: ["azure-devops"] as const,
  configurations: () => [...azureDevOpsKeys.all, "configurations"] as const,
  configuration: (id: string) =>
    [...azureDevOpsKeys.configurations(), id] as const,
  activeConfiguration: () =>
    [...azureDevOpsKeys.configurations(), "active"] as const,
  syncJob: (projectName: string, jobId: string) =>
    [...azureDevOpsKeys.all, "sync-job", projectName, jobId] as const,
};

// Configuration Hooks

export function useAzureDevOpsConfigurations(configId?: string) {
  return useQuery({
    queryKey: azureDevOpsKeys.configurations(),
    queryFn: async () => {
      const response = await azureDevOpsApi.listConfigurations(configId);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to fetch configurations");
      }
      return response.data;
    },
  });
}

export function useAzureDevOpsConfiguration(id: string) {
  return useQuery({
    queryKey: azureDevOpsKeys.configuration(id),
    queryFn: async () => {
      const response = await azureDevOpsApi.getConfiguration(id);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to fetch configuration");
      }
      return response.data;
    },
    enabled: !!id,
  });
}

export function useActiveAzureDevOpsConfiguration() {
  return useQuery({
    queryKey: azureDevOpsKeys.activeConfiguration(),
    queryFn: async () => {
      const response = await azureDevOpsApi.getActiveConfiguration();
      if (!response.success || !response.data) {
        throw new Error(
          response.error || "Failed to fetch active configuration"
        );
      }
      return response.data;
    },
  });
}

export function useCreateAzureDevOpsConfiguration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (config: ConfigurationCreateRequest) => {
      const response = await azureDevOpsApi.createConfiguration(config);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to create configuration");
      }
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: azureDevOpsKeys.configurations(),
      });
      queryClient.invalidateQueries({
        queryKey: azureDevOpsKeys.activeConfiguration(),
      });
    },
  });
}

export function useUpdateAzureDevOpsConfiguration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      config,
    }: {
      id: string;
      config: ConfigurationUpdateRequest;
    }) => {
      const response = await azureDevOpsApi.updateConfiguration(id, config);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to update configuration");
      }
      return response.data;
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({
        queryKey: azureDevOpsKeys.configurations(),
      });
      queryClient.invalidateQueries({
        queryKey: azureDevOpsKeys.configuration(variables.id),
      });
      queryClient.invalidateQueries({
        queryKey: azureDevOpsKeys.activeConfiguration(),
      });
    },
  });
}

export function useDeleteAzureDevOpsConfiguration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await azureDevOpsApi.deleteConfiguration(id);
      if (!response.success) {
        throw new Error(response.error || "Failed to delete configuration");
      }
      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: azureDevOpsKeys.configurations(),
      });
      queryClient.invalidateQueries({
        queryKey: azureDevOpsKeys.activeConfiguration(),
      });
    },
  });
}

export function useActivateAzureDevOpsConfiguration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await azureDevOpsApi.activateConfiguration(id);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to activate configuration");
      }
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: azureDevOpsKeys.configurations(),
      });
      queryClient.invalidateQueries({
        queryKey: azureDevOpsKeys.activeConfiguration(),
      });
    },
  });
}

export function useTestAzureDevOpsConnection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (configId?: string) => {
      const response = await azureDevOpsApi.testConnection(configId);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to test connection");
      }
      return response.data;
    },
    onSuccess: (data) => {
      // Update the configuration in cache if we have it
      if (data.configuration) {
        queryClient.setQueryData(
          azureDevOpsKeys.configuration(data.configuration.id),
          data.configuration
        );
      }
      queryClient.invalidateQueries({
        queryKey: azureDevOpsKeys.configurations(),
      });
    },
  });
}

// Process Template Hooks

export function useProcessTemplates(configId?: string) {
  return useQuery({
    queryKey: [...azureDevOpsKeys.all, "process-templates", configId],
    queryFn: async () => {
      const response = await azureDevOpsApi.listProcessTemplates(configId);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to fetch process templates");
      }
      return response.data;
    },
  });
}

// Project Hooks

export function useCreateAzureDevOpsProject() {
  return useMutation({
    mutationFn: async ({
      project,
      configId,
    }: {
      project: CreateProjectRequest;
      configId?: string;
    }) => {
      const response = await azureDevOpsApi.createProject(project, configId);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to create project");
      }
      return response.data;
    },
  });
}

export function useListAzureDevOpsProjects(
  configId?: string,
  includeSyncStatus?: boolean
) {
  return useQuery({
    queryKey: [
      ...azureDevOpsKeys.all,
      "projects",
      configId,
      includeSyncStatus ? "with-sync-status" : undefined,
    ],
    queryFn: async () => {
      const response = await azureDevOpsApi.listProjects(
        configId,
        includeSyncStatus
      );
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to fetch projects");
      }
      return response.data;
    },
    enabled: !!configId,
  });
}

export function useProjectSyncStatus(
  projectName: string | undefined,
  configId?: string
) {
  return useQuery({
    queryKey: [
      ...azureDevOpsKeys.all,
      "project-sync-status",
      projectName,
      configId,
    ],
    queryFn: async () => {
      if (!projectName) {
        throw new Error("Project name is required");
      }
      const response = await azureDevOpsApi.getProjectSyncStatus(
        projectName,
        configId
      );
      if (!response.success || !response.data) {
        throw new Error(
          response.error || "Failed to fetch project sync status"
        );
      }
      return response.data;
    },
    enabled: !!projectName && !!configId,
  });
}

export function useCheckWorkItems(
  projectName: string | undefined,
  configId?: string
) {
  return useQuery({
    queryKey: [
      ...azureDevOpsKeys.all,
      "work-items-check",
      projectName,
      configId,
    ],
    queryFn: async () => {
      if (!projectName) {
        throw new Error("Project name is required");
      }
      const response = await azureDevOpsApi.checkWorkItems(
        projectName,
        configId
      );
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to check work items");
      }
      return response.data;
    },
    enabled: !!projectName && !!configId,
  });
}

// Sync Hooks

export type ItemStatus = "pending" | "creating" | "created" | "failed";

export interface ItemProgress {
  ardoqId: string;
  name: string;
  status: ItemStatus;
  azureDevOpsId?: number;
  azureDevOpsUrl?: string;
  error?: string;
}

export interface DeletionProgress {
  isDeleting: boolean;
  total: number;
  deleted: number;
  currentChunk: number;
  totalChunks: number;
  error: string | null;
}

export interface SyncProgressState {
  isSyncing: boolean;
  itemProgress: Map<string, ItemProgress>;
  summary: SyncSummary | null;
  error: string | null;
  deletionProgress: DeletionProgress | null;
  jobId: string | null;
  syncHistoryId: string | null;
  jobState: JobState | null;
  projectName: string | null;
  currentItem: { ardoqId: string; name: string; type: string } | null;
}

// Helper function to check if job is in terminal state
function isTerminalState(state: JobState | null): boolean {
  return state === "completed" || state === "failed" || state === "cancelled";
}

// Helper function to check if job is active
function isActiveJob(state: JobState | null): boolean {
  return (
    state === "waiting" ||
    state === "active" ||
    state === "delayed" ||
    state === "paused"
  );
}

export function useSyncAzureDevOpsWorkItems() {
  const [state, setState] = useState<SyncProgressState>({
    isSyncing: false,
    itemProgress: new Map(),
    summary: null,
    error: null,
    deletionProgress: null,
    jobId: null,
    syncHistoryId: null,
    jobState: null,
    projectName: null,
    currentItem: null,
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  // Poll job status using TanStack Query
  const jobQueryKey =
    state.jobId && state.projectName
      ? azureDevOpsKeys.syncJob(state.projectName, state.jobId)
      : ["sync-job", null];

  const { data: jobStatusData } = useQuery({
    queryKey: jobQueryKey,
    queryFn: async () => {
      // Extract projectName and jobId from query key
      // Query key structure: ['azure-devops', 'sync-job', projectName, jobId]
      const projectName = jobQueryKey[2];
      const jobId = jobQueryKey[3];
      if (
        !projectName ||
        !jobId ||
        typeof projectName !== "string" ||
        typeof jobId !== "string"
      ) {
        return null;
      }
      const response = await azureDevOpsApi.getSyncJobStatus(
        projectName,
        jobId
      );
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to get job status");
      }
      return response.data;
    },
    enabled:
      !!state.jobId && !!state.projectName && isActiveJob(state.jobState),
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data || isTerminalState(data.state)) {
        return false; // Stop polling for terminal states
      }
      // Continue polling for paused jobs to detect resume
      return 2000; // Poll every 2 seconds
    },
  });

  // Update state when job status changes
  useEffect(() => {
    if (jobStatusData) {
      setState((prev) => {
        // Update deletion progress if provided
        const deletionProgress = jobStatusData.deletion
          ? {
              isDeleting: jobStatusData.deletion.isDeleting,
              total: jobStatusData.deletion.total,
              deleted: jobStatusData.deletion.deleted,
              currentChunk: jobStatusData.deletion.currentChunk,
              totalChunks: jobStatusData.deletion.totalChunks,
              error: jobStatusData.deletion.error || null,
            }
          : null;

        // Update summary when job completes
        if (
          jobStatusData.state === "completed" &&
          jobStatusData.result?.summary
        ) {
          return {
            ...prev,
            isSyncing: false,
            summary: jobStatusData.result.summary,
            jobState: jobStatusData.state,
            currentItem: null,
            deletionProgress: null, // Clear deletion progress when completed
          };
        }

        // Handle errors
        if (jobStatusData.state === "failed") {
          return {
            ...prev,
            isSyncing: false,
            error: jobStatusData.result?.error || "Sync job failed",
            jobState: jobStatusData.state,
            currentItem: null,
            deletionProgress: deletionProgress || prev.deletionProgress,
          };
        }

        // Handle cancellation
        if (jobStatusData.state === "cancelled") {
          return {
            ...prev,
            isSyncing: false,
            jobState: jobStatusData.state,
            currentItem: null,
            deletionProgress: null, // Clear deletion progress when cancelled
          };
        }

        // Handle paused state
        if (jobStatusData.state === "paused") {
          return {
            ...prev,
            jobState: jobStatusData.state,
            isSyncing: true, // Still syncing, just paused
            currentItem: jobStatusData.progress?.current || null,
            deletionProgress: deletionProgress || prev.deletionProgress,
          };
        }

        // Update progress and current item
        return {
          ...prev,
          jobState: jobStatusData.state,
          isSyncing:
            jobStatusData.state === "waiting" ||
            jobStatusData.state === "active" ||
            jobStatusData.state === "delayed" ||
            jobStatusData.state === "paused",
          currentItem: jobStatusData.progress?.current || null,
          deletionProgress: deletionProgress || prev.deletionProgress,
        };
      });
    }
  }, [jobStatusData]);

  const sync = useCallback(
    async (
      projectName: string,
      request: SyncWorkItemsRequest,
      configId: string | undefined,
      overwrite?: boolean
    ) => {
      // Reset state
      setState({
        isSyncing: true,
        itemProgress: new Map(),
        summary: null,
        error: null,
        deletionProgress: null,
        jobId: null,
        syncHistoryId: null,
        jobState: "waiting",
        projectName,
        currentItem: null,
      });

      try {
        // Queue the sync job
        const response = await azureDevOpsApi.syncWorkItemsQueue(
          projectName,
          request,
          configId,
          overwrite
        );

        if (!response.success || !response.data) {
          // Create error with data attached for 409 Conflict errors
          const error = new Error(response.error || "Failed to queue sync job");
          (error as any).responseData = response.data; // Attach data for 409 errors
          throw error;
        }

        const { jobId, syncHistoryId } = response.data;

        // Update state with job info - polling will start automatically via useEffect
        setState((prev) => ({
          ...prev,
          jobId,
          syncHistoryId,
          jobState: "waiting",
          projectName,
        }));
      } catch (error) {
        setState((prev) => ({
          ...prev,
          isSyncing: false,
          error:
            error instanceof Error ? error.message : "Unknown error occurred",
        }));
        // Re-throw to allow caller to handle 409 errors
        throw error;
      }
    },
    []
  );

  const cancel = useCallback(async () => {
    if (state.jobId && state.projectName) {
      try {
        const response = await azureDevOpsApi.cancelSyncJob(
          state.projectName,
          state.jobId
        );
        if (response.success && response.data?.cancelled) {
          setState((prev) => ({
            ...prev,
            isSyncing: false,
            jobState: "cancelled",
          }));
        } else {
          throw new Error(response.error || "Failed to cancel job");
        }
      } catch (error) {
        console.error("Failed to cancel job:", error);
        setState((prev) => ({
          ...prev,
          error:
            error instanceof Error ? error.message : "Failed to cancel job",
        }));
      }
    } else if (abortControllerRef.current) {
      // Fallback to SSE cancellation
      abortControllerRef.current.abort();
      setState((prev) => ({
        ...prev,
        isSyncing: false,
      }));
    }
  }, [state.jobId, state.projectName]);

  const reset = useCallback(() => {
    setState({
      isSyncing: false,
      itemProgress: new Map(),
      summary: null,
      error: null,
      deletionProgress: null,
      jobId: null,
      syncHistoryId: null,
      jobState: null,
      projectName: null,
      currentItem: null,
    });
  }, []);

  return {
    ...state,
    sync,
    cancel,
    reset,
  };
}

/**
 * Hook for undoing sync items
 */
export function useUndoSyncItems() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      projectName,
      request,
    }: {
      projectName: string;
      request: UndoSyncRequest;
    }) => {
      const response = await azureDevOpsApi.undoSyncItems(projectName, request);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to undo sync items");
      }
      return response.data;
    },
    onSuccess: (data) => {
      // Invalidate sync management queries to refresh the UI
      queryClient.invalidateQueries({ queryKey: ["sync-management"] });
      queryClient.invalidateQueries({
        queryKey: ["sync-management", data.syncHistoryId],
      });
    },
  });
}

/**
 * Hook for cancelling a sync job
 */
export function useCancelSyncJob() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      projectName,
      jobId,
    }: {
      projectName: string;
      jobId: string;
    }) => {
      const response = await azureDevOpsApi.cancelSyncJob(projectName, jobId);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to cancel sync job");
      }
      return response.data;
    },
    onSuccess: () => {
      // Invalidate sync job status queries to refresh the UI
      queryClient.invalidateQueries({ queryKey: azureDevOpsKeys.all });
      queryClient.invalidateQueries({ queryKey: ["sync-management"] });
    },
  });
}

/**
 * Hook for pausing a sync job
 */
export function usePauseSyncJob() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      projectName,
      jobId,
    }: {
      projectName: string;
      jobId: string;
    }) => {
      const response = await azureDevOpsApi.pauseSyncJob(projectName, jobId);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to pause sync job");
      }
      return response.data;
    },
    onSuccess: () => {
      // Invalidate sync job status queries to refresh the UI
      queryClient.invalidateQueries({ queryKey: azureDevOpsKeys.all });
      queryClient.invalidateQueries({ queryKey: ["sync-management"] });
    },
  });
}

/**
 * Hook for resuming a paused sync job
 */
export function useResumeSyncJob() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      projectName,
      jobId,
    }: {
      projectName: string;
      jobId: string;
    }) => {
      const response = await azureDevOpsApi.resumeSyncJob(projectName, jobId);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to resume sync job");
      }
      return response.data;
    },
    onSuccess: () => {
      // Invalidate sync job status queries to refresh the UI
      queryClient.invalidateQueries({ queryKey: azureDevOpsKeys.all });
      queryClient.invalidateQueries({ queryKey: ["sync-management"] });
    },
  });
}
