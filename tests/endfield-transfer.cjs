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
      'export { needsReview, vacatedSlots } from "./endfield/sync-review.ts";',
      'export { buildSklandSyncReport } from "@ef/skland-sync-report";',
      'export { checkArchive } from "./endfield/archive-check.ts";',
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
  needsReview, vacatedSlots, buildSklandSyncReport, assignmentCount, checkArchive, describeChange, emptySetup, maxLength, portable, projectImport, readTransfer, retained, unsupportedSkills,
  catalog, DEFAULT_OPTIONS, manualTemplate, parseWorkspace, prepare, MAX_ELITE, MFG_LAYOUTS,
  skillTiersOf, reconcileSkillNodes, requiredElite, toggleSkillNode
} = loadModels();
const roster = catalog.map(({ name }) => ({ name, elite: MAX_ELITE }));
assert(roster.length >= 3, 'The paired roster must allow distinct local, shared and incoming operators');
const read = data => readTransfer(JSON.stringify(data));
const setup = (operators, options = DEFAULT_OPTIONS) => ({ version: 1, operators, options });

test('v1 backups from before clue priorities preserve every roster, facility and shift field', () => {
  // The paired Web exports from 5a2d916c, 8b526488 and 358e2cae share this
  // shape. d5f614b6 added options.cluePriority without changing version 1.
  const old = {
    version: 1, rosterSource: 'fixture-only-no-user',
    operators: ['佩丽卡', '陈千语', '狼卫', '弧光', '余烬', '赛希'].map((name, i) => ({ name, elite: i % 5 })),
    options: {
      mfg: '1干员1武器', levels: { center: 5, mfg1: 3, mfg2: 3, grow: 3, guest: 3 },
      grow: { 晶植: 9, 菌类: 0, 矿物: 0 }, priority: ['线索', '干员经验', '武器经验', '培养'],
      assist: false, budget: 200000, time: 5000
    },
    manual: [
      { key: '中枢', slots: 3, hour: 15, a: ['', '佩丽卡'], b: ['陈千语'] },
      { key: '会客室', slots: 3, hour: 7, a: ['狼卫'], b: [] },
      ...['制造舱1', '制造舱2', '培养舱'].map(key => ({ key, slots: 3, hour: 12, a: [], b: [] }))
    ]
  };
  const current = { ...old, options: { ...old.options, cluePriority: DEFAULT_OPTIONS.cluePriority } };
  assert.deepEqual(parseWorkspace(JSON.stringify(old)), current);
  for (const archive of [old, current]) {
    for (const file of [archive, { raw: JSON.stringify(archive) }]) {
      const imported = read(file);
      assert.deepEqual(imported.config, portable(current));
      assert.deepEqual(projectImport(setup([]), imported, 'restore'), portable(current));
    }
  }
  for (const key of Object.keys(old.options)) {
    const incomplete = structuredClone(old);
    delete incomplete.options[key];
    assert.throws(() => read(incomplete), { message: 'loss' }, key);
  }
  for (const cluePriority of [null, [], ['1', '1']]) {
    assert.throws(() => read({ ...old, options: { ...old.options, cluePriority } }));
  }
});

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

test('only the order of skill node IDs is insignificant in archive comparisons', () => {
  const operator = roster.find(op => {
    const tiers = skillTiersOf(op.name);
    return reconcileSkillNodes(tiers, tiers.map(s => s.nodeId), op.elite).length > 1;
  });
  assert(operator, 'Expected multiple skill slots');
  const tiers = skillTiersOf(operator.name);
  const ids = reconcileSkillNodes(tiers, tiers.map(s => s.nodeId), operator.elite);
  const trained = nodes => ({ ...operator, latestSpaceshipSkillNodes: nodes });
  const reordered = [...ids].reverse();
  const before = setup([trained(ids)]);
  const after = setup([trained(reordered)]);
  const synced = { ...after, rosterSource: 'local-fixture', sklandRoster: after.operators };
  assert.deepEqual(prepare(after).ops, prepare(before).ops);
  assert.equal(checkArchive(JSON.stringify(synced)), undefined);
  assert.deepEqual(read(synced), read(before));
  assert.deepEqual(read({ operators: after.operators }), { operators: before.operators });
  assert.deepEqual(after.operators[0].latestSpaceshipSkillNodes, [...ids].reverse());
  const duplicate = [ids[0], ids[0], ids[1]];
  assert(!retained(trained(duplicate), trained([ids[0], ids[1], ids[1]])));
  assert(!retained(trained(duplicate), trained(ids.slice(0, 2))));
  assert(checkArchive(JSON.stringify(setup([trained(duplicate)]))));
  assert.throws(() => read({ operators: [trained(duplicate)] }), { message: 'loss' });
  for (const key of ['a', 'b', 'operators', 'priority', 'cluePriority']) {
    assert(!retained({ [key]: ids }, { [key]: reordered }), key);
  }
});

test('full manual shifts match by facility key without dropping slots or unsupported fields', () => {
  const manual = manualTemplate(DEFAULT_OPTIONS);
  assert(manual.length > 1);
  manual[0].hour = 5;
  manual[0].a = ['', roster[0].name];
  manual[1].b = [roster[1].name];
  const canonical = { ...setup(roster.slice(0, 2)), manual };
  const reversed = { ...canonical, manual: [...manual].reverse() };
  assert.deepEqual(parseWorkspace(JSON.stringify(reversed)), canonical);
  assert.equal(checkArchive(JSON.stringify(reversed)), undefined);
  for (const file of [reversed, { raw: JSON.stringify(reversed) }]) {
    const imported = read(file);
    assert.deepEqual(projectImport(setup([]), imported, 'restore'), canonical);
    assert.equal(assignmentCount(imported.config), 2);
  }
  for (const alter of [
    rows => rows.pop(),
    rows => { rows[0].key = 'future-facility'; },
    rows => { rows[0] = rows[1]; },
    rows => { rows[0].extra = true; },
    rows => { delete rows[0].slots; },
    rows => { rows[0].slots++; }
  ]) {
    const changed = structuredClone(reversed);
    alter(changed.manual);
    assert.throws(() => read(changed), /^(Error: )?(format|loss)$/);
  }
});

test('backup distinguishes an empty fallback and warns about unimportable skills without normalizing them', () => {
  assert(emptySetup(setup([])));
  assert(!emptySetup({ ...setup([]), manual: manualTemplate(DEFAULT_OPTIONS) }));
  assert(!emptySetup(setup([], { ...DEFAULT_OPTIONS, assist: !DEFAULT_OPTIONS.assist })));
  const op = { ...roster[0], latestSpaceshipSkillNodes: ['spaceship_skill_future_1_1'] };
  const current = setup([op]);
  assert.deepEqual(parseWorkspace(JSON.stringify(current)), current);
  assert(unsupportedSkills(current.operators));
  assert.deepEqual(portable(current), current);
  assert.throws(() => read(portable(current)), { message: 'skills' });
  assert(!unsupportedSkills(roster));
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

test('Skland review preserves local edits while allowing unmodified progress and first sync', () => {
  const source = "character-one";
  const current = { ...setup(roster.slice(0, 2)), rosterSource: source, sklandRoster: roster.slice(0, 2) };
  const next = { ...current, operators: current.operators.map(op => ({...op, elite: 2})) };
  const shouldReview = (before, after, blocked = null) => {
    const status = { count: after.operators.length, blocked, partial: false, facilitiesApplied: true, unsupported: [], excluded: [] };
    const report = buildSklandSyncReport(before, after, status, after.rosterSource);
    return needsReview(before, after, report);
  };
  assert(!shouldReview(setup([]), next));
  assert(shouldReview(setup(roster.slice(0, 2)), next));
  const localRemoval = { ...current, operators: current.operators.slice(1) };
  assert(shouldReview(localRemoval, current));
  assert(!shouldReview({ ...localRemoval, sklandRoster: localRemoval.operators }, current));
  const tiers = skillTiersOf(roster[0].name);
  const first = tiers.find(skill => skill.nodeId.endsWith("_1_1")).nodeId;
  const second = tiers.find(skill => skill.nodeId.endsWith("_1_2")).nodeId;
  const withSkills = nodes => {
    const operators = [{...roster[0], latestSpaceshipSkillNodes: nodes}];
    return { ...current, operators, sklandRoster: operators };
  };
  assert(!shouldReview(withSkills([first]), withSkills([second])), "Rank upgrades retain the earlier node");
  assert(shouldReview(withSkills([second]), withSkills([first])));
  assert(shouldReview(withSkills([first]), withSkills([])));
  assert(!shouldReview({ ...next, sklandRoster: next.operators }, current));
  assert(shouldReview(current, next), "A lower Elite level requires a review");
  assert(shouldReview(next, current), "Local Elite changes must be reviewed");
  assert(shouldReview(current, { ...current, operators: current.operators.slice(0, 1) }));
  assert(shouldReview({ ...current, manual: manualTemplate(current.options) },
    { ...current, rosterSource: "character-two" }));
  assert(!shouldReview(current, current, "partial"), "No confirmation for a rejected snapshot");
  const lowered = structuredClone(current);
  lowered.options.levels.grow -= 1;
  assert(shouldReview(current, lowered));
  assert(!shouldReview(setup([]), lowered));
  assert(shouldReview({ ...current, operators: [{...current.operators[0], latestSpaceshipSkillNodes: []}, current.operators[1]] }, current));
});

test('Skland review counts the exact staffed positions affected by removal, a smaller room and a role switch', () => {
  const before = { ...setup(roster.slice(0, 4)), manual: manualTemplate(DEFAULT_OPTIONS) };
  const roomA = before.manual.find(room => room.key === "制造舱1");
  roomA.a = before.operators.slice(0, 3).map(op => op.name);
  roomA.b = [before.operators[3].name];
  assert.equal(vacatedSlots(before, before), 0);
  assert.equal(vacatedSlots(before, { ...before, manual: undefined }), 4);
  assert.equal(vacatedSlots(before, { ...before, operators: before.operators.slice(1) }), 1);
  const reduced = structuredClone(before);
  reduced.options.levels.mfg1 = 2;
  const capacity = manualTemplate(reduced.options).find(room => room.key === roomA.key).slots;
  assert(capacity < 3);
  assert.equal(vacatedSlots(before, reduced), 3 - capacity);
  reduced.operators = before.operators.slice(1);
  assert.equal(vacatedSlots(before, reduced), 4 - capacity);
});
