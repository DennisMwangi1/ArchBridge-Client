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
import { Loader2 } from 'lucide-react';
import { useCreateFieldMappingConfig } from '@/hooks/useFieldMapping';
import { useListAzureDevOpsProjects } from '@/hooks/useAzureDevOps';
import type { FieldMappingConfig } from '@/types/field-mapping';
import { cloneFieldMappingConfig } from '@/lib/utils/fieldMapping';

const cloneFormSchema = z.object({
    name: z.string().min(1, 'Name is required'),
    projectId: z.string().min(1, 'Project is required'),
});

type CloneFormValues = z.infer<typeof cloneFormSchema>;

interface FieldMappingCloneDialogProps {
    config: FieldMappingConfig;
    currentProjectId: string;
    azureDevOpsConfigId?: string;
    onSuccess: () => void;
    onCancel: () => void;
}

export function FieldMappingCloneDialog({
    config,
    currentProjectId,
    azureDevOpsConfigId,
    onSuccess,
    onCancel,
}: FieldMappingCloneDialogProps) {
    const [selectedProjectId, setSelectedProjectId] = useState<string>(currentProjectId);
    const createMutation = useCreateFieldMappingConfig();
    const { data: projects, isLoading: loadingProjects } = useListAzureDevOpsProjects(
        azureDevOpsConfigId
    );

    const form = useForm<CloneFormValues>({
        resolver: zodResolver(cloneFormSchema),
        defaultValues: {
            name: `${config.name} (Copy)`,
            projectId: currentProjectId,
        },
    });

    const onSubmit = async (values: CloneFormValues) => {
        const selectedProject = projects?.find((p) => p.id === values.projectId || p.name === values.projectId);
        const clonedConfig = cloneFieldMappingConfig(
            config,
            values.projectId,
            selectedProject?.name,
            values.name
        );

        try {
            await createMutation.mutateAsync(clonedConfig);
            onSuccess();
        } catch (error) {
            // Error handling is done in the mutation hook
        }
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onCancel()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Clone Field Mapping Configuration</DialogTitle>
                    <DialogDescription>
                        Create a copy of "{config.name}" for the same or different project.
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Configuration Name</FormLabel>
                                    <FormControl>
                                        <Input placeholder="Enter name for cloned configuration" {...field} />
                                    </FormControl>
                                    <FormDescription>
                                        A descriptive name for the cloned configuration
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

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
                                                onValueChange={(value) => {
                                                    field.onChange(value);
                                                    setSelectedProjectId(value);
                                                }}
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
                                        Select the project where the cloned configuration will be created
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={onCancel}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={createMutation.isPending}>
                                {createMutation.isPending && (
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                )}
                                Clone Configuration
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

