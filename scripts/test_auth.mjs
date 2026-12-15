import fetch from 'node-fetch';

async function test() {
  // Register first user (becomes first/legacy holder)
  const r1 = await fetch('http://localhost:3000/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Joao Silva', pin: '1234' })
  });
  const j1 = await r1.json();
  console.log('=== User 1 (first/legacy) ===');
  console.log('ok:', j1.ok, 'name:', j1.user.name, 'token:', j1.token ? 'yes' : 'no', 'inherited:', j1.inheritedLegacy);

  // Register second user
  const r2 = await fetch('http://localhost:3000/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Maria Oliveira', pin: '5678' })
  });
  const j2 = await r2.json();
  console.log('=== User 2 ===');
  console.log('ok:', j2.ok, 'name:', j2.user.name, 'token:', j2.token ? 'yes' : 'no', 'inherited:', j2.inheritedLegacy);

  // Login as user 1
  const r1l = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Joao Silva', pin: '1234' })
  });
  const j1l = await r1l.json();
  console.log('=== Login User 1 ===');
  console.log('ok:', j1l.ok, 'name:', j1l.user.name, 'token:', j1l.token ? 'yes' : 'no');

  // Login as user 2
  const r2l = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Maria Oliveira', pin: '5678' })
  });
  const j2l = await r2l.json();
  console.log('=== Login User 2 ===');
  console.log('ok:', j2l.ok, 'name:', j2l.user.name, 'token:', j2l.token ? 'yes' : 'no');

  // Get state for user 1 (should have legacy studies/memory/chats/plan from first-user inheritance)
  const s1 = await fetch('http://localhost:3000/api/state', {
    headers: { 'x-session-token': j1l.token }
  });
  const si = await s1.json();
  console.log('=== State User 1 ===');
  console.log('studies:', si.studies.length, 'memory userNotes:', si.memory.userNotes.length, 'chats:', Object.keys(si.chats).length, 'plan:', si.plan ? 'has plan' : 'null');

  // Get state for user 2 (should have empty/default)
  const s2 = await fetch('http://localhost:3000/api/state', {
    headers: { 'x-session-token': j2l.token }
  });
  const si2 = await s2.json();
  console.log('=== State User 2 ===');
  console.log('studies:', si2.studies.length, 'memory userNotes:', si2.memory.userNotes.length, 'chats:', Object.keys(si2.chats).length, 'plan:', si2.plan ? 'has plan' : 'null');

  // Test that memories are separate: add a note to user 1
  const n1 = await fetch('http://localhost:3000/api/memory/note', {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'x-session-token': j1l.token
    },
    body: JSON.stringify({ reference: 'Joao 1:1', thought: 'Primeira nota de Joao', category: 'pensamento' })
  });
  const n1j = await n1.json();
  console.log('=== Note added User 1 ===');
  console.log('ok:', n1j.ok);

  // Check user 2 has no notes
  const s2n = await fetch('http://localhost:3000/api/state', {
    headers: { 'x-session-token': j2l.token }
  });
  const s2nj = await s2n.json();
  console.log('=== User 2 notes after User 1 added one ===');
  console.log('userNotes:', s2nj.memory.userNotes.length);

  console.log('\n✅ Testes de acesso múltiplo concluídos!');
}

test().catch(e => console.error('Erro:', e));
