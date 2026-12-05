import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('.')) throw error;
      return next(`${specifier}.ts`, context);
    }
  },
});

const values = new Map();
globalThis.localStorage = {
  getItem: k => values.get(k) ?? null,
  setItem: (k, v) => values.set(k, v),
  removeItem: k => values.delete(k),
};
globalThis.window = { localStorage: globalThis.localStorage };
globalThis.location = { hostname: '127.0.0.1' };

const { detectMaiActionProposal, MAI_COMMAND_REGISTRY } = await import('../src/mai/maiActionRegistry.ts');

test('MAI command registry matches valid natural-language OS commands', () => {
  const campus = detectMaiActionProposal('Open my university records', { clearanceLevel: 1, isAdmin: false });
  assert.equal(campus?.appId, 'campus');
  assert.equal(campus?.requiresConfirmation, false);
  assert.equal(campus?.status, 'pending');

  const files = detectMaiActionProposal('Find my documents in Fylo', { clearanceLevel: 1, isAdmin: false });
  assert.equal(files?.appId, 'files');

  const mail = detectMaiActionProposal('Show my messages', { clearanceLevel: 1, isAdmin: false });
  assert.equal(mail?.appId, 'mail');

  const jobs = detectMaiActionProposal('Check my work schedule on WORKNET', { clearanceLevel: 1, isAdmin: false });
  assert.equal(jobs?.appId, 'jobs');
});

test('MAI command registry gates restricted workspaces by clearance and admin status', () => {
  const denied = detectMaiActionProposal('Open DGAOS command center', { clearanceLevel: 1, isAdmin: false });
  assert.equal(denied?.status, 'denied');

  const allowedClearance = detectMaiActionProposal('Open DGAOS command center', { clearanceLevel: 2, isAdmin: false });
  assert.equal(allowedClearance?.status, 'pending');
  assert.equal(allowedClearance?.appId, 'dgaos');

  const allowedAdmin = detectMaiActionProposal('Open DGAOS command center', { clearanceLevel: 1, isAdmin: true });
  assert.equal(allowedAdmin?.status, 'pending');
  assert.equal(allowedAdmin?.appId, 'dgaos');
});

test('MAI requires explicit confirmation for consequential actions', () => {
  const transfer = detectMaiActionProposal('Transfer 200 credits to Jeremie', { clearanceLevel: 1, isAdmin: false });
  assert.equal(transfer?.requiresConfirmation, true);
  assert.equal(transfer?.status, 'pending');

  const sendMsg = detectMaiActionProposal('Send an email to Dean Rook', { clearanceLevel: 1, isAdmin: false });
  assert.equal(sendMsg?.requiresConfirmation, true);

  const deleteDoc = detectMaiActionProposal('Delete document my-notes', { clearanceLevel: 1, isAdmin: false });
  assert.equal(deleteDoc?.requiresConfirmation, true);
});

test('MAI ignores plain lore questions without action verbs and never exposes shell commands', () => {
  const loreOnly = detectMaiActionProposal('Tell me about the Seven Color Houses and AETHERCORE', { clearanceLevel: 1, isAdmin: false });
  assert.equal(loreOnly, null);
  assert.ok(MAI_COMMAND_REGISTRY.every(c => !c.appId.includes('shell') && !c.id.includes('exec')));
});
