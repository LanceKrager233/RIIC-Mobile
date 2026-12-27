// node tests/endfield-transfer.cjs [--web-root path-to-RIIC-Web]
// Exercise the actual phone import code and its paired Web model entirely in memory.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { test } = require('node:test');
const { parseArgs } = require('node:util');
const { compileFunction } = require('node:vm');

function loadModels() {
  const { values } = parseArgs({ options: { 'web-root': { type: 'string' } } });
  const project = path.resolve(__dirname, '..');
  const given = values['web-root'] ?? process.env.RIIC_WEB_ROOT;
  assert(given === undefined || given.trim(), 'The paired Web checkout path cannot be empty');
  const candidates = given === undefined ? [path.resolve(project, '../..'), path.resolve(project, '../RIIC-Web')] : [path.resolve(given)];
  const web = candidates.find(dir => fs.existsSync(path.join(dir, 'apps/endfield/src/result-cache.ts')));
  assert(web, 'Provide --web-root or RIIC_WEB_ROOT for the paired RIIC-Web checkout');
  const requireWeb = createRequire(path.join(web, 'package.json'));
  // Resolve all workspace aliases against the chosen checkout, even if a different
  // version of the Web packages is installed in a parent of the Android repository.
  const { outputFiles } = requireWeb('esbuild').buildSync({
    absWorkingDir: web, bundle: true, platform: 'node', format: 'cjs', write: false,
    alias: {
      '@ef': './apps/endfield/src',
      '@riic/endfield-data': './packages/endfield-data',
      '@riic/endfield-skland': './packages/endfield-skland',
      '@riic/endfield-solver': './packages/endfield-solver'
    },
    stdin: { resolveDir: project, contents: [
      'export * from "./endfield/backup-data.ts";',
      'export { skillTiersOf } from "@riic/endfield-data";',
      'export { reconcileSkillNodes, requiredElite, toggleSkillNode } from "@riic/endfield-skland/skill-nodes";',
      'export { catalog, DEFAULT_OPTIONS, manualTemplate, parseWorkspace, prepare } from "@riic/endfield-solver/model.mjs";',
      'export { MAX_ELITE, MFG_LAYOUTS } from "@riic/endfield-solver/upstream/config.mjs";'
    ].join('\n') }
  });
  assert.equal(outputFiles.length, 1);
  const bundle = { exports: {} };
  compileFunction(outputFiles[0].text, ['module', 'exports'], { filename: 'endfield-models.cjs' })(bundle, bundle.exports);
  return bundle.exports;
}

const {
  assignmentCount, describeChange, maxLength, portable, projectImport, readTransfer,
  catalog, DEFAULT_OPTIONS, manualTemplate, parseWorkspace, prepare, MAX_ELITE, MFG_LAYOUTS,
  skillTiersOf, reconcileSkillNodes, requiredElite, toggleSkillNode
} = loadModels();
const roster = catalog.map(({ name }) => ({ name, elite: MAX_ELITE }));
assert(roster.length >= 3, 'The paired roster must allow distinct local, shared and incoming operators');
const read = data => readTransfer(JSON.stringify(data));
const setup = (operators, options = DEFAULT_OPTIONS) => ({ version: 1, operators, options });

test('add, merge and restore honor their previews and keep the local account and synced roster', () => {
  const [shared, local, extra] = roster;
  const trained = { ...shared, elite: 0, latestSpaceshipSkillNodes: [] };
  const draft = manualTemplate(DEFAULT_OPTIONS);
  draft[0].a = [local.name];
  const before = { ...setup([shared, local]), manual: draft,
    rosterSource: 'local-fixture', sklandRoster: [local] };
  const options = { ...DEFAULT_OPTIONS, assist: !DEFAULT_OPTIONS.assist,
    priority: [...DEFAULT_OPTIONS.priority].reverse(), cluePriority: [...DEFAULT_OPTIONS.cluePriority].reverse() };
  const manual = manualTemplate(options);
  manual[0].b = [extra.name];
  const config = { ...setup([trained, extra], options), manual };
  const foreign = { ...config, rosterSource: 'other-fixture', sklandRoster: [extra] };
  const imported = read({ raw: '\uFEFF' + JSON.stringify(foreign) });
  assert.deepEqual(imported, { operators: config.operators, config });
  assert.deepEqual(imported, read(foreign));
  assert.deepEqual(projectImport(setup([]), imported, 'restore'), config);
  const original = structuredClone({ before, imported });
  for (const [mode, operators, updated, removed] of [
    ['add', [shared, local, extra], [], []],
    ['merge', [trained, local, extra], [trained], []],
    ['restore', [trained, extra], [trained], [local]]
  ]) {
    const next = projectImport(before, imported, mode);
    const restore = mode === 'restore';
    const expected = restore ? config : { ...setup(operators), manual: draft };
    assert.deepEqual(next, { ...before, ...expected });
    assert.deepEqual(portable(next), expected);
    assert.deepEqual(read(portable(next)).config, expected);
    assert.deepEqual(describeChange(before, next), {
      added: [extra], updated, removed, schedule: restore, options: restore, changed: true
    });
    assert.equal(describeChange(next, projectImport(next, imported, mode)).changed, false);
    assert.deepEqual({ before, imported }, original);
  }
  const noDraft = projectImport(before, read(setup([])), 'restore');
  assert.deepEqual(portable(noDraft), setup([]));
  assert(!Object.hasOwn(noDraft, 'manual'));
  // Explicitly locked nodes differ from omitted nodes, even at the same Elite level.
  const unskilled = { ...shared, latestSpaceshipSkillNodes: [] };
  const bare = read({ operators: [unskilled] });
  assert.deepEqual(projectImport(before, bare, 'add'), before);
  assert.deepEqual(describeChange(before, projectImport(before, bare, 'merge')).updated, [unskilled]);
  assert.throws(() => projectImport(before, read({ operators: [extra] }), 'restore'), { message: 'format' });
});

test('official roster editor skill choices survive export, import and solver preparation', t => {
  const choices = new Set();
  for (const { name } of roster) {
    const tiers = skillTiersOf(name);
    assert(tiers.length > 0, 'Missing skill tiers for ' + name);
    const ids = [...tiers].sort((a, b) => b.level - a.level).map(skill => skill.nodeId);
    for (let elite = 0; elite <= MAX_ELITE; elite++) {
      const current = reconcileSkillNodes(tiers, ids, elite);
      const choicesAtLevel = [[], current, ...ids.flatMap(id =>
        [toggleSkillNode(tiers, [], id), toggleSkillNode(tiers, current, id)])];
      for (const nodes of choicesAtLevel) {
        const operator = { name, elite: requiredElite(tiers, nodes, elite), latestSpaceshipSkillNodes: nodes };
        const serialized = JSON.stringify(operator);
        if (choices.has(serialized)) continue;
        const operators = [operator];
        const imported = read({ operators });
        assert.deepEqual(imported, { operators });
        assert.deepEqual(read(portable(setup(operators))).config, setup(operators));
        const effective = prepare(setup(imported.operators)).ops[0].skills.map(skill => skill.nodeId);
        assert.deepEqual(effective.sort(), [...nodes].sort(), serialized);
        choices.add(serialized);
      }
    }
  }
  assert(choices.size > 0);
  t.diagnostic(roster.length + ' operators, ' + choices.size + ' distinct training states');
});

// Get capacity limits from the paired model. Invalid combinations cannot be
// silently dropped by a blanket catch around the round-trip assertions.
function* facilityOptions() {
  const defaultsFor = levels => parseWorkspace(JSON.stringify(setup([], { levels }))).options;
  for (let center = 1; center <= DEFAULT_OPTIONS.levels.center; center++) {
    const max = defaultsFor({ center }).levels;
    for (let mfg1 = 1; mfg1 <= max.mfg1; mfg1++)
      for (let mfg2 = 1; mfg2 <= max.mfg2; mfg2++)
        for (let guest = 0; guest <= max.guest; guest++)
          for (let grow = 0; grow <= max.grow; grow++) {
            const levels = { center, mfg1, mfg2, guest, grow };
            const full = defaultsFor(levels).grow;
            const empty = Object.fromEntries(Object.keys(full).map(key => [key, 0]));
            for (const mfg of Object.keys(MFG_LAYOUTS)) {
              for (const plots of grow ? [empty, full] : [empty]) yield { ...DEFAULT_OPTIONS, levels, mfg, grow: plots };
            }
          }
  }
}

test('facility levels, layouts, manual shift hours, crew and empty slots round-trip exactly', t => {
  let count = 0;
  const rooms = new Set();
  for (const options of facilityOptions()) {
    let used = 0;
    const manual = manualTemplate(options);
    for (const room of manual) {
      rooms.add(room.key);
      room.hour = count % 23 + 1;
      room.a = Array.from({ length: room.slots }, (_, i) => i % 2 ? '' : roster[used++].name);
      room.b = [roster[used++].name];
    }
    const workspace = { ...setup(roster.slice(0, used), options), manual };
    const transfer = read(portable(workspace));
    assert.deepEqual(transfer.config, workspace);
    assert.deepEqual(projectImport(setup([]), transfer, 'restore'), workspace);
    assert.equal(assignmentCount(transfer.config), used);
    count++;
  }
  assert(count > 0);
  assert.deepEqual(rooms, new Set(manualTemplate(DEFAULT_OPTIONS).map(room => room.key)));
  t.diagnostic(count + ' facility configurations, ' + rooms.size + ' rooms');
});

test('invalid, incomplete and lossy files cannot be applied', t => {
  const first = roster.find(op => skillTiersOf(op.name).some(skill => skill.unlock > 0));
  assert(first, 'Need an operator with a promotion requirement');
  const other = roster.find(op => op.name !== first.name);
  const tier = skillTiersOf(first.name).find(skill => skill.unlock > 0);
  assert(tier, 'Need a skill with a nonzero promotion requirement');
  const node = (id, elite = MAX_ELITE) => ({ ...first, elite, latestSpaceshipSkillNodes: [id] });
  const manual = manualTemplate(DEFAULT_OPTIONS);
  const incomplete = structuredClone(manual);
  delete incomplete[0].slots;
  const duplicated = structuredClone(manual);
  duplicated[0].a = duplicated[0].b = [first.name];
  const options = { ...DEFAULT_OPTIONS };
  delete options.time;
  const invalid = [
    ['', 'size'], ['x'.repeat(maxLength + 1), 'size'], ['{', 'json'],
    [{ operators: [] }, 'empty'], [{ operators: [{ name: first.name }] }, 'format'],
    [{ version: 2, operators: [first], options: DEFAULT_OPTIONS }, 'format'],
    [{ version: 1, operators: [first] }, 'format'],
    [{ operators: [first, first] }, 'format'], [{ operators: [first], result: {} }, 'result'],
    [{ operators: [{ ...first, futureTraining: true }] }, 'loss'],
    [{ operators: [{ ...first, latestSpaceshipSkillNodes: [tier.nodeId, tier.nodeId] }] }, 'loss'],
    [{ operators: [node('spaceship_skill_unknown_1_1')] }, 'skills'],
    [setup([node(skillTiersOf(other.name)[0].nodeId)]), 'skills'],
    [{ operators: [node(tier.nodeId, tier.unlock - 1)] }, 'skills'],
    [setup([], {}), 'loss'], [setup([first], options), 'loss'],
    [{ ...setup([first]), manual: incomplete }, 'loss'],
    [{ ...setup([first]), manual: duplicated }, 'format'],
    [{ ...setup([first]), futureField: true }, 'loss']
  ];
  for (const [data, message] of invalid) {
    assert.throws(() => typeof data === 'string' ? readTransfer(data) : read(data), { message });
  }
  assert(invalid.length > 0);
  t.diagnostic(invalid.length + ' rejected files');
});
