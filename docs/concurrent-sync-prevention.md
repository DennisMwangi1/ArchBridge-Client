# Concurrent Sync Prevention

This document describes the backend API endpoints and response formats for preventing concurrent syncs on the same Azure DevOps project.

## Overview

The system ensures that only one sync can run at a time for each Azure DevOps project. If a sync is in progress (status: `pending`, `in_progress`, or `paused`), the backend will reject new sync requests for that project, and the frontend should disable project selection for projects with active syncs.

## Backend API Endpoints

### 1. Check Project Sync Status

Check if a specific project has an active sync.

**Endpoint**: `GET /api/azure-devops/projects/:project/sync-status`

**Path Parameters:**

- `project` - Azure DevOps project ID or name

**Response**:

```json
{
  "success": true,
  "data": {
    "project": "MyProject",
    "hasActiveSync": true,
    "activeSync": {
      "id": "sync-history-uuid",
      "jobId": "job-id-123",
      "status": "in_progress",
      "startedAt": "2024-01-15T10:00:00Z",
      "syncHistoryId": "sync-history-uuid"
    }
  }
}
```

**Response when no active sync**:

```json
{
  "success": true,
  "data": {
    "project": "MyProject",
    "hasActiveSync": false,
    "activeSync": null
  }
}
```

**Error Response**:

```json
{
  "success": false,
  "error": "Failed to check project sync status"
}
```

### 2. List Projects with Sync Status

List all projects in the organization, optionally including sync status for each project.

**Endpoint**: `GET /api/azure-devops/projects?includeSyncStatus=true&configId=xxx`

**Query Parameters:**

- `configId` (optional) - Use a specific saved configuration. If omitted, uses the active configuration.
- `includeSyncStatus` (optional) - If `"true"`, includes sync status for each project

**Response without sync status** (default):

```json
{
  "success": true,
  "data": [
    {
      "id": "project-id-1",
      "name": "My Project",
      "description": "Project description",
      "state": "wellFormed",
      "visibility": "private",
      "lastUpdateTime": "2024-01-01T12:00:00.000Z"
    }
  ],
  "count": 1
}
```

**Response with sync status** (`includeSyncStatus=true`):

```json
{
  "success": true,
  "data": [
    {
      "id": "project-id-1",
      "name": "My Project",
      "description": "Project description",
      "state": "wellFormed",
      "visibility": "private",
      "syncStatus": {
        "hasActiveSync": true,
        "activeSync": {
          "id": "sync-history-uuid",
          "jobId": "job-id-123",
          "status": "in_progress",
          "startedAt": "2024-01-15T10:00:00Z"
        }
      }
    },
    {
      "id": "project-id-2",
      "name": "Another Project",
      "syncStatus": {
        "hasActiveSync": false,
        "activeSync": null
      }
    }
  ],
  "count": 2
}
```

**Error Response**:

```json
{
  "success": false,
  "error": "Failed to list projects",
  "details": "HTTP 401: Unauthorized"
}
```

### 3. Sync Endpoint Error Response

When attempting to start a sync on a project with an active sync, the endpoint will return a 409 Conflict error.

**Endpoint**: `POST /api/azure-devops/projects/:project/workitems`

**Error Response (409 Conflict)**:

```json
{
  "success": false,
  "error": "A sync is already in progress for this project",
  "data": {
    "project": "MyProject",
    "activeSync": {
      "id": "sync-history-uuid",
      "jobId": "job-id-123",
      "status": "in_progress",
      "startedAt": "2024-01-15T10:00:00Z",
      "syncHistoryId": "sync-history-uuid"
    },
    "message": "A sync with status \"in_progress\" is already running for project \"MyProject\". Please cancel or wait for it to complete before starting a new sync."
  }
}
```

## Active Sync Statuses

A sync is considered "active" if its status is one of:

- `pending` - Sync has been queued but not yet started
- `in_progress` - Sync is currently being processed
- `paused` - Sync has been paused and can be resumed

A sync is NOT considered active if its status is:

- `completed` - Sync finished successfully
- `failed` - Sync failed with an error
- `cancelled` - Sync was cancelled by the user

## Frontend Implementation Requirements

### 1. Project Selection UI

When listing projects for selection:

- Call the API with `includeSyncStatus=true` to get sync status for all projects
- For projects with `hasActiveSync: true`, disable the selection option
- Display a message: "A sync is in progress for this project. Please cancel or wait for the current sync to complete."

**Example implementation**:

```typescript
// Fetch projects with sync status
const response = await fetch('/api/azure-devops/projects?includeSyncStatus=true&configId=xxx');
const { data: projects } = await response.json();

// In the UI
projects.map(project => (
  <ProjectOption
    key={project.id}
    project={project}
    disabled={project.syncStatus?.hasActiveSync}
    tooltip={
      project.syncStatus?.hasActiveSync
        ? `A sync is in progress for this project (status: ${project.syncStatus.activeSync.status}). Please cancel or wait for it to complete.`
        : null
    }
  />
));
```

### 2. Sync Status Display

For projects with active syncs:

- Show the active sync status (pending/in_progress/paused) and start time
- Provide a link/button to view the sync details or cancel the sync
- Display the `jobId` to allow users to manage the sync

**Example display**:

```
⚠️ Sync in progress
Status: in_progress
Started: 2024-01-15 10:00:00
[View Details] [Cancel Sync]
```

### 3. Error Handling

When starting a sync:

- If the request returns 409 Conflict, display the error message to the user
- Show the active sync information from the error response
- Provide options to:
  - View the active sync details
  - Cancel the active sync
  - Wait for the sync to complete

**Example error handling**:

```typescript
try {
  const response = await fetch('/api/azure-devops/projects/MyProject/workitems', {
    method: 'POST',
    body: JSON.stringify({ epics: [...] })
  });
  
  if (response.status === 409) {
    const error = await response.json();
    // Display error message
    showError(error.data.message);
    // Show active sync info
    showActiveSyncInfo(error.data.activeSync);
    // Provide cancel/view options
    showSyncManagementOptions(error.data.activeSync);
  }
} catch (error) {
  // Handle other errors
}
```

## Best Practices

1. **Always check sync status before allowing sync start**: Use the sync status endpoint or include sync status when listing projects
2. **Provide clear user feedback**: When a project is disabled, explain why and what actions are available
3. **Handle edge cases**: Consider what happens if a sync completes while the user is viewing the project list
4. **Poll for status updates**: If showing sync status, consider polling the sync status endpoint to update the UI when syncs complete
5. **Link to sync management**: Provide easy access to sync management features (cancel, pause, resume) from the project selection UI

## Related Documentation

- [Sync Management Documentation](./sync-management.md) - How to cancel, pause, and resume syncs
- [Sync History Documentation](./Audit-Log-and-sync-history.md) - How to view sync history
- [Azure DevOps API Documentation](./azure-devops.md) - General Azure DevOps API reference
