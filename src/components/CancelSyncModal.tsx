import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertTriangle } from 'lucide-react';

interface CancelSyncModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm: () => void;
    isCancelling?: boolean;
    projectName?: string;
}

export function CancelSyncModal({
    open,
    onOpenChange,
    onConfirm,
    isCancelling = false,
    projectName,
}: CancelSyncModalProps) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Cancel Sync Job</DialogTitle>
                    <DialogDescription>
                        Are you sure you want to cancel this sync job?
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                    <Alert variant="destructive">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertDescription>
                            <strong>Warning:</strong> Once a sync job is cancelled, it cannot be resumed.
                            The sync will stop immediately.
                        </AlertDescription>
                    </Alert>
                    {projectName && (
                        <p className="text-sm text-muted-foreground">
                            Project: <span className="font-medium">{projectName}</span>
                        </p>
                    )}
                </div>
                <DialogFooter>
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={isCancelling}
                    >
                        Keep Running
                    </Button>
                    <Button
                        variant="destructive"
                        onClick={onConfirm}
                        disabled={isCancelling}
                    >
                        {isCancelling ? 'Cancelling...' : 'Cancel Sync'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

