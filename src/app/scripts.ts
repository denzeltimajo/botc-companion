import { versionIn, type ScriptLink } from '../game/scriptLink';

const API = 'https://www.botcscripts.com/api';
const PATIENCE = 15000;

class NotThere extends Error {}

async function get(path: string): Promise<unknown> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), PATIENCE);
  try {
    // The site has no use for anything about this device or this page.
    const answer = await fetch(`${API}/${path}/`, { headers: { Accept: 'application/json' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: stop.signal });
    if (answer.status === 404) throw new NotThere();
    if (!answer.ok) throw new Error(`${answer.status}`);
    return await answer.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Gets a script from botcscripts.com, as text that `readScript` understands, or what to tell the storyteller instead. */
export async function fetchScript(link: ScriptLink): Promise<{ text: string } | { problem: string }> {
  try {
    const id = link.kind === 'version' ? link.id : versionIn(await get(`script_ids/${link.id}`), link.version);
    if (id === null) throw new NotThere();
    return { text: JSON.stringify(await get(`scripts/${id}`)) };
  } catch (error) {
    if (error instanceof NotThere) return { problem: 'botcscripts.com does not have a script with this link.' };
    return { problem: 'botcscripts.com does not answer. Try again, or open the script there, download its JSON and choose that file below.' };
  }
}
