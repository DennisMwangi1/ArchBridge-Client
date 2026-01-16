# Field Mapping Backend Requirements

This document outlines the backend requirements for supporting the enhanced field mapping features implemented in the frontend.

## Overview

The frontend field mapping implementation includes several enhancements that may require backend support:
1. Field validation
2. Bulk operations (import/export/clone)
3. Enhanced field information
4. Preview/test mapping functionality

## 1. Field Validation Support

### Current Status

The frontend performs client-side validation, but backend validation would provide additional security and consistency.

### Required Changes

#### Enhanced Field Discovery Response

The `/api/field-mapping/work-item-types` and `/api/field-mapping/fields` endpoints should include comprehensive field type information:

**Current Response Format:**
```json
{
  "referenceName": "System.Description",
  "name": "Description",
  "type": "Html"
}
```

**Enhanced Response Format (Recommended):**
```json
{
  "referenceName": "System.Description",
  "name": "Description",
  "type": "Html",
  "isRequired": false,
  "isReadOnly": false,
  "allowedValues": null,
  "helpText": "Detailed description of the work item",
  "maxLength": null,
  "format": null
}
```

**Field Type Values:**
- `String` - Text field
- `Integer` - Whole number
- `Double` - Decimal number
- `DateTime` - Date and time
- `Html` - HTML formatted text
- `PlainText` - Plain text
- `Boolean` - True/false
- `IdentityRef` - User identity reference
- `TreePath` - Hierarchical path
- `PicklistString` - String picklist
- `PicklistInteger` - Integer picklist

#### Field Validation Endpoint (Optional)

**Endpoint:** `POST /api/field-mapping/validate`

**Request Body:**
```json
{
  "projectId": "project-123",
  "mappings": [
    {
      "ardoqField": "description",
      "azureDevOpsField": "System.Description",
      "workItemType": "epic"
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "valid": true,
    "errors": [],
    "warnings": [
      {
        "mappingIndex": 0,
        "field": "azureDevOpsField",
        "message": "Field type mismatch: Ardoq string field mapped to Html field"
      }
    ]
  }
}
```

**Validation Rules:**
- Check if Azure DevOps field exists for the work item type
- Validate field type compatibility
- Check if field is read-only
- Validate picklist values (if applicable)
- Check field length constraints

## 2. Bulk Operations Support

### Current Status

Frontend handles import/export/clone operations client-side using existing CRUD endpoints. Backend support is optional but recommended for:
- Server-side validation
- Bulk transaction support
- Performance optimization

### Optional Endpoints

#### Bulk Create/Update

**Endpoint:** `POST /api/field-mapping/configs/bulk`

**Request Body:**
```json
{
  "configs": [
    {
      "name": "Config 1",
      "projectId": "project-123",
      "mappings": [...]
    },
    {
      "name": "Config 2",
      "projectId": "project-456",
      "mappings": [...]
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "created": 2,
    "failed": 0,
    "results": [
      {
        "index": 0,
        "success": true,
        "configId": "config-123"
      },
      {
        "index": 1,
        "success": true,
        "configId": "config-456"
      }
    ]
  }
}
```

#### Configuration Validation

**Endpoint:** `POST /api/field-mapping/configs/validate`

**Request Body:**
```json
{
  "name": "Test Config",
  "projectId": "project-123",
  "mappings": [...]
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "valid": true,
    "errors": [],
    "warnings": []
  }
}
```

#### Clone Configuration

**Endpoint:** `POST /api/field-mapping/configs/{configId}/clone`

**Request Body:**
```json
{
  "name": "Cloned Config",
  "projectId": "project-456",
  "projectName": "New Project"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "new-config-id",
    "name": "Cloned Config",
    ...
  }
}
```

**Note:** If backend doesn't provide these endpoints, frontend will use existing CRUD endpoints with client-side validation.

## 3. Enhanced Field Information

### Purpose

Support better UX with detailed field information, tooltips, and field descriptions.

### Required Changes

#### Field Metadata in Responses

Include additional metadata in field discovery responses:

- **Field Descriptions:** Help text explaining what the field is used for
- **Field Examples:** Sample values or formats
- **Field Relationships:** Indicate which fields are commonly used together
- **Field Type Details:** More detailed type information (max length, format requirements, etc.)

**Example Enhanced Response:**
```json
{
  "referenceName": "System.Description",
  "name": "Description",
  "type": "Html",
  "description": "A detailed description of the work item. Supports HTML formatting.",
  "example": "<p>This is a sample description</p>",
  "relatedFields": ["System.Title", "System.AreaPath"],
  "constraints": {
    "maxLength": null,
    "format": "HTML",
    "required": false
  }
}
```

### Current Status

Check if `/api/field-mapping/fields` already returns sufficient metadata. If not, consider enhancing the response format.

## 4. Preview/Test Mapping Endpoint (Optional)

### Purpose

Allow users to test mappings with sample data before saving, providing server-side transformation preview.

### Optional Endpoint

**Endpoint:** `POST /api/field-mapping/test`

**Request Body:**
```json
{
  "projectId": "project-123",
  "sampleData": {
    "description": "Sample description",
    "priority": "high",
    "tags": ["tag1", "tag2"]
  },
  "mappings": [
    {
      "ardoqField": "description",
      "azureDevOpsField": "System.Description",
      "workItemType": "epic"
    },
    {
      "ardoqField": "priority",
      "azureDevOpsField": "Microsoft.VSTS.Common.Priority",
      "workItemType": "epic"
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "transformedFields": {
      "System.Description": "Sample description",
      "Microsoft.VSTS.Common.Priority": 2
    },
    "transformations": [
      {
        "field": "Microsoft.VSTS.Common.Priority",
        "originalValue": "high",
        "transformedValue": 2,
        "transformation": "String to Integer conversion"
      }
    ]
  }
}
```

**Note:** This is optional - frontend can simulate preview client-side using transformation logic. Backend endpoint would provide more accurate transformation results.

## 5. API Endpoint Specifications

### Current Endpoints

All endpoints are prefixed with `/api/field-mapping`:

#### Process Template Templates
- `GET /api/field-mapping/templates?processTemplateName={name}`

#### Project-Specific Configurations
- `GET /api/field-mapping/configs?projectId={projectId}`
- `GET /api/field-mapping/configs/{configId}`
- `POST /api/field-mapping/configs`
- `PUT /api/field-mapping/configs/{configId}`
- `DELETE /api/field-mapping/configs/{configId}`

#### Work Item Discovery
- `GET /api/field-mapping/work-item-types?projectId={projectId}&configId={configId}`
- `GET /api/field-mapping/fields?projectId={projectId}&workItemType={type}&configId={configId}`

### Recommended Enhancements

1. **Enhanced Field Responses:** Include more metadata in field discovery endpoints
2. **Validation Endpoint:** Add field mapping validation endpoint
3. **Bulk Operations:** Add bulk create/update endpoints (optional)
4. **Clone Endpoint:** Add clone configuration endpoint (optional)
5. **Test Endpoint:** Add test/preview mapping endpoint (optional)

## 6. Error Handling

### Standard Error Response Format

All endpoints should return errors in a consistent format:

```json
{
  "success": false,
  "error": "Error message here",
  "data": null
}
```

### Validation Error Response

For validation endpoints, use a structured error format:

```json
{
  "success": false,
  "error": "Validation failed",
  "data": {
    "errors": [
      {
        "field": "mappings[0].azureDevOpsField",
        "message": "Field does not exist for this work item type"
      }
    ],
    "warnings": []
  }
}
```

### HTTP Status Codes

- `200 OK` - Success
- `400 Bad Request` - Invalid request data
- `404 Not Found` - Resource not found
- `409 Conflict` - Resource conflict (e.g., duplicate name)
- `422 Unprocessable Entity` - Validation errors
- `500 Internal Server Error` - Server error

## 7. Database Schema Updates (if needed)

### Current Schema

The backend should already have tables for:
- `field_mapping_configs` - Configuration metadata
- `field_mappings` - Individual field mappings

### Potential Enhancements

If implementing server-side validation or enhanced features, consider:

1. **Field Metadata Cache Table:**
   ```sql
   CREATE TABLE field_metadata_cache (
     project_id TEXT NOT NULL,
     work_item_type TEXT NOT NULL,
     field_reference_name TEXT NOT NULL,
     metadata JSONB,
     cached_at TIMESTAMPTZ NOT NULL,
     PRIMARY KEY (project_id, work_item_type, field_reference_name)
   );
   ```

2. **Validation Rules Table:**
   ```sql
   CREATE TABLE field_validation_rules (
     id TEXT PRIMARY KEY,
     field_reference_name TEXT NOT NULL,
     work_item_type TEXT NOT NULL,
     rule_type TEXT NOT NULL,
     rule_config JSONB,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   );
   ```

## 8. Performance Considerations

### Caching

- Cache field metadata from Azure DevOps API
- Cache work item type information
- Use appropriate cache TTL (e.g., 1 hour)

### Optimization

- Batch field discovery requests when possible
- Use database indexes for common queries
- Consider pagination for large mapping lists

## 9. Security Considerations

### Validation

- Always validate field mappings server-side before saving
- Verify Azure DevOps field existence and permissions
- Sanitize user input

### Authorization

- Verify user has permission to create/update field mappings for the project
- Check Azure DevOps connection permissions
- Validate project access

## 10. Implementation Priority

### High Priority (Required for full functionality)
1. Enhanced field discovery responses with type information
2. Server-side validation of field mappings

### Medium Priority (Recommended)
1. Field validation endpoint
2. Enhanced field metadata (descriptions, examples)
3. Clone configuration endpoint

### Low Priority (Optional)
1. Bulk operations endpoints
2. Test/preview mapping endpoint
3. Field metadata caching

## Summary

The frontend field mapping implementation works with the current backend API, but the following enhancements would improve the user experience:

1. **Enhanced Field Information:** Include more metadata in field discovery responses
2. **Server-Side Validation:** Validate field mappings before saving
3. **Optional Bulk Operations:** Support for bulk import/export/clone (currently handled client-side)
4. **Optional Preview Endpoint:** Server-side transformation preview

Most features work client-side, but backend support would provide:
- Better security (server-side validation)
- More accurate field information
- Performance improvements (caching)
- Consistency across clients

