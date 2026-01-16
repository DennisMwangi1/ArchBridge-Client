import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Info } from 'lucide-react';
import type { FieldMapping, WorkItemTypeInfo } from '@/types/field-mapping';

interface FieldMappingPreviewProps {
    mappings: FieldMapping[];
    workItemTypes: WorkItemTypeInfo[];
}

// Sample Ardoq data for preview
const sampleArdoqData = {
    epic: {
        name: 'Sample Epic',
        description: 'This is a sample epic description',
        priority: 'high',
        tags: ['tag1', 'tag2'],
        lastUpdatedBy: 'john.doe@example.com',
        lastUpdatedDate: '2024-01-15T10:30:00Z',
    },
    feature: {
        name: 'Sample Feature',
        description: 'This is a sample feature description',
        context: 'Business context for the feature',
        purpose: 'The purpose of this feature',
        input: 'Required inputs',
        output: 'Expected outputs',
        approach: 'Implementation approach',
        priority: 'medium',
        tags: ['feature', 'important'],
    },
    user_story: {
        name: 'Sample User Story',
        description: 'As a user, I want to...',
        acceptanceCriteria: 'Given... When... Then...',
        classification: 'User Facing',
        priority: 'low',
        risk: 2,
        tags: ['user-story'],
    },
};

export function FieldMappingPreview({
    mappings,
    workItemTypes,
}: FieldMappingPreviewProps) {
    if (mappings.length === 0) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Mapping Preview</CardTitle>
                    <CardDescription>
                        Preview how Ardoq data will be transformed with your field mappings
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Alert>
                        <Info className="h-4 w-4" />
                        <AlertDescription>
                            Add field mappings to see a preview of how data will be transformed.
                        </AlertDescription>
                    </Alert>
                </CardContent>
            </Card>
        );
    }

    const getMappingsForType = (type: 'epic' | 'feature' | 'user_story') => {
        return mappings.filter((m) => m.workItemType === type);
    };

    const transformSampleData = (
        type: 'epic' | 'feature' | 'user_story',
        typeMappings: FieldMapping[]
    ) => {
        const sample = sampleArdoqData[type];
        const transformed: Record<string, any> = {};

        typeMappings.forEach((mapping) => {
            if (mapping.ardoqField && mapping.azureDevOpsField) {
                const value = (sample as any)[mapping.ardoqField];
                if (value !== undefined && value !== null) {
                    // Simple transformation for preview
                    if (Array.isArray(value)) {
                        transformed[mapping.azureDevOpsField] = value.join(', ');
                    } else {
                        transformed[mapping.azureDevOpsField] = value;
                    }
                }
            }
        });

        return transformed;
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>Mapping Preview</CardTitle>
                <CardDescription>
                    Preview how Ardoq data will be transformed with your field mappings
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <Alert>
                    <Info className="h-4 w-4" />
                    <AlertDescription>
                        This preview shows sample data transformation. Actual sync will use real Ardoq component data.
                    </AlertDescription>
                </Alert>

                {(['epic', 'feature', 'user_story'] as const).map((type) => {
                    const typeMappings = getMappingsForType(type);
                    if (typeMappings.length === 0) return null;

                    const transformed = transformSampleData(type, typeMappings);

                    return (
                        <div key={type} className="space-y-2">
                            <div className="flex items-center gap-2">
                                <h4 className="font-semibold capitalize">{type.replace('_', ' ')} Mappings</h4>
                                <Badge variant="outline">{typeMappings.length} mapping{typeMappings.length !== 1 ? 's' : ''}</Badge>
                            </div>
                            <div className="rounded-md border p-3 bg-muted/50">
                                {Object.keys(transformed).length === 0 ? (
                                    <p className="text-sm text-muted-foreground">
                                        No sample data available for mapped fields
                                    </p>
                                ) : (
                                    <div className="space-y-2">
                                        {Object.entries(transformed).map(([field, value]) => (
                                            <div key={field} className="text-sm">
                                                <span className="font-medium text-muted-foreground">{field}:</span>{' '}
                                                <span className="text-foreground">
                                                    {typeof value === 'string' && value.length > 50
                                                        ? `${value.substring(0, 50)}...`
                                                        : String(value)}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </CardContent>
        </Card>
    );
}

