import { describe, expect, it } from 'vitest';
import { FIRST_NIGHT_ORDER } from '../../src/game/order';
import { NAME_LENGTH, OFFICIAL, fileName, freeName, inOrder, lacks, missingNote, nameInFile, ownRules, readScript, sameRoles, writeScript, type Preset } from '../../src/game/presets';
import { ROLES, teamOf } from '../../src/game/roles';
import { isSiteLink, readScriptLink, versionIn } from '../../src/game/scriptLink';

const read = (data: unknown, fallback?: string) => {
  const result = readScript(typeof data === 'string' ? data : JSON.stringify(data), fallback);
  if (!result.preset) throw new Error(result.problem);
  return result.preset;
};
const problem = (text: string) => readScript(text).problem;
const written = (preset: Omit<Preset, 'id'>) => JSON.parse(writeScript(preset)) as Array<string | Record<string, unknown>>;
const [TB, BMR] = OFFICIAL as [Preset, Preset];

describe('the presets that come with the app', () => {
  it('are the two editions, complete', () => {
    expect(OFFICIAL.slice(0, 2).map((p) => [p.name, p.roles.length])).toEqual([
      ['Trouble Brewing', 22],
      ['Bad Moon Rising', 25],
    ]);
    for (const { roles } of OFFICIAL) expect(lacks(roles)).toBeNull();
    const teams = (p: Preset) => ['townsfolk', 'outsider', 'minion', 'demon'].map((team) => p.roles.filter((id) => teamOf(id) === team).length);
    expect(teams(TB)).toEqual([13, 4, 4, 1]);
    expect(teams(BMR)).toEqual([13, 4, 4, 4]);
  });
  it('come back unchanged after an export and an import', () => {
    for (const { name, roles } of OFFICIAL) expect(read(writeScript({ name, roles }))).toEqual({ name, roles });
  });
});

describe('reading a script', () => {
  const ids = ['washerwoman', 'fortuneteller', 'devilsadvocate', 'imp'];
  const roles = ['washerwoman', 'fortuneteller', 'imp', 'devilsadvocate'];

  it('takes ids and objects with ids, as the script tool and botcscripts.com write them', () => {
    expect(read([{ id: '_meta', name: 'A Script', author: 'Somebody' }, ...ids])).toEqual({ name: 'A Script', author: 'Somebody', roles });
    expect(read([{ id: '_meta', name: 'A Script', author: 'Somebody' }, ...ids.map((id) => ({ id }))])).toEqual({ name: 'A Script', author: 'Somebody', roles });
  });
  it('understands how older tools write ids', () => {
    expect(read(['Washerwoman', 'fortune_teller', "devil's-advocate", 'IMP']).roles).toEqual(roles);
    expect(read([{ id: 'devil_s_advocate' }, { id: 'tea-lady' }, { id: 'scarlet woman' }]).roles).toEqual(['scarletwoman', 'tealady', 'devilsadvocate']);
  });
  it('takes the list out of whatever is around it', () => {
    // The first is what the API of botcscripts.com answers.
    expect(read({ pk: 9, script_id: 7, name: 'On the site', version: '1.0.0', author: 'Someone', content: [{ id: '_meta', name: 'Onthesite', author: '' }, ...ids], score: 3 })).toEqual({ name: 'On the site', author: 'Someone', roles });
    expect(read({ name: 'Other', roles: ids })).toEqual({ name: 'Other', roles });
  });
  it('does not mind an invisible mark at the beginning, or blank space', () => {
    expect(read(`\uFEFF\n  ${JSON.stringify(ids)}\n`).roles).toEqual(roles);
  });
  it('counts every character once', () => {
    expect(read([...ids, ...ids, { id: 'imp' }]).roles).toEqual(roles);
  });
  it('takes the name from the file, and otherwise from the name of the file', () => {
    expect(read([{ id: '_meta', name: '   ' }, ...ids], 'Catfishing').name).toBe('Catfishing');
    expect(read(ids).name).toBe('Imported characters');
    expect(read([{ id: '_meta', name: 'x'.repeat(80) }, ...ids]).name).toHaveLength(NAME_LENGTH);
    expect(nameInFile('Catfishing_12_1_0.json')).toBe('Catfishing');
    expect(nameInFile('My script_1_0_0 (3).json')).toBe('My script');
    expect(nameInFile('no_greater_joy.json')).toBe('no greater joy');
    expect(nameInFile('Trouble Brewing 2.json')).toBe('Trouble Brewing 2');
  });
  it('says what is wrong with anything else', () => {
    expect(problem('hello')).toMatch(/not a script/);
    expect(problem('')).toMatch(/not a script/);
    expect(problem('12')).toMatch(/not a list/);
    expect(problem('{"a": 1}')).toMatch(/not a list/);
    expect(problem('null')).toMatch(/not a list/);
    expect(problem('[]')).toMatch(/no characters/);
    expect(problem('[1, null, {"name": "x"}, {"id": 5}]')).toMatch(/no characters/);
    expect(problem('[{"id": "_meta", "name": "Empty"}]')).toMatch(/no characters/);
  });
});

describe('characters that the app does not have', () => {
  const own = { id: 'candlemaker', name: 'Candlemaker', team: 'townsfolk', ability: 'Something nobody else can do.', firstNight: 12, reminders: ['Lit'] };
  const file = [{ id: '_meta', name: 'Mixed', author: 'Me', logo: 'https://example.com/logo.png' }, 'chef', 'imp', { id: 'lil_monsta' }, own];

  it('are named, and stay in the file', () => {
    const preset = read(file);
    expect(preset.roles).toEqual(['chef', 'imp']);
    expect(preset.others?.map((o) => o.name)).toEqual(['Lil’ Monsta', 'Candlemaker']);
    expect(written(preset)).toEqual([{ id: '_meta', name: 'Mixed', author: 'Me', logo: 'https://example.com/logo.png' }, 'chef', 'imp', { id: 'lil_monsta' }, own]);
    expect(missingNote(preset.others!)).toBe('Lil’ Monsta and Candlemaker are not in this app. They stay in the file when you export it.');
    expect(missingNote(preset.others!.slice(1))).toBe('Candlemaker is not in this app. It stays in the file when you export it.');
  });
  it('are not enough on their own', () => {
    expect(problem(JSON.stringify([own, 'legion']))).toMatch(/does not have any/);
  });
});

describe('writing a script', () => {
  it('starts with the name, and lists everybody team by team', () => {
    const [about, ...list] = written({ name: 'Two of each', roles: inOrder([...TB.roles, ...BMR.roles]) });
    expect(about).toEqual({ id: '_meta', name: 'Two of each', author: '' });
    expect(list).toHaveLength(47);
    const teams = list.map((id) => ['townsfolk', 'outsider', 'minion', 'demon'].indexOf(teamOf(id as never)));
    expect(teams).toEqual([...teams].sort());
  });
  it('stays within what the format and botcscripts.com accept', () => {
    // https://github.com/ThePandemoniumInstitute/botc-release (script-schema.json) and https://github.com/AdmiralGT/botc-scripts (scripts/validators.py)
    const everything = { name: freeName('N'.repeat(90), []), author: 'A'.repeat(NAME_LENGTH), roles: inOrder([...TB.roles, ...BMR.roles]) };
    for (const preset of [TB, BMR, everything]) {
      const text = writeScript(preset);
      const [about, ...list] = JSON.parse(text) as [Record<string, unknown>, ...unknown[]];
      expect(Object.keys(about)).toEqual(['id', 'name', 'author']);
      expect(about.id).toBe('_meta');
      expect(String(about.name).length).toBeGreaterThan(0);
      expect(String(about.name).length).toBeLessThanOrEqual(50);
      expect(String(about.author).length).toBeLessThanOrEqual(50);
      expect(list.every((id) => typeof id === 'string' && /^[a-z0-9]{1,20}$/.test(id))).toBe(true);
      expect(list.length + 1).toBeGreaterThanOrEqual(5);
      expect(list.length + 1).toBeLessThanOrEqual(50);
      expect(new TextEncoder().encode(text).length).toBeLessThan(1024 * 1024);
    }
  });
  it('uses ids that every other tool knows', () => {
    for (const { id } of ROLES) expect(id).toMatch(/^[a-z]{2,20}$/);
  });
  it('keeps a night order of the script’s own in step with its characters', () => {
    const meta = { firstNight: ['dusk', 'minioninfo', 'demoninfo', 'chef', 'spy', 'poisoner', 'dawn'], otherNight: ['dusk', 'imp', 'dawn'] };
    const base = { name: 'Order', meta, roles: inOrder(['chef', 'spy', 'poisoner', 'imp']) };
    const orders = (preset: Omit<Preset, 'id'>) => written(preset)[0] as { firstNight: string[]; otherNight: string[] };
    // Nothing has changed, so the order of the first night is as it was.
    expect(orders(base).firstNight).toEqual(meta.firstNight);
    const changed = orders({ ...base, roles: inOrder(['chef', 'poisoner', 'empath', 'monk', 'imp']) });
    expect(changed.firstNight).toEqual(['dusk', 'minioninfo', 'demoninfo', 'chef', 'empath', 'poisoner', 'dawn']);
    expect(changed.otherNight).toEqual(['dusk', 'poisoner', 'monk', 'imp', 'empath', 'dawn']);
  });
  it('tells the storyteller what the app does not do', () => {
    expect(ownRules({})).toEqual([]);
    expect(ownRules({ meta: { firstNight: ['dusk', ...FIRST_NIGHT_ORDER, 'dawn'], bootlegger: ['No talking on Sundays.', 4, ''] } })).toEqual(['No talking on Sundays.']);
    expect(ownRules({ meta: { firstNight: ['dusk', 'chef', 'poisoner', 'dawn'] } })).toEqual([expect.stringMatching(/night order of its own/)]);
  });
  it('gives the file a name that every system accepts', () => {
    expect(fileName('Friday: 8/9 “late”?')).toBe('Friday 89 late.json');
    expect(fileName('Für Zoë')).toBe('Für Zoë.json');
    expect(fileName('???')).toBe('script.json');
  });
});

describe('links to botcscripts.com', () => {
  it('are found, whichever of them was copied', () => {
    const script = { kind: 'script', id: 7355, version: '1.0.0' };
    expect(readScriptLink('https://www.botcscripts.com/script/7355/1.0.0')).toEqual(script);
    expect(readScriptLink('Look at this: https://botcscripts.com/script/7355/1.0.0?selected=x, it is fun')).toEqual(script);
    expect(readScriptLink('www.botcscripts.com/script/7355/1.0.0/download')).toEqual(script);
    expect(readScriptLink('https://www.botcscripts.com/script/7355')).toEqual({ ...script, version: null });
    expect(readScriptLink('https://www.botcscripts.com/script/7355/similar')).toEqual({ ...script, version: null });
    expect(readScriptLink('https://www.botcscripts.com/api/scripts/8123/json/')).toEqual({ kind: 'version', id: 8123 });
  });
  it('are nothing else', () => {
    for (const text of ['', '7355', 'https://www.botcscripts.com/', 'https://www.botcscripts.com/script/search', 'https://example.com/script/7355', 'https://evilbotcscripts.com/script/7355/1.0.0', 'https://botcscripts.com.example.com/script/7355']) expect(readScriptLink(text), text).toBeNull();
    expect(isSiteLink('https://www.botcscripts.com/script/search')).toBe(true);
    expect(isSiteLink('https://example.com')).toBe(false);
  });
  it('lead to the version that was meant', () => {
    const about = { pk: 7355, name: 'x', versions: { '1.0.0': 'http://www.botcscripts.com/api/scripts/81/', '2.1.0': 'http://www.botcscripts.com/api/scripts/95/' }, latest_version: 'http://www.botcscripts.com/api/scripts/95/' };
    expect(versionIn(about, '1.0.0')).toBe(81);
    expect(versionIn(about, '1')).toBe(81);
    expect(versionIn(about, '2.1')).toBe(95);
    expect(versionIn(about, null)).toBe(95);
    // One that is gone from the site: better the latest than none.
    expect(versionIn(about, '3.0.0')).toBe(95);
    expect(versionIn({ versions: {}, latest_version: null }, null)).toBeNull();
    expect(versionIn('nonsense', null)).toBeNull();
    expect(versionIn({ latest_version: 'https://example.com/7' }, null)).toBeNull();
  });
});

describe('names and lists', () => {
  it('are never given twice', () => {
    const own = [{ id: 'a', name: 'Friday', roles: [] }];
    expect(freeName('Friday', own)).toBe('Friday 2');
    expect(freeName('friday', own)).toBe('friday 2');
    expect(freeName('Friday', own, 'a')).toBe('Friday');
    expect(freeName('Trouble Brewing', [])).toBe('Trouble Brewing 2');
    expect(freeName('   ', [])).toBe('My characters');
    const long = 'x'.repeat(NAME_LENGTH);
    expect(freeName(long, [{ id: 'b', name: long, roles: [] }])).toHaveLength(NAME_LENGTH - 2);
  });
  it('are the same whatever order they are in', () => {
    expect(sameRoles(['imp', 'chef'], ['chef', 'imp'])).toBe(true);
    expect(sameRoles(['imp', 'chef'], ['imp', 'monk'])).toBe(false);
    expect(sameRoles(['imp'], ['imp', 'chef'])).toBe(false);
  });
  it('need what every game needs', () => {
    expect(lacks(['chef', 'monk', 'empath', 'spy'])).toMatch(/no Demon/);
    expect(lacks(['chef', 'monk', 'spy', 'imp'])).toMatch(/fewer than three Townsfolk/);
    expect(lacks(['chef', 'monk', 'empath', 'imp'])).toMatch(/no Minion/);
    expect(lacks(['chef', 'monk', 'empath', 'spy', 'imp'])).toBeNull();
  });
});
