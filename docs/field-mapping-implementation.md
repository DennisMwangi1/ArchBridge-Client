# Field Mapping Implementation Documentation

## Overview

Field mapping functionality enables configurable transformation of Ardoq component fields to Azure DevOps work item fields during synchronization. This document describes how field mapping has been implemented in the ArchBridge-SyncFlow application, covering both frontend and backend integration.

## Architecture

The field mapping system consists of several layers:

1. **Frontend UI Components** - React components for managing field mappings
2. **Frontend API Client** - HTTP client for communicating with backend
3. **React Hooks** - Data fetching and state management
4. **Type Definitions** - TypeScript interfaces for type safety
5. **Backend API** - REST endpoints for field mapping operations
6. **Sync Integration** - Integration with work item synchronization

## Frontend Implementation

### Type Definitions

All field mapping types are defined in `src/types/field-mapping.ts`:

```typescript
export type WorkItemType = 'epic' | 'feature' | 'user_story';

export interface FieldMapping {
  id?: string;
  ardoqField: string; // Source field name in Ardoq
  azureDevOpsField: string; // Target field reference (e.g., "System.Description")
  workItemType: WorkItemType; // Which work item type this mapping applies to
  transform?: string; // Optional transformation function (reserved for future use)
}

export interface FieldMappingConfig {
  id: string;
  name: string;
  description?: string;
  projectId: string; // Azure DevOps project ID
  projectName?: string;
  processTemplateName?: string;
  mappings: FieldMapping[];
  isDefault?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface FieldMappingTemplate {
  id: string;
  processTemplateName: string; // 'Agile', 'Scrum', 'CMMI', 'Basic'
  processTemplateTypeId?: string;
  name: string;
  description?: string;
  mappings: FieldMapping[];
  isSystemDefault: boolean; // Always true for templates
  createdAt?: string;
  updatedAt?: string;
}
```

### API Client

The field mapping API client (`src/lib/api/field-mapping.ts`) provides methods for all field mapping operations:

#### Process Template Templates

```typescript
// Get system default templates
getTemplates(processTemplateName?: string): Promise<ApiResponse<FieldMappingTemplate[]>>
```

#### Project-Specific Configurations

```typescript
// Get all configurations for a project
getConfigs(projectId: string): Promise<ApiResponse<FieldMappingConfig[]>>

// Get a specific configuration
getConfig(configId: string): Promise<ApiResponse<FieldMappingConfig>>

// Create a new configuration
createConfig(config: Omit<FieldMappingConfig, "id" | "createdAt" | "updatedAt">): Promise<ApiResponse<FieldMappingConfig>>

// Update a configuration
updateConfig(configId: string, config: Partial<FieldMappingConfig>): Promise<ApiResponse<FieldMappingConfig>>

// Delete a configuration
deleteConfig(configId: string): Promise<ApiResponse<void>>
```

#### Work Item Discovery

```typescript
// Get available work item types and their fields
getWorkItemTypes(projectId: string, configId?: string): Promise<ApiResponse<WorkItemTypeInfo[]>>

// Get available fields for a specific work item type
getFields(projectId: string, workItemType: string, configId?: string): Promise<ApiResponse<AzureDevOpsField[]>>
```

### React Hooks

React Query hooks are provided in `src/hooks/useFieldMapping.ts` for data fetching and mutations:

#### Query Hooks

- `useFieldMappingTemplates(processTemplateName?)` - Fetch process template templates
- `useFieldMappingConfigs(projectId)` - Fetch project-specific configurations
- `useFieldMappingConfig(configId)` - Fetch a specific configuration
- `useWorkItemTypes(projectId, configId?)` - Fetch work item types and fields

#### Mutation Hooks

- `useCreateFieldMappingConfig()` - Create a new configuration
- `useUpdateFieldMappingConfig()` - Update an existing configuration
- `useDeleteFieldMappingConfig()` - Delete a configuration

All mutation hooks include:
- Automatic cache invalidation
- Toast notifications for success/error
- Error handling

### UI Components

#### FieldMapping Page (`src/pages/FieldMapping.tsx`)

Main page for managing field mappings. Features:

- **Configuration Selection**: Select Azure DevOps configuration
- **Project Selection**: Select project to manage mappings for
- **Tabs**:
  - **Project-Specific Configurations**: Create and manage custom mappings per project
  - **Process Template Templates**: View system default templates (read-only)

#### FieldMappingConfigForm (`src/components/field-mapping/FieldMappingConfigForm.tsx`)

Form component for creating/editing field mapping configurations:

- Configuration metadata (name, description, isDefault flag)
- Integration with `FieldMappingEditor` for managing mappings
- Fetches work item types from Azure DevOps API
- Form validation using Zod schema

#### FieldMappingEditor (`src/components/field-mapping/FieldMappingEditor.tsx`)

Editor component for managing individual field mappings:

- **Tabbed Interface**: Separate tabs for Epic, Feature, and User Story mappings
- **Field Selection**:
  - Ardoq fields: Predefined list of common Ardoq fields per work item type
  - Azure DevOps fields: Dynamically fetched from Azure DevOps API
- **Add/Remove Mappings**: Add new mappings or remove existing ones
- **Visual Feedback**: Shows available fields with reference names

**Common Ardoq Fields by Type:**

- **Epic**: `description`, `lastUpdatedBy`, `lastUpdatedDate`, `tags`, `capabilityMapOrder`, `priority`
- **Feature**: `description`, `context`, `purpose`, `input`, `output`, `approach`, `lastUpdatedBy`, `lastUpdatedDate`, `tags`, `capabilityMapOrder`, `priority`
- **User Story**: `description`, `acceptanceCriteria`, `classification`, `priority`, `risk`, `lastUpdatedBy`, `lastUpdatedDate`, `tags`, `capabilityMapOrder`

#### FieldMappingSelectionStep (`src/components/field-mapping/FieldMappingSelectionStep.tsx`)

Component used in the sync workflow to select field mapping configuration:

- **Three Options**:
  1. None (use system defaults)
  2. Process Template Template (system default, reusable)
  3. Project-Specific Configuration
- **Selection UI**: Radio buttons with descriptions
- **Preview**: Shows selected configuration details (name, description, mapping count)
- **Navigation**: Link to field mapping management page

#### FieldMappingConfigList (`src/components/field-mapping/FieldMappingConfigList.tsx`)

List component displaying all project-specific configurations:

- Shows configuration name, description, mapping count
- Edit and delete actions
- Default configuration indicator
- Loading and error states

### Integration with Sync Workflow

Field mapping is integrated into the sync process through the `ConnectionContext`:

```typescript
// ConnectionContext stores:
fieldMappingConfigId?: string; // Selected project-specific config ID
processTemplateTemplateName?: string; // Selected process template template name
```

#### Sync Request Flow

1. **User selects field mapping** in `FieldMappingSelectionStep` during workflow
2. **Selection stored** in `ConnectionContext`
3. **Sync initiated** from `SyncPanel` component
4. **Field mapping included** in sync request:

```typescript
// src/components/SyncPanel.tsx
const syncRequest = transformHierarchyToSyncFormat(hierarchyData, selectedHierarchyItems);
if (fieldMappingConfigId) {
  syncRequest.fieldMappingConfigId = fieldMappingConfigId;
} else if (processTemplateTemplateName) {
  syncRequest.processTemplateTemplateName = processTemplateTemplateName;
}
```

5. **Request sent** to backend via `azureDevOpsApi.syncWorkItemsQueue()`

#### Sync Request Type

The sync request type (`src/types/azure-devops.ts`) includes:

```typescript
export interface SyncWorkItemsRequest {
  epics: EpicSyncItem[];
  fieldMappingConfigId?: string; // Optional project-specific field mapping configuration ID
  processTemplateTemplateName?: string; // Optional process template template name
}
```

## Backend API Integration

### API Endpoints

All field mapping endpoints are prefixed with `/api/field-mapping`:

#### Process Template Templates

```
GET /api/field-mapping/templates?processTemplateName={name}
```

Returns system default templates. Process template name is optional filter.

#### Project-Specific Configurations

```
GET    /api/field-mapping/configs?projectId={projectId}
GET    /api/field-mapping/configs/{configId}
POST   /api/field-mapping/configs
PUT    /api/field-mapping/configs/{configId}
DELETE /api/field-mapping/configs/{configId}
```

#### Work Item Discovery

```
GET /api/field-mapping/work-item-types?projectId={projectId}&configId={configId}
GET /api/field-mapping/fields?projectId={projectId}&workItemType={type}&configId={configId}
```

### Response Format

All endpoints return a standardized response:

```typescript
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}
```

### Error Handling

The API client handles errors consistently:

- HTTP errors are caught and converted to Error objects
- Error messages are extracted from response body
- Errors are propagated to React Query for handling in UI
- Toast notifications show user-friendly error messages

## Data Flow

### Creating a Field Mapping Configuration

1. **User navigates** to Field Mapping page
2. **Selects** Azure DevOps configuration and project
3. **Clicks** "Create Mapping" button
4. **Fills out** form:
   - Configuration name and description
   - Field mappings using FieldMappingEditor
5. **Submits** form → `useCreateFieldMappingConfig()` hook called
6. **API request** sent to `POST /api/field-mapping/configs`
7. **Backend creates** configuration and mappings in database
8. **Response** returns created configuration
9. **Cache invalidated** → UI refreshes to show new configuration
10. **Toast notification** shows success message

### Using Field Mapping in Sync

1. **User selects** field mapping in workflow (`FieldMappingSelectionStep`)
2. **Selection stored** in `ConnectionContext`
3. **User initiates sync** from SyncPanel
4. **Sync request built** with `fieldMappingConfigId` or `processTemplateTemplateName`
5. **Request sent** to `POST /api/azure-devops/projects/{project}/workitems`
6. **Backend processes** sync:
   - Loads field mapping configuration or template
   - Applies mappings to transform Ardoq fields → Azure DevOps fields
   - Creates work items with mapped fields
7. **Progress updates** streamed back via job queue
8. **Sync completes** with mapped fields applied

## Field Mapping Resolution

The backend resolves field mappings in the following priority order:

1. **Project-Specific Configuration** (if `fieldMappingConfigId` provided)
2. **Process Template Template** (if `processTemplateTemplateName` provided, or determined from project)
3. **Hardcoded Defaults** (fallback if no configuration found)

This ensures that:
- Custom project mappings take precedence
- System templates provide sensible defaults
- Sync never fails due to missing field mappings

## Common Ardoq Fields

The frontend provides predefined lists of common Ardoq fields for each work item type:

### Epic Fields
- `description` - Epic description
- `lastUpdatedBy` - Last user who updated
- `lastUpdatedDate` - Last update timestamp
- `tags` - Array of tags
- `capabilityMapOrder` - Order in capability map
- `priority` - Priority level

### Feature Fields
- `description` - Feature description
- `context` - Feature context
- `purpose` - Feature purpose
- `input` - Feature inputs
- `output` - Feature outputs (Definition of Done)
- `approach` - Implementation approach
- `lastUpdatedBy` - Last user who updated
- `lastUpdatedDate` - Last update timestamp
- `tags` - Array of tags
- `capabilityMapOrder` - Order in capability map
- `priority` - Priority level

### User Story Fields
- `description` - User story description
- `acceptanceCriteria` - Acceptance criteria
- `classification` - Classification/category
- `priority` - Priority level
- `risk` - Risk level (1=High, 2=Medium, 3=Low)
- `lastUpdatedBy` - Last user who updated
- `lastUpdatedDate` - Last update timestamp
- `tags` - Array of tags
- `capabilityMapOrder` - Order in capability map

## Azure DevOps Field Discovery

The system dynamically discovers available Azure DevOps fields:

1. **Work Item Types**: Fetched from Azure DevOps API for the project
2. **Fields per Type**: Fetched for each work item type
3. **Field Metadata**: Includes:
   - `referenceName` - Field reference (e.g., "System.Description")
   - `name` - Display name (e.g., "Description")
   - `type` - Field type (String, Integer, DateTime, Html, etc.)
   - `workItemTypes` - Which work item types support this field

This ensures users can only map to fields that actually exist in their Azure DevOps project.

## Default Mappings

When no field mapping configuration is provided, the backend uses hardcoded default mappings:

### Epic Defaults
- `description` → `System.Description`
- `priority` → `Microsoft.VSTS.Common.Priority` (with conversion)
- `tags` → `System.Tags` (array to comma-separated string)
- `lastUpdatedBy` → `System.ChangedBy`
- `lastUpdatedDate` → `System.ChangedDate`

### Feature Defaults
- `description` → `System.Description` (with special concatenation)
- `tags` → `System.Tags`
- `priority` → `Microsoft.VSTS.Common.Priority`

**Special Feature Description Handling:**
For Features, the description is constructed by concatenating:
- Main description/context
- Purpose
- Input
- Output (Definition of Done)
- Approach

### User Story Defaults
- `description` → `System.Description`
- `acceptanceCriteria` → `Microsoft.VSTS.Common.AcceptanceCriteria`
- `priority` → `Microsoft.VSTS.Common.Priority` (1-4 scale)
- `classification` → `Microsoft.VSTS.Common.Category`
- `risk` → `Custom.Risk` (with conversion: 1=High, 2=Medium, 3=Low)
- `tags` → `System.Tags`

## Field Transformations

The backend field mapping engine handles automatic transformations:

1. **Priority Conversion**: String priorities ("critical", "high", "medium", "low") → numbers (1-4)
2. **Tags Conversion**: Arrays → comma-separated strings
3. **Date Conversion**: Dates → ISO 8601 format
4. **Risk Conversion**: Numeric risk values → string representations
5. **IdentityRef Fields**: Handles `System.ChangedBy` and `System.AssignedTo`
6. **Nested Field Access**: Supports dot notation (e.g., `metadata.createdBy`)

## Error Handling

### Frontend Error Handling

- **API Errors**: Caught by fetch wrapper, converted to Error objects
- **React Query**: Automatically handles retries and error states
- **UI Feedback**: Toast notifications for user-friendly error messages
- **Form Validation**: Zod schema validation before submission

### Backend Error Handling (Expected)

The backend should handle errors gracefully:

- **Missing Configuration**: Falls back to default mappings, logs warning
- **Missing Field Values**: Skips mapping, continues with other fields
- **Invalid Field Types**: Attempts conversion, logs warning if fails
- **Missing Azure DevOps Fields**: Logs warning, skips field (doesn't fail sync)
- **Never fails sync** due to field mapping issues

## User Workflow

### Creating a Field Mapping Configuration

1. Navigate to **Field Mapping** page
2. Select **Azure DevOps Configuration**
3. Select **Project**
4. Click **"Create Mapping"** button
5. Fill in configuration details:
   - Name and description
   - Field mappings for Epic, Feature, and User Story
6. Click **"Create Configuration"**
7. Configuration appears in list

### Using Field Mapping in Sync

1. Navigate through sync workflow
2. Reach **Field Mapping Selection** step
3. Choose one of:
   - **None** (use system defaults)
   - **Process Template Template** (system default, reusable)
   - **Project-Specific Configuration**
4. Continue to next step
5. Initiate sync
6. Field mappings are applied during work item creation

### Editing a Configuration

1. Navigate to **Field Mapping** page
2. Select configuration and project
3. Click **"Edit"** on a configuration
4. Modify mappings or metadata
5. Click **"Update Configuration"**

### Deleting a Configuration

1. Navigate to **Field Mapping** page
2. Select configuration and project
3. Click **"Delete"** on a configuration
4. Confirm deletion
5. Configuration removed from list

## File Structure

```
src/
├── components/
│   └── field-mapping/
│       ├── FieldMappingConfigForm.tsx      # Create/Edit form
│       ├── FieldMappingConfigList.tsx      # Configuration list
│       ├── FieldMappingEditor.tsx          # Mapping editor
│       └── FieldMappingSelectionStep.tsx   # Workflow selection step
├── hooks/
│   └── useFieldMapping.ts                   # React Query hooks
├── lib/
│   └── api/
│       └── field-mapping.ts                # API client
├── pages/
│   └── FieldMapping.tsx                     # Main field mapping page
└── types/
    └── field-mapping.ts                     # TypeScript types
```

## API Base URL

The API base URL is configured via environment variable:

```typescript
export const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";
```

All field mapping endpoints are prefixed with `/api/field-mapping`.

## Future Enhancements

Potential improvements for future iterations:

1. **Transform Functions**: Implement support for `transform` field in mappings
2. **Field Validation**: Validate Azure DevOps fields exist before saving
3. **Bulk Operations**: Import/export configurations, clone between projects
4. **Visual Mapping Builder**: Enhanced UI for creating mappings
5. **Advanced Transformations**: Conditional mappings, multi-field concatenation, lookup tables
6. **Mapping Templates**: User-created templates for common mapping patterns

## Related Documentation

- `docs/field-mapping-backend-implementation.md` - Backend implementation details
- `docs/Backend-Field-Mapping-Requirements.md` - Requirements specification
- `docs/SYSTEM-OVERVIEW.md` - Overall system architecture

## Summary

Field mapping is fully implemented in the frontend with:

✅ Complete UI for managing field mapping configurations
✅ React Query hooks for data fetching and mutations
✅ Integration with sync workflow
✅ Support for both project-specific configs and process template templates
✅ Dynamic Azure DevOps field discovery
✅ Type-safe TypeScript implementation
✅ Comprehensive error handling
✅ User-friendly toast notifications

The implementation provides a robust, user-friendly interface for configuring how Ardoq fields map to Azure DevOps work item fields, with support for custom project-specific mappings and system default templates.

