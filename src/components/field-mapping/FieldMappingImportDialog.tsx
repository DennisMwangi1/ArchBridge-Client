import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, Upload, AlertCircle } from 'lucide-react';
import { useCreateFieldMappingConfig } from '@/hooks/useFieldMapping';
import { useListAzureDevOpsProjects } from '@/hooks/useAzureDevOps';
import { importFieldMappingConfig, validateFieldMappingConfig } from '@/lib/utils/fieldMapping';

const importFormSchema = z.object({
    projectId: z.string().min(1, 'Project is required'),
});

type ImportFormValues = z.infer<typeof importFormSchema>;

interface FieldMappingImportDialogProps {
    azureDevOpsConfigId?: string;
    onSuccess: () => void;
    onCancel: () => void;
}

export function FieldMappingImportDialog({
    azureDevOpsConfigId,
    onSuccess,
    onCancel,
}: FieldMappingImportDialogProps) {
    const [file, setFile] = useState<File | null>(null);
    const [importError, setImportError] = useState<string | null>(null);
    const [importedConfig, setImportedConfig] = useState<any | null>(null);
    const createMutation = useCreateFieldMappingConfig();
    const { data: projects, isLoading: loadingProjects } = useListAzureDevOpsProjects(
        azureDevOpsConfigId
    );

    const form = useForm<ImportFormValues>({
        resolver: zodResolver(importFormSchema),
        defaultValues: {
            projectId: '',
        },
    });

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (!selectedFile) return;

        setFile(selectedFile);
        setImportError(null);
        setImportedConfig(null);

        try {
            const config = await importFieldMappingConfig(selectedFile);
            const validation = validateFieldMappingConfig(config);

            if (!validation.valid) {
                setImportError(validation.errors.join(', '));
                return;
            }

            setImportedConfig(config);
        } catch (error) {
            setImportError(error instanceof Error ? error.message : 'Failed to import file');
        }
    };

    const onSubmit = async (values: ImportFormValues) => {
        if (!importedConfig) {
            setImportError('Please select a valid configuration file');
            return;
        }

        const selectedProject = projects?.find((p) => p.id === values.projectId || p.name === values.projectId);
        const configData = {
            ...importedConfig,
            projectId: values.projectId,
            projectName: selectedProject?.name,
        };

        try {
            await createMutation.mutateAsync(configData);
            onSuccess();
        } catch (error) {
            // Error handling is done in the mutation hook
        }
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onCancel()}>
            <DialogContent className="max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Import Field Mapping Configuration</DialogTitle>
                    <DialogDescription>
                        Upload a JSON file containing a field mapping configuration.
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="file-upload">Configuration File</Label>
                            <div className="flex items-center gap-2">
                                <Input
                                    id="file-upload"
                                    type="file"
                                    accept=".json"
                                    onChange={handleFileChange}
                                    className="cursor-pointer"
                                />
                                {file && (
                                    <span className="text-sm text-muted-foreground">{file.name}</span>
                                )}
                            </div>
                            {importedConfig && (
                                <Alert>
                                    <AlertCircle className="h-4 w-4" />
                                    <AlertDescription>
                                        Configuration "{importedConfig.name}" loaded successfully with{' '}
                                        {importedConfig.mappings?.length || 0} mapping(s).
                                    </AlertDescription>
                                </Alert>
                            )}
                            {importError && (
                                <Alert variant="destructive">
                                    <AlertCircle className="h-4 w-4" />
                                    <AlertDescription>{importError}</AlertDescription>
                                </Alert>
                            )}
                        </div>

                        <FormField
                            control={form.control}
                            name="projectId"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Target Project</FormLabel>
                                    <FormControl>
                                        {loadingProjects ? (
                                            <div className="flex items-center gap-2">
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                <span className="text-sm text-muted-foreground">Loading projects...</span>
                                            </div>
                                        ) : (
                                            <Select
                                                value={field.value}
                                                onValueChange={field.onChange}
                                                disabled={!importedConfig}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select target project" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {projects?.map((project) => (
                                                        <SelectItem key={project.id} value={project.id}>
                                                            {project.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    </FormControl>
                                    <FormDescription>
                                        Select the project where the imported configuration will be created
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={onCancel}>
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={createMutation.isPending || !importedConfig || !form.watch('projectId')}
                            >
                                {createMutation.isPending && (
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                )}
                                <Upload className="h-4 w-4 mr-2" />
                                Import Configuration
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

