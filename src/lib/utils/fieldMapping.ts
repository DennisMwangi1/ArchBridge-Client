import type { FieldMappingConfig } from "@/types/field-mapping";

/**
 * Export field mapping configuration to JSON file
 */
export function exportFieldMappingConfig(config: FieldMappingConfig): void {
  const dataStr = JSON.stringify(config, null, 2);
  const dataBlob = new Blob([dataStr], { type: "application/json" });
  const url = URL.createObjectURL(dataBlob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `field-mapping-${config.name
    .replace(/[^a-z0-9]/gi, "-")
    .toLowerCase()}-${Date.now()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Import field mapping configuration from JSON file
 */
export function importFieldMappingConfig(
  file: File
): Promise<Omit<FieldMappingConfig, "id" | "createdAt" | "updatedAt">> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const config = JSON.parse(content) as FieldMappingConfig;

        // Validate structure
        if (
          !config.name ||
          !config.projectId ||
          !Array.isArray(config.mappings)
        ) {
          reject(new Error("Invalid field mapping configuration format"));
          return;
        }

        // Remove fields that should be regenerated
        const { id, createdAt, updatedAt, ...configData } = config;
        resolve(configData);
      } catch (error) {
        reject(
          new Error(
            "Failed to parse JSON file: " +
              (error instanceof Error ? error.message : "Unknown error")
          )
        );
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsText(file);
  });
}

/**
 * Validate field mapping configuration structure
 */
export function validateFieldMappingConfig(config: any): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!config) {
    errors.push("Configuration is required");
    return { valid: false, errors };
  }

  if (
    !config.name ||
    typeof config.name !== "string" ||
    config.name.trim() === ""
  ) {
    errors.push("Configuration name is required");
  }

  if (!config.projectId || typeof config.projectId !== "string") {
    errors.push("Project ID is required");
  }

  if (!Array.isArray(config.mappings)) {
    errors.push("Mappings must be an array");
  } else {
    config.mappings.forEach((mapping: any, index: number) => {
      if (!mapping.ardoqField || typeof mapping.ardoqField !== "string") {
        errors.push(`Mapping ${index + 1}: Ardoq field is required`);
      }
      if (
        !mapping.azureDevOpsField ||
        typeof mapping.azureDevOpsField !== "string"
      ) {
        errors.push(`Mapping ${index + 1}: Azure DevOps field is required`);
      }
      if (
        !mapping.workItemType ||
        !["epic", "feature", "user_story"].includes(mapping.workItemType)
      ) {
        errors.push(
          `Mapping ${
            index + 1
          }: Valid work item type is required (epic, feature, or user_story)`
        );
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Clone field mapping configuration
 */
export function cloneFieldMappingConfig(
  config: FieldMappingConfig,
  newProjectId: string,
  newProjectName?: string,
  newName?: string
): Omit<FieldMappingConfig, "id" | "createdAt" | "updatedAt"> {
  return {
    name: newName || `${config.name} (Copy)`,
    description: config.description,
    projectId: newProjectId,
    projectName: newProjectName,
    processTemplateName: config.processTemplateName,
    mappings: config.mappings.map((m) => ({
      ardoqField: m.ardoqField,
      azureDevOpsField: m.azureDevOpsField,
      workItemType: m.workItemType,
      transform: m.transform,
    })),
    isDefault: false, // Cloned configs should not be default by default
  };
}
