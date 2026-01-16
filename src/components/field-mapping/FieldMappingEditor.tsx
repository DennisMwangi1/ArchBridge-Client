import { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Plus, Trash2, CheckCircle2, XCircle, AlertCircle, ChevronsUpDown, Check } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { FieldMappingPreview } from './FieldMappingPreview';
import type { FieldMapping, WorkItemTypeInfo, AzureDevOpsField } from '@/types/field-mapping';

interface FieldMappingValidationError {
  mappingIndex: number;
  workItemType: 'epic' | 'feature' | 'user_story';
  field: 'ardoqField' | 'azureDevOpsField';
  message: string;
}

interface FieldMappingEditorProps {
  mappings: FieldMapping[];
  onChange: (mappings: FieldMapping[]) => void;
  workItemTypes: WorkItemTypeInfo[];
  onValidationChange?: (isValid: boolean, errors: FieldMappingValidationError[]) => void;
}

// Common Ardoq fields that users might want to map
const commonArdoqFields = {
  epic: [
    'description',
    'lastUpdatedBy',
    'lastUpdatedDate',
    'tags',
    'capabilityMapOrder',
    'priority',
  ],
  feature: [
    'description',
    'context',
    'purpose',
    'input',
    'output',
    'approach',
    'lastUpdatedBy',
    'lastUpdatedDate',
    'tags',
    'capabilityMapOrder',
    'priority',
  ],
  user_story: [
    'description',
    'acceptanceCriteria',
    'classification',
    'priority',
    'risk',
    'lastUpdatedBy',
    'lastUpdatedDate',
    'tags',
    'capabilityMapOrder',
  ],
};

// Common Azure DevOps fields
const commonAzureDevOpsFields: AzureDevOpsField[] = [
  { referenceName: 'System.Title', name: 'Title', type: 'String' },
  { referenceName: 'System.Description', name: 'Description', type: 'Html' },
  { referenceName: 'System.Tags', name: 'Tags', type: 'String' },
  { referenceName: 'System.ChangedBy', name: 'Changed By', type: 'IdentityRef' },
  { referenceName: 'System.ChangedDate', name: 'Changed Date', type: 'DateTime' },
  { referenceName: 'Microsoft.VSTS.Common.Priority', name: 'Priority', type: 'Integer' },
  { referenceName: 'Microsoft.VSTS.Common.AcceptanceCriteria', name: 'Acceptance Criteria', type: 'Html' },
  { referenceName: 'Microsoft.VSTS.Common.StackRank', name: 'Stack Rank', type: 'Double' },
];

export function FieldMappingEditor({
  mappings,
  onChange,
  workItemTypes,
  onValidationChange,
}: FieldMappingEditorProps) {
  const [activeTab, setActiveTab] = useState<'epic' | 'feature' | 'user_story'>('epic');
  const [openPopovers, setOpenPopovers] = useState<Record<string, boolean>>({});

  const getMappingsForType = (type: 'epic' | 'feature' | 'user_story') => {
    return mappings.filter((m) => m.workItemType === type);
  };

  const getAvailableFields = (type: 'epic' | 'feature' | 'user_story'): AzureDevOpsField[] => {
    const workItemType = workItemTypes.find(
      (wt) => wt.referenceName.toLowerCase().includes(type.replace('_', ''))
    );
    if (workItemType) {
      return workItemType.fields;
    }
    return commonAzureDevOpsFields;
  };

  // Validation function
  const validateMappings = useMemo(() => {
    const errors: FieldMappingValidationError[] = [];

    mappings.forEach((mapping, index) => {
      // Check if Ardoq field is selected
      if (!mapping.ardoqField || mapping.ardoqField.trim() === '') {
        errors.push({
          mappingIndex: index,
          workItemType: mapping.workItemType,
          field: 'ardoqField',
          message: 'Ardoq field is required',
        });
      }

      // Check if Azure DevOps field is selected
      if (!mapping.azureDevOpsField || mapping.azureDevOpsField.trim() === '') {
        errors.push({
          mappingIndex: index,
          workItemType: mapping.workItemType,
          field: 'azureDevOpsField',
          message: 'Azure DevOps field is required',
        });
        return; // Skip further validation if field not selected
      }

      // Check if Azure DevOps field exists in available fields
      const availableFields = getAvailableFields(mapping.workItemType);
      const fieldExists = availableFields.some(
        (f) => f.referenceName === mapping.azureDevOpsField
      );

      if (!fieldExists) {
        errors.push({
          mappingIndex: index,
          workItemType: mapping.workItemType,
          field: 'azureDevOpsField',
          message: `Field "${mapping.azureDevOpsField}" does not exist for this work item type`,
        });
      }
    });

    return errors;
  }, [mappings, workItemTypes]);

  // Notify parent of validation state
  useEffect(() => {
    if (onValidationChange) {
      const isValid = validateMappings.length === 0;
      onValidationChange(isValid, validateMappings);
    }
  }, [validateMappings, onValidationChange]);

  // Get validation error for a specific mapping
  const getMappingErrors = (
    mapping: FieldMapping,
    index: number
  ): FieldMappingValidationError[] => {
    return validateMappings.filter(
      (e) => e.mappingIndex === index && e.workItemType === mapping.workItemType
    );
  };

  const addMapping = (type: 'epic' | 'feature' | 'user_story') => {
    const newMapping: FieldMapping = {
      ardoqField: '',
      azureDevOpsField: '',
      workItemType: type,
    };
    onChange([...mappings, newMapping]);
  };

  const updateMapping = (
    mappingIndex: number,
    updates: Partial<FieldMapping>
  ) => {
    if (mappingIndex >= 0 && mappingIndex < mappings.length) {
      const updated = [...mappings];
      updated[mappingIndex] = { ...updated[mappingIndex], ...updates };
      onChange(updated);
    }
  };

  const removeMapping = (mappingIndex: number) => {
    if (mappingIndex >= 0 && mappingIndex < mappings.length) {
      onChange(mappings.filter((_, i) => i !== mappingIndex));
    }
  };

  const typeMappings = getMappingsForType(activeTab);
  const availableFields = getAvailableFields(activeTab);
  const ardoqFields = commonArdoqFields[activeTab];

  return (
    <div className="space-y-4">
      <FieldMappingPreview mappings={mappings} workItemTypes={workItemTypes} />
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
        <TabsList>
          <TabsTrigger value="epic">Epic</TabsTrigger>
          <TabsTrigger value="feature">Feature</TabsTrigger>
          <TabsTrigger value="user_story">User Story</TabsTrigger>
        </TabsList>

        {(['epic', 'feature', 'user_story'] as const).map((type) => (
          <TabsContent key={type} value={type} className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-semibold capitalize">{type.replace('_', ' ')} Field Mappings</h4>
                <p className="text-sm text-muted-foreground">
                  Map Ardoq fields to Azure DevOps {type.replace('_', ' ')} fields
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addMapping(type)}
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Mapping
              </Button>
            </div>

            {getMappingsForType(type).length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-muted-foreground">
                  No mappings configured. Click "Add Mapping" to create one.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {getMappingsForType(type).map((mapping, index) => {
                  const mappingIndex = mappings.indexOf(mapping);
                  const errors = getMappingErrors(mapping, mappingIndex);
                  const ardoqFieldError = errors.find((e) => e.field === 'ardoqField');
                  const azureDevOpsFieldError = errors.find((e) => e.field === 'azureDevOpsField');
                  const ardoqPopoverKey = `${mappingIndex}-ardoq`;
                  const azureDevOpsPopoverKey = `${mappingIndex}-azure`;
                  const ardoqPopoverOpen = openPopovers[ardoqPopoverKey] || false;
                  const azureDevOpsPopoverOpen = openPopovers[azureDevOpsPopoverKey] || false;

                  return (
                    <Card key={mappingIndex}>
                      <CardContent className="pt-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <Label>Ardoq Field</Label>
                              {ardoqFieldError ? (
                                <XCircle className="h-4 w-4 text-destructive" />
                              ) : mapping.ardoqField ? (
                                <CheckCircle2 className="h-4 w-4 text-green-600" />
                              ) : null}
                            </div>
                            <Popover
                              open={ardoqPopoverOpen}
                              onOpenChange={(open) => setOpenPopovers(prev => ({ ...prev, [ardoqPopoverKey]: open }))}
                            >
                              <PopoverTrigger asChild>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn(
                                    "w-full justify-between",
                                    !mapping.ardoqField && "text-muted-foreground",
                                    ardoqFieldError && "border-destructive"
                                  )}
                                >
                                  {mapping.ardoqField
                                    ? ardoqFields.find((f) => f === mapping.ardoqField)
                                    : "Select Ardoq field"}
                                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-[300px] p-0">
                                <Command>
                                  <CommandInput placeholder="Search Ardoq field..." />
                                  <CommandList>
                                    <CommandEmpty>No field found.</CommandEmpty>
                                    <CommandGroup>
                                      {ardoqFields.map((field) => (
                                        <CommandItem
                                          key={field}
                                          value={field}
                                          onSelect={() => {
                                            updateMapping(
                                              mappingIndex,
                                              { ardoqField: field }
                                            );
                                            setOpenPopovers(prev => ({ ...prev, [ardoqPopoverKey]: false }));
                                          }}
                                        >
                                          <Check
                                            className={cn(
                                              "mr-2 h-4 w-4",
                                              mapping.ardoqField === field ? "opacity-100" : "opacity-0"
                                            )}
                                          />
                                          {field}
                                        </CommandItem>
                                      ))}
                                    </CommandGroup>
                                  </CommandList>
                                </Command>
                              </PopoverContent>
                            </Popover>
                            {ardoqFieldError && (
                              <p className="text-sm text-destructive">{ardoqFieldError.message}</p>
                            )}
                          </div>

                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <Label>Azure DevOps Field</Label>
                              {azureDevOpsFieldError ? (
                                <XCircle className="h-4 w-4 text-destructive" />
                              ) : mapping.azureDevOpsField ? (
                                <CheckCircle2 className="h-4 w-4 text-green-600" />
                              ) : null}
                            </div>
                            <Popover
                              open={azureDevOpsPopoverOpen}
                              onOpenChange={(open) => setOpenPopovers(prev => ({ ...prev, [azureDevOpsPopoverKey]: open }))}
                            >
                              <PopoverTrigger asChild>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn(
                                    "w-full justify-between",
                                    !mapping.azureDevOpsField && "text-muted-foreground",
                                    azureDevOpsFieldError && "border-destructive"
                                  )}
                                >
                                  {mapping.azureDevOpsField
                                    ? availableFields.find((f) => f.referenceName === mapping.azureDevOpsField)?.name || mapping.azureDevOpsField
                                    : "Select Azure DevOps field"}
                                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-[400px] p-0">
                                <Command>
                                  <CommandInput placeholder="Search Azure DevOps field..." />
                                  <CommandList>
                                    <CommandEmpty>No field found.</CommandEmpty>
                                    <CommandGroup>
                                      {availableFields.map((field) => (
                                        <CommandItem
                                          key={field.referenceName}
                                          value={`${field.name} ${field.referenceName}`}
                                          onSelect={() => {
                                            updateMapping(
                                              mappingIndex,
                                              { azureDevOpsField: field.referenceName }
                                            );
                                            setOpenPopovers(prev => ({ ...prev, [azureDevOpsPopoverKey]: false }));
                                          }}
                                        >
                                          <Check
                                            className={cn(
                                              "mr-2 h-4 w-4",
                                              mapping.azureDevOpsField === field.referenceName ? "opacity-100" : "opacity-0"
                                            )}
                                          />
                                          <div className="flex flex-col">
                                            <span>{field.name}</span>
                                            <span className="text-xs text-muted-foreground">{field.referenceName}</span>
                                          </div>
                                        </CommandItem>
                                      ))}
                                    </CommandGroup>
                                  </CommandList>
                                </Command>
                              </PopoverContent>
                            </Popover>
                            {azureDevOpsFieldError && (
                              <p className="text-sm text-destructive">
                                {azureDevOpsFieldError.message}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mt-4 flex justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeMapping(mappingIndex)}
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Remove
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

