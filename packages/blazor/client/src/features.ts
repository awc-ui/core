import { catalogStartupFeature } from "./catalog-startup";
import { textFieldDraftRecoveryFeature } from './draft-storage';
import { libraryStartupWatchdogFeature } from './early-watchdog';
import { textFieldDraftFeature } from './draft-capture';
import { textFieldReadinessFeature } from './readiness';
import { submitFlushFeature } from './submit-flush';
import type { OwnershipFeature } from './ownership';

/** Features shared by the early ownership script and the interactive initializer. */
export const features: readonly OwnershipFeature[] = [
  textFieldDraftFeature,
  catalogStartupFeature,
  textFieldDraftRecoveryFeature,
  submitFlushFeature,
  textFieldReadinessFeature,
  libraryStartupWatchdogFeature,
];
