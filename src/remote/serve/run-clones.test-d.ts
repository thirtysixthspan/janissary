import type { RemoteRunClones } from './run-clones.js';

type CreateResult = Awaited<ReturnType<RemoteRunClones['create']>>;
type ReleaseResult = Awaited<ReturnType<RemoteRunClones['release']>>;

const created: CreateResult = { dir: '/srv/ws/run1' };
const refused: CreateResult = { error: 'clone refused' };
const released: ReleaseResult = {};
void created;
void refused;
void released;

const mixed = { dir: '/srv/ws/run1', error: 'clone refused' };
// @ts-expect-error A failed create cannot publish a directory.
const mixedCreate: CreateResult = mixed;
// @ts-expect-error A failed release cannot return a directory.
const mixedRelease: ReleaseResult = mixed;
void mixedCreate;
void mixedRelease;
