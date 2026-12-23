export enum WorkflowTrigger {
  AssetCreate = 'AssetCreate',
  AssetMetadataExtraction = 'AssetMetadataExtraction',
  AssetOcrExtraction = 'AssetOcrExtraction',
  AssetTagged = 'AssetTagged',
}

type ConfigValue = string | number | boolean | null | ConfigValue[] | { [key: string]: ConfigValue };

export type WorkflowStepConfig = {
  [key: string]: ConfigValue;
};
