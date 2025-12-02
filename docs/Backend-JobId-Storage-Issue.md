# Backend JobId Storage Issue

## Problem

The `jobId` field is not being stored in the `sync_history` table, which prevents the frontend from using cancel, pause, and resume features for sync operations.

## Impact

- **Cancel functionality**: Cannot cancel sync jobs that are in progress
- **Pause/Resume functionality**: Cannot pause or resume sync jobs
- **User Experience**: Action buttons appear disabled with no clear explanation
- **Sync Management**: Users cannot manage active syncs through the UI

## Root Cause

The `sync_history` table schema does not include a `job_id` column, and the backend is not storing the `jobId` when creating sync history records.

## Current State

### Database Schema

The current `sync_history` table schema (from `docs/Backend-Sync-History-Setup.md`) does not include a `job_id` column:

```sql
CREATE TABLE sync_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_type VARCHAR(50) NOT NULL,
    source_config_id UUID,
    target_type VARCHAR(50) NOT NULL,
    target_config_id UUID,
    project_name VARCHAR(255) NOT NULL,
    status sync_status NOT NULL DEFAULT 'pending',
    -- ... other fields ...
    -- ❌ Missing: job_id column
);
```

### API Response

The sync history API responses do not include `jobId` because it's not stored in the database.

### Frontend Expectation

The frontend expects `jobId` to be present in sync history records (see `src/types/sync-history.ts`):

```typescript
export interface SyncHistory {
  // ... other fields ...
  jobId?: string;  // Expected but not provided by backend
}
```

## Solution

### 1. Database Migration

Add a `job_id` column to the `sync_history` table:

```sql
-- Migration: Add job_id column to sync_history table
ALTER TABLE sync_history 
ADD COLUMN job_id VARCHAR(255);

-- Add index for job_id lookups
CREATE INDEX idx_sync_history_job_id ON sync_history(job_id);

-- Add comment
COMMENT ON COLUMN sync_history.job_id IS 'BullMQ job ID for managing sync operations (cancel, pause, resume)';
```

### 2. Backend Implementation

#### 2.1 Update Sync History Creation

When creating a sync history record, store the `jobId` from the queue response:

**Location**: In the sync endpoint handler, after queuing the job

```javascript
// After queuing the sync job
const { jobId, syncHistoryId } = await queueSyncJob(...);

// Update sync_history record with jobId
await updateSyncHistory(syncHistoryId, {
  job_id: jobId
});
```

#### 2.2 Update Sync History Response

Ensure the `jobId` is included in API responses:

**Location**: In sync history API endpoints (list, get by ID)

```javascript
// When querying sync_history, include job_id in SELECT
const syncHistory = await db.query(`
  SELECT 
    id,
    source_type,
    -- ... other fields ...
    job_id as "jobId"  -- Map snake_case to camelCase for frontend
  FROM sync_history
  WHERE id = $1
`, [id]);
```

#### 2.3 Update Database Schema Documentation

Update `docs/Backend-Sync-History-Setup.md` to include the `job_id` column in the schema definition.

### 3. API Response Format

The sync history API should return `jobId` (camelCase) in responses:

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "source_type": "ardoq",
    "target_type": "azure-devops",
    "project_name": "My Project",
    "status": "in_progress",
    "jobId": "abc123",  // ← Must be included
    // ... other fields ...
  }
}
```

## Implementation Checklist

- [ ] Create database migration to add `job_id` column
- [ ] Add index on `job_id` column
- [ ] Update sync endpoint to store `jobId` when creating sync history
- [ ] Update sync history queries to include `job_id` in SELECT statements
- [ ] Map `job_id` (snake_case) to `jobId` (camelCase) in API responses
- [ ] Update database schema documentation
- [ ] Test that `jobId` is returned in all sync history API endpoints
- [ ] Verify cancel/pause/resume features work with stored `jobId`

## Testing

After implementation, verify:

1. **Sync History Creation**: New syncs should have `jobId` stored
2. **API Responses**: All sync history endpoints return `jobId`
3. **Cancel Feature**: Can cancel syncs using the stored `jobId`
4. **Pause/Resume Features**: Can pause and resume syncs using the stored `jobId`
5. **Frontend UI**: Action buttons are enabled for syncs with `jobId`

## Related Files

- Backend: Sync endpoint handler (where sync history is created)
- Backend: Sync history API endpoints (where data is queried)
- Database: Migration scripts
- Documentation: `docs/Backend-Sync-History-Setup.md`
- Frontend: `src/types/sync-history.ts` (expects `jobId`)
- Frontend: `src/components/sync-history/SyncHistoryTable.tsx` (uses `jobId`)
- Frontend: `src/pages/SyncManagementDetail.tsx` (uses `jobId`)

## Notes

- The `jobId` is returned from the queue system (BullMQ) when a job is queued
- The `jobId` should be stored immediately when the sync history record is created
- For existing syncs without `jobId`, the frontend will show disabled buttons with tooltips
- Future syncs will have `jobId` and all management features will work


