# Sync Management Features

This document describes the sync management features available in ArchBridge-SyncFlow, including how to cancel, pause, resume, and undo sync operations.

## Overview

The sync management system provides comprehensive control over synchronization operations between Ardoq and Azure DevOps. You can:

- **Cancel** a sync that is in progress or waiting
- **Pause** a sync temporarily and resume it later
- **Undo** items from completed or cancelled syncs (delete created work items)

## Table of Contents

1. [Cancel Sync](#cancel-sync)
2. [Pause/Resume Sync](#pauseresume-sync)
3. [Undo Sync](#undo-sync)
4. [API Endpoints](#api-endpoints)
5. [Error Handling](#error-handling)
6. [Troubleshooting](#troubleshooting)

## Cancel Sync

### Overview

Cancel a sync operation that is currently in progress or waiting to be processed. When a sync is cancelled:

- The current item being processed will complete before cancellation takes effect
- All items created before cancellation remain in Azure DevOps
- The sync history is updated with status "cancelled"
- You can undo items from cancelled syncs (see [Undo Sync](#undo-sync))

### When to Use

- You started a sync by mistake
- You need to stop a sync that's taking too long
- You want to modify the sync configuration and restart

### API Endpoint

**POST** `/api/azure-devops/projects/:project/workitems/:jobId/cancel`

**Path Parameters:**

- `project` - Azure DevOps project ID or name
- `jobId` - The job ID returned when the sync was started

**Example Request:**

```bash
curl -X POST http://localhost:3000/api/azure-devops/projects/MyProject/workitems/abc123/cancel
```

**Example Response:**

```json
{
  "success": true,
  "data": {
    "jobId": "abc123",
    "cancelled": true,
    "syncHistoryId": "sync-history-uuid",
    "message": "Sync job cancelled successfully"
  }
}
```

### Behavior

1. **Active Jobs**: The job is removed from the queue. The worker detects the cancellation when checking job state and stops processing after the current item completes.

2. **Waiting/Delayed Jobs**: The job is removed from the queue immediately.

3. **Completed/Failed/Cancelled Jobs**: Cannot be cancelled (returns 400 error).

### Limitations

- Cannot cancel jobs that are already completed, failed, or cancelled
- The current item being processed will finish before cancellation takes effect
- Cancellation is not instantaneous - it may take a few seconds for the worker to detect and stop

## Pause/Resume Sync

### Overview

Pause a sync operation temporarily and resume it later. When a sync is paused:

- The current item being processed will complete before pausing
- The sync history status is updated to "paused"
- The sync will wait at the next checkpoint (before processing the next item)
- You can resume the sync at any time to continue from where it left off

### When to Use

- You need to temporarily stop a sync without losing progress
- You want to perform maintenance or configuration changes
- You need to free up resources for other operations

### API Endpoints

#### Pause Sync

**POST** `/api/azure-devops/projects/:project/workitems/:jobId/pause`

**Path Parameters:**

- `project` - Azure DevOps project ID or name
- `jobId` - The job ID returned when the sync was started

**Example Request:**

```bash
curl -X POST http://localhost:3000/api/azure-devops/projects/MyProject/workitems/abc123/pause
```

**Example Response:**

```json
{
  "success": true,
  "data": {
    "jobId": "abc123",
    "paused": true,
    "syncHistoryId": "sync-history-uuid",
    "message": "Sync job paused successfully. Current item will finish, then sync will pause."
  }
}
```

#### Resume Sync

**POST** `/api/azure-devops/projects/:project/workitems/:jobId/resume`

**Path Parameters:**

- `project` - Azure DevOps project ID or name
- `jobId` - The job ID returned when the sync was started

**Example Request:**

```bash
curl -X POST http://localhost:3000/api/azure-devops/projects/MyProject/workitems/abc123/resume
```

**Example Response:**

```json
{
  "success": true,
  "data": {
    "jobId": "abc123",
    "resumed": true,
    "syncHistoryId": "sync-history-uuid",
    "message": "Sync job resumed successfully"
  }
}
```

### Behavior

1. **Pausing**:
   - The pause flag is set in Redis
   - The worker checks for pause state before processing each item
   - The current item completes before pausing
   - Sync history status is updated to "paused"

2. **Resuming**:
   - The pause flag is cleared from Redis
   - The worker detects the resume and continues processing
   - Sync history status is updated back to "in_progress"

3. **While Paused**:
   - The worker polls Redis every second to check for resume
   - Cancellation can still occur while paused
   - The sync will resume automatically when the pause flag is cleared

### Limitations

- Cannot pause jobs that are already completed, failed, or cancelled
- Pausing is not instantaneous - the current item will finish first
- If a job is cancelled while paused, it will be cancelled (not resumed)

## Undo Sync

### Overview

Delete work items that were created during a sync operation. This allows you to:

- Remove items from completed syncs
- Remove items from cancelled syncs (items created before cancellation)
- Selectively undo specific items or undo all items from a sync

### When to Use

- You want to remove items created by a sync
- You cancelled a sync and want to clean up partially created items
- You need to correct mistakes in a sync

### API Endpoint

**POST** `/api/azure-devops/projects/:project/workitems/undo`

**Path Parameters:**

- `project` - Azure DevOps project ID or name

**Request Body:**

```json
{
  "syncHistoryId": "sync-history-uuid",
  "itemIds": ["item-id-1", "item-id-2", "item-id-3"]
}
```

**Request Parameters:**

- `syncHistoryId` (required) - The sync history ID
- `itemIds` (required) - Array of sync history item IDs to undo

**Example Request:**

```bash
curl -X POST http://localhost:3000/api/azure-devops/projects/MyProject/workitems/undo \
  -H "Content-Type: application/json" \
  -d '{
    "syncHistoryId": "sync-history-uuid",
    "itemIds": ["item-id-1", "item-id-2"]
  }'
```

**Example Response:**

```json
{
  "success": true,
  "data": {
    "deleted": 2,
    "failed": 0,
    "syncHistoryId": "sync-history-uuid"
  }
}
```

**Example Response with Errors:**

```json
{
  "success": true,
  "data": {
    "deleted": 1,
    "failed": 1,
    "errors": [
      {
        "itemId": "item-id-2",
        "itemName": "Feature Name",
        "error": "Work item not found"
      }
    ],
    "syncHistoryId": "sync-history-uuid"
  }
}
```

### Behavior

1. **Validation**:
   - Verifies sync history exists and belongs to the specified project
   - Only allows undo for syncs with status "completed" or "cancelled"
   - Validates that all item IDs belong to the specified sync history

2. **Deletion**:
   - Deletes work items in chunks of 20 to avoid API limits
   - Updates sync history item status to "undone" for successfully deleted items
   - Creates audit log entry for the undo operation

3. **Error Handling**:
   - If a chunk deletion fails, attempts individual deletions
   - Returns detailed error information for failed deletions
   - Continues processing even if some items fail

### Limitations

- Can only undo items from completed or cancelled syncs
- Cannot undo items that are already undone
- Cannot undo items that don't have Azure DevOps IDs (failed items)
- Deletion is permanent (work items are destroyed, not moved to recycle bin)

### Getting Item IDs

To get the list of item IDs for a sync, use the sync history items endpoint:

**GET** `/api/sync-history/:syncHistoryId/items`

This returns all items for the sync, including their IDs, which you can use in the undo request.

## API Endpoints

### Summary

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/azure-devops/projects/:project/workitems/:jobId/cancel` | POST | Cancel a sync job |
| `/api/azure-devops/projects/:project/workitems/:jobId/pause` | POST | Pause a sync job |
| `/api/azure-devops/projects/:project/workitems/:jobId/resume` | POST | Resume a paused sync job |
| `/api/azure-devops/projects/:project/workitems/:jobId/status` | GET | Get sync job status |
| `/api/azure-devops/projects/:project/workitems/undo` | POST | Undo items from a sync |

### Get Sync Job Status

**GET** `/api/azure-devops/projects/:project/workitems/:jobId/status`

Returns the current status of a sync job, including progress and state.

**Example Response:**

```json
{
  "success": true,
  "data": {
    "jobId": "abc123",
    "syncHistoryId": "sync-history-uuid",
    "state": "active",
    "progress": {
      "total": 100,
      "completed": 45,
      "failed": 2,
      "current": {
        "ardoqId": "feature-123",
        "name": "Feature Name",
        "type": "feature"
      }
    },
    "createdAt": "2024-01-15T10:00:00Z",
    "updatedAt": "2024-01-15T10:05:00Z"
  }
}
```

**Possible States:**

- `waiting` - Job is waiting to be processed
- `active` - Job is currently being processed
- `paused` - Job is paused (will show as "paused" even if BullMQ state is "active")
- `completed` - Job completed successfully
- `failed` - Job failed with an error
- `cancelled` - Job was cancelled
- `delayed` - Job is scheduled for later execution

## Error Handling

### Common Errors

#### 400 Bad Request

**Cannot cancel/pause job with status: completed**

- The job has already finished and cannot be cancelled or paused

**Job is not paused**

- Attempting to resume a job that is not paused

**Job is already paused**

- Attempting to pause a job that is already paused

**Cannot undo items from sync with status: in_progress**

- Can only undo items from completed or cancelled syncs

#### 404 Not Found

**Job not found**

- The job ID does not exist or has been removed

**Sync history not found**

- The sync history ID does not exist

#### 500 Internal Server Error

**Failed to cancel/pause/resume job**

- An internal error occurred while processing the request

### Error Response Format

All errors follow this format:

```json
{
  "success": false,
  "error": "Error message",
  "details": "Additional error details (if available)"
}
```

## Troubleshooting

### Sync Not Cancelling

**Problem**: Sync continues processing after cancellation request.

**Solutions**:

1. Wait a few seconds - cancellation detection happens at checkpoints between items
2. Check job status to verify cancellation was successful
3. If sync is stuck, try pausing it first, then cancelling

### Sync Not Pausing

**Problem**: Sync continues processing after pause request.

**Solutions**:

1. Wait for current item to complete - pausing happens at checkpoints
2. Check job status - if state shows "paused", the pause is active
3. Verify Redis connection is working (pause state is stored in Redis)

### Cannot Undo Items

**Problem**: Undo request fails with "Cannot undo items from sync with status: in_progress".

**Solutions**:

1. Wait for sync to complete or cancel it first
2. Only completed or cancelled syncs can be undone
3. Check sync history status before attempting undo

### Stalled Job Error on Server Restart

**Problem**: Jobs show "stalled" error after server restart.

**Solutions**:

1. This has been fixed with proper worker configuration
2. Jobs now have proper lock duration and stalled detection
3. Graceful shutdown prevents jobs from being marked as stalled

### Items Not Being Deleted During Undo

**Problem**: Undo operation reports success but items still exist in Azure DevOps.

**Solutions**:

1. Check the response for error details - some items may have failed
2. Verify Azure DevOps permissions - you need delete permissions
3. Check if items were already deleted or moved
4. Some items may fail if they have dependencies or are in use

## Best Practices

1. **Monitor Sync Progress**: Use the status endpoint to track sync progress
2. **Cancel Early**: If you need to cancel, do it early to minimize created items
3. **Pause for Maintenance**: Use pause instead of cancel if you plan to resume
4. **Undo Selectively**: Only undo items you actually want to remove
5. **Check Status First**: Always check job status before attempting operations
6. **Handle Errors Gracefully**: Check error responses and handle failures appropriately

## Related Documentation

- [Sync History Documentation](./Audit-Log-and-sync-history.md)
- [Azure DevOps API Documentation](./azure-devops.md)
- [Syncing Progress Documentation](./syncing-progress.md)
