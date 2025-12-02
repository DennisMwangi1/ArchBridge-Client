import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, AlertCircle, Undo2, Package, Layers, FileText } from 'lucide-react';
import { useUndoSyncItems } from '@/hooks/useAzureDevOps';
import { useToast } from '@/hooks/use-toast';
import type { SyncHistoryItem } from '@/types/sync-history';
import { cn } from '@/lib/utils';

interface UndoItemsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
  syncHistoryId: string;
  items: SyncHistoryItem[];
  onSuccess?: () => void;
}

const itemTypeIcons: Record<string, React.ReactNode> = {
  epic: <Layers className="h-4 w-4" />,
  feature: <Package className="h-4 w-4" />,
  user_story: <FileText className="h-4 w-4" />,
};

export function UndoItemsModal({
  open,
  onOpenChange,
  projectName,
  syncHistoryId,
  items,
  onSuccess,
}: UndoItemsModalProps) {
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const { toast } = useToast();
  const undoMutation = useUndoSyncItems();

  // Filter items to only show created items (can't undo failed items)
  const undoableItems = items.filter((item) => item.status === 'created' && item.azure_devops_id);

  // Reset selection when modal opens/closes
  useEffect(() => {
    if (open) {
      setSelectedItems(new Set());
    }
  }, [open]);

  const handleToggleItem = (itemId: string) => {
    setSelectedItems((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedItems.size === undoableItems.length) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(undoableItems.map((item) => item.id)));
    }
  };

  const handleSelectByType = (type: string) => {
    const typeItems = undoableItems.filter((item) => item.item_type === type);
    const typeIds = new Set(typeItems.map((item) => item.id));
    const allSelected = typeItems.every((item) => selectedItems.has(item.id));

    setSelectedItems((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        typeIds.forEach((id) => next.delete(id));
      } else {
        typeIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleUndo = async () => {
    if (selectedItems.size === 0) {
      toast({
        title: 'No Items Selected',
        description: 'Please select at least one item to undo.',
        variant: 'destructive',
      });
      return;
    }

    try {
      await undoMutation.mutateAsync({
        projectName,
        request: {
          syncHistoryId,
          itemIds: Array.from(selectedItems),
        },
      });

      toast({
        title: 'Items Undone',
        description: `Successfully deleted ${selectedItems.size} work item(s) from Azure DevOps.`,
      });

      onSuccess?.();
      onOpenChange(false);
    } catch (error) {
      toast({
        title: 'Undo Failed',
        description: error instanceof Error ? error.message : 'Failed to undo items',
        variant: 'destructive',
      });
    }
  };

  // Group items by type
  const itemsByType = undoableItems.reduce((acc, item) => {
    if (!acc[item.item_type]) {
      acc[item.item_type] = [];
    }
    acc[item.item_type].push(item);
    return acc;
  }, {} as Record<string, SyncHistoryItem[]>);

  const selectedCount = selectedItems.size;
  const totalCount = undoableItems.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Undo2 className="h-5 w-5" />
            Undo Sync Items
          </DialogTitle>
          <DialogDescription>
            Select work items to delete from Azure DevOps. Only successfully created items can be undone.
          </DialogDescription>
        </DialogHeader>

        {undoableItems.length === 0 ? (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              No items can be undone. Only successfully created items with Azure DevOps IDs can be deleted.
            </AlertDescription>
          </Alert>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto space-y-4">
              {/* Selection Controls */}
              <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={selectedCount === totalCount && totalCount > 0}
                    onCheckedChange={handleSelectAll}
                  />
                  <span className="text-sm font-medium">
                    Select All ({selectedCount}/{totalCount})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {Object.entries(itemsByType).map(([type, typeItems]) => (
                    <Button
                      key={type}
                      variant="outline"
                      size="sm"
                      onClick={() => handleSelectByType(type)}
                      className="h-7"
                    >
                      {itemTypeIcons[type]}
                      <span className="ml-1 capitalize">{type.replace('_', ' ')}</span>
                      <span className="ml-1 text-xs">
                        ({typeItems.filter((item) => selectedItems.has(item.id)).length}/{typeItems.length})
                      </span>
                    </Button>
                  ))}
                </div>
              </div>

              {/* Items List */}
              <div className="space-y-2">
                {Object.entries(itemsByType).map(([type, typeItems]) => (
                  <div key={type} className="space-y-2">
                    <div className="flex items-center gap-2 p-2 bg-muted/50 rounded">
                      {itemTypeIcons[type]}
                      <span className="font-semibold capitalize text-sm">
                        {type.replace('_', ' ')} ({typeItems.length})
                      </span>
                    </div>
                    <div className="space-y-1 pl-4">
                      {typeItems.map((item) => (
                        <div
                          key={item.id}
                          className={cn(
                            'flex items-center gap-3 p-2 rounded hover:bg-muted/50 cursor-pointer',
                            selectedItems.has(item.id) && 'bg-primary/10'
                          )}
                          onClick={() => handleToggleItem(item.id)}
                        >
                          <Checkbox
                            checked={selectedItems.has(item.id)}
                            onCheckedChange={() => handleToggleItem(item.id)}
                            onClick={(e) => e.stopPropagation()}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-sm truncate">{item.item_name}</div>
                            {item.azure_devops_id && (
                              <div className="text-xs text-muted-foreground">
                                Azure DevOps ID: {item.azure_devops_id}
                              </div>
                            )}
                          </div>
                          {item.azure_devops_url && (
                            <a
                              href={item.azure_devops_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-xs text-primary hover:underline"
                            >
                              View
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {undoMutation.isError && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  {undoMutation.error instanceof Error
                    ? undoMutation.error.message
                    : 'Failed to undo items'}
                </AlertDescription>
              </Alert>
            )}
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={undoMutation.isPending}>
            Cancel
          </Button>
          <Button
            onClick={handleUndo}
            disabled={selectedCount === 0 || undoMutation.isPending || undoableItems.length === 0}
          >
            {undoMutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Undoing...
              </>
            ) : (
              <>
                <Undo2 className="mr-2 h-4 w-4" />
                Undo {selectedCount > 0 ? `${selectedCount} ` : ''}Item{selectedCount !== 1 ? 's' : ''}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

