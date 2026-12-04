import { installOwnership, logUnexpected, type OwnershipWindow } from './ownership';
import { features } from './features';
const scope = globalThis as OwnershipWindow;
try { installOwnership(scope, 'early', features); } catch (error) { logUnexpected(scope, error); }
