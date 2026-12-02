import { withVercelProtectionBypass } from './utils';

globalThis.fetch = withVercelProtectionBypass(globalThis.fetch);
