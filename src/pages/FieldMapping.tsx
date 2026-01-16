import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Loader2, Plus, AlertCircle, Map, Clock, AlertTriangle, Upload } from 'lucide-react';
import { useListAzureDevOpsProjects, useAzureDevOpsConfigurations } from '@/hooks/useAzureDevOps';
import { useFieldMappingConfigs, useFieldMappingTemplates } from '@/hooks/useFieldMapping';
import { FieldMappingConfigList } from '@/components/field-mapping/FieldMappingConfigList';
import { FieldMappingConfigForm } from '@/components/field-mapping/FieldMappingConfigForm';
import { FieldMappingImportDialog } from '@/components/field-mapping/FieldMappingImportDialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';

export default function FieldMapping() {
  const [selectedConfigId, setSelectedConfigId] = useState<string>('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);

  const { data: configurations, isLoading: loadingConfigs } = useAzureDevOpsConfigurations();
  const { data: projects, isLoading: loadingProjects, error: projectsError } =
    useListAzureDevOpsProjects(selectedConfigId || undefined, true); // Include sync status

  const selectedProject = projects?.find((p) => p.id === selectedProjectId || p.name === selectedProjectId);

  const {
    data: configs,
    isLoading: loadingFieldMappingConfigs,
    error: configsError,
  } = useFieldMappingConfigs(selectedProjectId);

  const {
    data: templates,
    isLoading: loadingTemplates,
    error: templatesError,
  } = useFieldMappingTemplates();

  // Reset project selection when config changes
  const handleConfigChange = (configId: string) => {
    setSelectedConfigId(configId);
    setSelectedProjectId('');
    setShowCreateForm(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Field Mapping</h1>
        <p className="text-muted-foreground mt-2">
          Configure how Ardoq fields map to Azure DevOps work item fields for each project.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Select Configuration and Project</CardTitle>
          <CardDescription>
            Choose an Azure DevOps configuration and project to manage field mappings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Azure DevOps Configuration Selection */}
          <div className="space-y-2">
            <Label htmlFor="config-select">Azure DevOps Configuration</Label>
            {loadingConfigs ? (
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm text-muted-foreground">Loading configurations...</span>
              </div>
            ) : !configurations || configurations.length === 0 ? (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  No Azure DevOps configurations found. Please create a configuration first.
                </AlertDescription>
              </Alert>
            ) : (
              <Select value={selectedConfigId} onValueChange={handleConfigChange}>
                <SelectTrigger id="config-select">
                  <SelectValue placeholder="Select an Azure DevOps configuration" />
                </SelectTrigger>
                <SelectContent>
                  {configurations.map((config) => (
                    <SelectItem key={config.id} value={config.id}>
                      {config.name}
                      {config.isActive && ' (Active)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* Project Selection */}
          {selectedConfigId && (
            <div className="space-y-2">
              <Label htmlFor="project-select">Azure DevOps Project</Label>
              {loadingProjects ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-sm text-muted-foreground">Loading projects...</span>
                </div>
              ) : projectsError ? (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    Failed to load projects: {projectsError instanceof Error ? projectsError.message : 'Unknown error'}
                  </AlertDescription>
                </Alert>
              ) : !projects || projects.length === 0 ? (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    No projects found for this configuration. Please create a project first in the workflow.
                  </AlertDescription>
                </Alert>
              ) : (
                <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                  <SelectTrigger id="project-select">
                    <SelectValue placeholder="Select a project" />
                  </SelectTrigger>
                  <SelectContent>
                    <TooltipProvider>
                      {projects.map((project) => {
                        const hasActiveSync = project.syncStatus?.hasActiveSync === true;
                        const syncStatus = project.syncStatus?.activeSync?.status;
                        return (
                          <Tooltip key={project.id}>
                            <TooltipTrigger asChild>
                              <div>
                                <SelectItem
                                  value={project.id}
                                  disabled={hasActiveSync}
                                  className={hasActiveSync ? 'opacity-50 cursor-not-allowed' : ''}
                                >
                                  <div className="flex items-center justify-between w-full">
                                    <span>{project.name}</span>
                                    {hasActiveSync && (
                                      <Badge variant="outline" className="ml-2">
                                        <Clock className="w-3 h-3 mr-1" />
                                        {syncStatus === 'pending' ? 'Pending' : syncStatus === 'in_progress' ? 'In Progress' : 'Paused'}
                                      </Badge>
                                    )}
                                  </div>
                                </SelectItem>
                              </div>
                            </TooltipTrigger>
                            {hasActiveSync && (
                              <TooltipContent>
                                <p>
                                  A sync is in progress for this project (status: {syncStatus}).
                                  Please cancel or wait for it to complete.
                                </p>
                              </TooltipContent>
                            )}
                          </Tooltip>
                        );
                      })}
                    </TooltipProvider>
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          {/* Sync Status Alert */}
          {selectedProject && selectedProject.syncStatus?.hasActiveSync && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                <div className="space-y-2">
                  <p>
                    <strong>Sync in progress</strong> for project &quot;{selectedProject.name}&quot;
                  </p>
                  {selectedProject.syncStatus.activeSync && (
                    <>
                      <p className="text-sm">
                        Status: <Badge variant="outline">{selectedProject.syncStatus.activeSync.status}</Badge>
                      </p>
                      <p className="text-sm">
                        Started: {format(new Date(selectedProject.syncStatus.activeSync.startedAt), 'PPpp')}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Job ID: {selectedProject.syncStatus.activeSync.jobId}
                      </p>
                    </>
                  )}
                </div>
              </AlertDescription>
            </Alert>
          )}

          {/* Field Mapping Configurations */}
          {selectedProjectId && (
            <div className="pt-4 border-t">
              <Tabs defaultValue="project" className="w-full">
                <TabsList>
                  <TabsTrigger value="project">Project-Specific Configurations</TabsTrigger>
                  <TabsTrigger value="templates">Process Template Templates</TabsTrigger>
                </TabsList>

                <TabsContent value="project" className="space-y-4">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-lg font-semibold">Project-Specific Field Mapping Configurations</h3>
                      <p className="text-sm text-muted-foreground">
                        Manage custom field mappings for project: <strong>{selectedProject?.name}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        onClick={() => setShowImportDialog(true)}
                        disabled={showImportDialog}
                      >
                        <Upload className="h-4 w-4 mr-2" />
                        Import
                      </Button>
                      <Button onClick={() => setShowCreateForm(true)} disabled={showCreateForm}>
                        <Plus className="h-4 w-4 mr-2" />
                        Create Mapping
                      </Button>
                    </div>
                  </div>

                  {showCreateForm ? (
                    <FieldMappingConfigForm
                      projectId={selectedProjectId}
                      projectName={selectedProject?.name}
                      azureDevOpsConfigId={selectedConfigId}
                      onSuccess={() => {
                        setShowCreateForm(false);
                      }}
                      onCancel={() => setShowCreateForm(false)}
                    />
                  ) : (
                    <FieldMappingConfigList
                      projectId={selectedProjectId}
                      configs={configs}
                      isLoading={loadingFieldMappingConfigs}
                      error={configsError}
                      azureDevOpsConfigId={selectedConfigId}
                    />
                  )}
                </TabsContent>

                <TabsContent value="templates" className="space-y-4">
                  <div>
                    <h3 className="text-lg font-semibold mb-2">Process Template Templates</h3>
                    <p className="text-sm text-muted-foreground mb-4">
                      System default field mapping templates for each Azure DevOps process template. These templates are read-only and reusable across all projects using the same process template.
                    </p>
                  </div>

                  {loadingTemplates ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                      <span className="ml-2 text-sm text-muted-foreground">Loading templates...</span>
                    </div>
                  ) : templatesError ? (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>
                        Failed to load templates: {templatesError.message}
                      </AlertDescription>
                    </Alert>
                  ) : !templates || templates.length === 0 ? (
                    <Alert>
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>
                        No process template templates available.
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <div className="space-y-4">
                      {templates.map((template) => (
                        <Card key={template.id}>
                          <CardHeader>
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-2">
                                  <CardTitle className="text-lg">{template.name}</CardTitle>
                                  <Badge variant="secondary">System Default</Badge>
                                  <Badge variant="outline">{template.processTemplateName}</Badge>
                                </div>
                                {template.description && (
                                  <CardDescription>{template.description}</CardDescription>
                                )}
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <div className="space-y-2">
                              <div className="text-sm text-muted-foreground">
                                <strong>{template.mappings.length}</strong> field mapping{template.mappings.length !== 1 ? 's' : ''}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                Process Template: {template.processTemplateName}
                                {template.processTemplateTypeId && ` (${template.processTemplateTypeId})`}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </div>
          )}
        </CardContent>
      </Card>

      {showImportDialog && (
        <FieldMappingImportDialog
          azureDevOpsConfigId={selectedConfigId}
          onSuccess={() => {
            setShowImportDialog(false);
          }}
          onCancel={() => setShowImportDialog(false)}
        />
      )}
    </div>
  );
}

