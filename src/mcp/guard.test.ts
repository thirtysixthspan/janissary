import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { guard, type NodeHandler } from './guard.js';

type FakeResponse = { status: number; body: string };
type FakeRequest = IncomingMessage & { auth?: { sourceId: string } };

function request(headers: Record<string, string>, method = 'POST'): FakeRequest {
  return { method, headers: { host: '127.0.0.1:1234', ...headers } } as never;
}

function response(): { fake: FakeResponse; res: ServerResponse } {
  const fake: FakeResponse = { status: 0, body: '' };
  const res = {
    writeHead(status: number) { fake.status = status; },
    end(body?: string) { fake.body = body ?? ''; },
  };
  return { fake, res: res as never };
}

const authorized = { authorization: 'Bearer secret', 'content-type': 'application/json' };

describe('guard', () => {
  it('answers 403 for a present origin the loopback check rejects', async () => {
    const handler = vi.fn(async () => {});
    const { fake, res } = response();

    await guard(handler as NodeHandler, 'secret')(
      request({ ...authorized, origin: 'https://evil.com' }),
      res,
    );

    expect(fake.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it.each([
    ['harness tool call', { method: 'tools/call', params: { name: 'harness', arguments: { action: 'status', runId: 'run-1' } } }],
    ['run resource read', { method: 'resources/read', params: { uri: 'harness://runs/run-1' } }],
  ])('answers 403 for a rejected Host on a scoped %s request', async (_kind, body) => {
    const handler = vi.fn(async () => {});
    const { fake, res } = response();
    const req = Object.assign(
      request({ authorization: 'Bearer scoped-1', 'content-type': 'application/json', host: 'evil.com' }),
      { body: { jsonrpc: '2.0', id: 1, ...body } },
    );
    const scoped = new Map([['build', { token: 'scoped-1', sourceId: 'build' }]]);

    await guard(handler as NodeHandler, 'secret', scoped)(req, res);

    expect(fake.status).toBe(403);
    expect(fake.body).toBe('Forbidden');
    expect(handler).not.toHaveBeenCalled();
    expect(req.auth).toBeUndefined();
  });

  it.each([undefined, 'Bearer wrong'])('answers 401 for a missing or wrong bearer token (%s)', async (authorization) => {
    const handler = vi.fn(async () => {});
    const { fake, res } = response();
    const headers = authorization ? { authorization, 'content-type': 'application/json' } : { 'content-type': 'application/json' };

    await guard(handler as NodeHandler, 'secret')(request(headers), res);

    expect(fake.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it('answers 415 for a non-JSON POST', async () => {
    const handler = vi.fn(async () => {});
    const { fake, res } = response();

    await guard(handler as NodeHandler, 'secret')(
      request({ authorization: 'Bearer secret', 'content-type': 'text/plain' }),
      res,
    );

    expect(fake.status).toBe(415);
    expect(handler).not.toHaveBeenCalled();
  });

  it('lets a valid request reach the handler', async () => {
    const handler = vi.fn(async () => {});
    const { fake, res } = response();

    await guard(handler as NodeHandler, 'secret')(request(authorized), res);

    expect(handler).toHaveBeenCalledOnce();
    expect(fake.status).toBe(0);
  });

  it('accepts a scoped bearer and stamps its launch identity on the request', async () => {
    const handler = vi.fn(async () => {});
    const { fake, res } = response();
    const req = request({ authorization: 'Bearer scoped-1', 'content-type': 'application/json' });
    const scoped = new Map([['build', { token: 'scoped-1', sourceId: 'build' }]]);

    await guard(handler as NodeHandler, 'secret', scoped)(req, res);

    expect(handler).toHaveBeenCalledOnce();
    expect(fake.status).toBe(0);
    expect(req.auth).toMatchObject({ sourceId: 'build' });
  });

  it('leaves a shared-bearer request without a launch identity', async () => {
    const handler = vi.fn(async () => {});
    const { res } = response();
    const req = request(authorized);
    const scoped = new Map([['build', { token: 'scoped-1', sourceId: 'build' }]]);

    await guard(handler as NodeHandler, 'secret', scoped)(req, res);

    expect(handler).toHaveBeenCalledOnce();
    expect(req.auth).toBeUndefined();
  });

  it('refuses an unknown scoped bearer before dispatch', async () => {
    const handler = vi.fn(async () => {});
    const { fake, res } = response();
    const req = request({ authorization: 'Bearer wrong', 'content-type': 'application/json' });
    const scoped = new Map([['build', { token: 'scoped-1', sourceId: 'build' }]]);

    await guard(handler as NodeHandler, 'secret', scoped)(req, res);

    expect(fake.status).toBe(401);
    expect(fake.body).toBe('Unauthorized');
    expect(handler).not.toHaveBeenCalled();
    expect(req.auth).toBeUndefined();
  });

  it('refuses a revoked scoped bearer before dispatch', async () => {
    const handler = vi.fn(async () => {});
    const { res } = response();
    const req = request({ authorization: 'Bearer scoped-1', 'content-type': 'application/json' });
    const scoped = new Map([['build', { token: 'scoped-1', sourceId: 'build' }]]);

    await guard(handler as NodeHandler, 'secret', scoped)(req, res);
    expect(handler).toHaveBeenCalledOnce();

    scoped.delete('build');
    const revoked = response();
    await guard(handler as NodeHandler, 'secret', scoped)(req, revoked.res);

    expect(revoked.fake.status).toBe(401);
    expect(revoked.fake.body).toBe('Unauthorized');
    expect(handler).toHaveBeenCalledOnce();
  });

  it('accepts a remote launch bearer until its spawn is released', async () => {
    const handler = vi.fn(async () => {});
    const req = request({ authorization: 'Bearer remote-scope', 'content-type': 'application/json' });
    const scoped = new Map([['r1', { token: 'remote-scope', sourceId: 'r1' }]]);
    const { res } = response();

    await guard(handler as NodeHandler, 'secret', scoped)(req, res);
    expect(req.auth).toMatchObject({ sourceId: 'r1' });

    scoped.delete('r1');
    const revoked = response();
    await guard(handler as NodeHandler, 'secret', scoped)(req, revoked.res);

    expect(revoked.fake.status).toBe(401);
    expect(revoked.fake.body).toBe('Unauthorized');
    expect(handler).toHaveBeenCalledOnce();
  });
});
