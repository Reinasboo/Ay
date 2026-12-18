import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  ApiError,
  assertSameOrigin,
  hashPassword,
  isISODate,
  ipHash,
  newClientPassword,
  newShareToken,
  openSession,
  passwordMatches,
  requireSelectionLimit,
  requireText,
  sealSession,
  tokenHash,
} from '../server/runtime.js';

process.env.WORKSPACE_SESSION_SECRET = 'test-secret-with-more-than-thirty-two-bytes';

test('every API route imports and exposes a function handler', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const walk = directory => readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const filename = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(filename) : [filename];
  });
  const routes = walk(path.join(root, 'api')).filter(filename => filename.endsWith('.js'));

  for (const filename of routes) {
    const route = await import(pathToFileURL(filename));
    assert.equal(typeof route.default, 'function', `Missing API handler: ${path.relative(root, filename)}`);
  }
});

test('collection action rewrites dispatch publishing and reopening to their handlers', async () => {
  const envKeys = ['OWNER_USER_ID', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_ANON_KEY', 'APP_ORIGIN'];
  const originalEnv = new Map(envKeys.map(key => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  const ownerId = 'owner-test-id';
  const collectionId = 'b3c58f52-a603-4c8f-a775-57e5fa445904';
  const rpcCalls = [];
  Object.assign(process.env, {
    OWNER_USER_ID: ownerId,
    SUPABASE_URL: 'https://supabase.example',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
    SUPABASE_ANON_KEY: 'test-anon-key',
    APP_ORIGIN: 'https://photos.example',
  });

  globalThis.fetch = async (input, init) => {
    const url = new URL(input);
    if (url.pathname === '/auth/v1/user') {
      return new Response(JSON.stringify({ id: ownerId, email: 'owner@example.test' }), { status: 200 });
    }

    const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/([^/]+)$/)?.[1];
    if (rpc === 'publish_client_collection') {
      rpcCalls.push({ name: rpc, body: JSON.parse(init?.body || '{}') });
      return new Response(JSON.stringify([{
        id: collectionId,
        title: 'Private collection',
        status: 'published',
      }]), { status: 200 });
    }
    if (rpc === 'reopen_client_selections') {
      rpcCalls.push({ name: rpc, body: JSON.parse(init?.body || '{}') });
      return new Response('3', { status: 200 });
    }
    throw new Error(`Unexpected test request: ${url}`);
  };

  const makeResponse = () => ({
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() {},
  });

  try {
    const { default: handler } = await import('../api/owner/collection.js');
    const session = sealSession({
      kind: 'owner',
      userId: ownerId,
      accessToken: 'test-access-token',
      refreshToken: 'test-refresh-token',
      accessExpiresAt: Math.floor(Date.now() / 1000) + 3600,
      exp: Date.now() + 60_000,
    });
    const invoke = async action => {
      const response = makeResponse();
      await handler({
        method: 'POST',
        headers: {
          origin: 'https://photos.example',
          host: 'photos.example',
          'x-forwarded-proto': 'https',
          cookie: `evayoung_owner=${encodeURIComponent(session)}`,
        },
        query: { action },
        body: { id: collectionId },
      }, response);
      return response;
    };

    const published = await invoke('publish');
    assert.equal(published.statusCode, 200);
    assert.equal(published.body.collection.id, collectionId);
    assert.deepEqual(rpcCalls[0], {
      name: 'publish_client_collection',
      body: { p_collection_id: collectionId, p_owner_id: ownerId },
    });

    const reopened = await invoke('reopen-selections');
    assert.equal(reopened.statusCode, 200);
    assert.equal(reopened.body.selectionCount, 3);
    assert.deepEqual(rpcCalls[1], {
      name: 'reopen_client_selections',
      body: { p_collection_id: collectionId, p_owner_id: ownerId },
    });
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of originalEnv) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('collection passwords are salted and checked without storing plaintext', () => {
  const one = hashPassword('a private collection password');
  const two = hashPassword('a private collection password');
  assert.notEqual(one.salt, two.salt);
  assert.notEqual(one.hash, two.hash);
  assert.equal(passwordMatches('a private collection password', one.salt, one.hash), true);
  assert.equal(passwordMatches('incorrect password', one.salt, one.hash), false);
});

test('signed sessions reject tampering, wrong purposes, and expired sessions', () => {
  const session = { kind: 'owner', userId: 'owner-id', exp: Date.now() + 60_000 };
  const signed = sealSession(session);
  const [payload, signature] = signed.split('.');
  const alteredSignature = `${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}`;
  assert.deepEqual(openSession(signed, 'owner'), session);
  assert.equal(openSession(signed, 'client'), null);
  assert.equal(openSession(`${payload}.${alteredSignature}`, 'owner'), null);
  assert.equal(openSession(sealSession({ ...session, exp: Date.now() - 1 }), 'owner'), null);
});

test('same-origin protection rejects cross-origin mutations', () => {
  const sameOrigin = {
    method: 'POST',
    headers: { origin: 'https://photos.example', host: 'photos.example', 'x-forwarded-proto': 'https' },
  };
  assert.doesNotThrow(() => assertSameOrigin(sameOrigin));
  assert.throws(() => assertSameOrigin({
    ...sameOrigin,
    headers: { ...sameOrigin.headers, origin: 'https://attacker.example' },
  }), ApiError);
  assert.throws(() => assertSameOrigin({
    ...sameOrigin,
    headers: { ...sameOrigin.headers, origin: 'https://attacker.example', 'x-forwarded-host': 'attacker.example' },
  }), ApiError, 'forwarded host must not override the request host');
});

test('collection names and selection caps are validated at the API boundary', () => {
  assert.equal(requireText('  Client shoot  ', 'collection name'), 'Client shoot');
  assert.equal(requireSelectionLimit('10'), 10);
  assert.throws(() => requireText('', 'collection name'), ApiError);
  assert.throws(() => requireText('name\nwith newline', 'collection name'), ApiError);
  assert.throws(() => requireSelectionLimit(0), ApiError);
  assert.throws(() => requireSelectionLimit(101), ApiError);
  assert.equal(isISODate('2026-11-20'), true);
  assert.equal(isISODate('2026-02-31'), false);
});

test('collection credentials use URL-safe tokens and hashed IP identifiers', () => {
  assert.match(newShareToken(), /^[A-Za-z0-9_-]{43}$/);
  assert.match(newClientPassword(), /^[A-Za-z0-9!@#$%]{16}$/);
  assert.match(tokenHash('token'), /^[a-f0-9]{64}$/);
  const request = { headers: { 'x-forwarded-for': '203.0.113.8, 10.0.0.2' } };
  assert.match(ipHash(request), /^[a-f0-9]{64}$/);
  assert.notEqual(ipHash(request), '203.0.113.8');
});
