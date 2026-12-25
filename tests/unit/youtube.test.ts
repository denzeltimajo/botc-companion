import { afterEach, describe, expect, it, vi } from 'vitest';
import { readLink, tidyTitle, videoOf } from '../../src/game/youtube';
import { askYouTube } from '../../src/net/youtube';

const ID = 'dQw4w9WgXcQ';

describe('links to YouTube', () => {
  it('finds the video in every kind of link, and in the message around it', () => {
    for (const link of [
      `https://www.youtube.com/watch?v=${ID}`,
      `http://youtube.com/watch?v=${ID}`,
      `youtube.com/watch?v=${ID}`,
      `www.youtube.com/watch?app=desktop&v=${ID}&pp=ygUEbG9maQ%3D%3D`,
      `https://m.youtube.com/watch?v=${ID}`,
      `https://music.youtube.com/watch?v=${ID}&si=abcdefghijklmnop`,
      `https://youtu.be/${ID}`,
      `https://youtu.be/${ID}?si=AbCdEfGhIjKlMnOp`,
      `youtu.be/${ID}`,
      `https://www.youtube.com/shorts/${ID}?feature=share`,
      `https://www.youtube.com/live/${ID}`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube-nocookie.com/embed/${ID}?rel=0`,
      `  https://WWW.YouTube.com/watch?v=${ID}  `,
      `Listen to this: https://youtu.be/${ID}?si=xyz it is perfect`,
      // Copied while a list was playing. The page is the video's, so the video it is.
      `https://www.youtube.com/watch?v=${ID}&list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf&index=3`,
    ])
      expect([link, readLink(link)]).toEqual([link, `youtube:${ID}`]);
  });

  it('starts where the link says', () => {
    for (const [time, start] of [
      ['t=90', 90],
      ['t=90s', 90],
      ['t=1m30s', 90],
      ['t=1h2m3s', 3723],
      ['start=12', 12],
      ['t=2h', 7200],
    ] as const) {
      expect(readLink(`https://youtu.be/${ID}?${time}`)).toBe(`youtube:${ID}:${start}`);
      expect(videoOf(`youtube:${ID}:${start}`)).toEqual({ video: ID, list: null, start });
    }
    expect(readLink(`https://www.youtube.com/watch?v=${ID}#t=1m5s`)).toBe(`youtube:${ID}:65`);
    for (const nothing of ['t=0', 't=', 't=soon', 't=-5']) expect(readLink(`https://youtu.be/${ID}?${nothing}`)).toBe(`youtube:${ID}`);
  });

  it('takes a playlist', () => {
    const list = 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf';
    for (const link of [`https://www.youtube.com/playlist?list=${list}`, `https://music.youtube.com/playlist?list=${list}&si=abc`, `https://www.youtube.com/embed/videoseries?list=${list}`])
      expect(readLink(link)).toBe(`youtube:list:${list}`);
    expect(videoOf(`youtube:list:${list}`)).toEqual({ video: null, list, start: 0 });
  });

  it('turns everything else down', () => {
    for (const text of [
      '',
      'lofi',
      ID,
      'https://vimeo.com/123456789',
      'https://www.youtube.com/',
      'https://www.youtube.com/@somebody',
      'https://www.youtube.com/results?search_query=music',
      'https://www.youtube.com/watch?v=short',
      'https://www.youtube.com/watch?v=waytoolongforavideo',
      `https://notyoutube.com/watch?v=${ID}`,
      `https://youtube.com.evil.example/watch?v=${ID}`,
      `https://evil.example/?next=youtube-com/watch?v=${ID}`,
      'https://www.youtube.com/watch?v="><script>',
      'https://www.youtube.com/playlist?list=../../etc',
    ])
      expect([text, readLink(text)]).toEqual([text, null]);
  });

  it('is not taken for any other piece of music, whatever that is called', () => {
    for (const track of [null, 'night', 'auto', 'file-youtube:song.mp3-123', 'youtube:', 'youtube:short', 'youtube:list:', `youtube:${ID}"onload`, `YouTube:${ID}`]) expect(videoOf(track)).toBeNull();
    // Whatever comes back out is safe to put into an address.
    expect(videoOf(`youtube:${ID}:12abc`)).toEqual({ video: ID, list: null, start: 0 });
  });

  it('leaves the little pictures out of a name', () => {
    expect(tidyTitle('\u{1F525} Lofi \u{1F3A7}\u{FE0F}  beats \u{1F1EF}\u{1F1F5} to study \u{1F469}\u{1F3FD}\u{200D}\u{1F4BB} ')).toBe('Lofi beats to study');
    expect(tidyTitle('Nº 5 – “Dark” Forest & Rain (10 hours) #1')).toBe('Nº 5 – “Dark” Forest & Rain (10 hours) #1');
    expect(tidyTitle('\u{1F525}\u{1F525}')).toBe('');
    expect(tidyTitle('x'.repeat(300))).toHaveLength(90);
  });
});

describe('asking YouTube about a link', () => {
  afterEach(() => vi.unstubAllGlobals());
  const answers = (answer: () => Promise<Response>) => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      asked.push(url);
      return answer();
    });
    return asked;
  };

  it('learns the name, of a video and of a playlist', async () => {
    const asked = answers(async () => Response.json({ title: '\u{1F525} Dark Forest \u{1F319} Night' }));
    expect(await askYouTube(`youtube:${ID}:90`)).toEqual({ name: 'Dark Forest Night', problem: null });
    expect(await askYouTube('youtube:list:PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf')).toMatchObject({ problem: null });
    expect(asked.map((url) => new URL(url).searchParams.get('url'))).toEqual([`https://www.youtube.com/watch?v=${ID}`, 'https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf']);
  });

  it('tells what is wrong with a link that will not play', async () => {
    for (const [status, problem] of [[400, 'missing'], [404, 'missing'], [401, 'closed'], [403, 'closed']] as const) {
      answers(async () => new Response('No', { status }));
      expect([status, await askYouTube(`youtube:${ID}`)]).toEqual([status, { name: '', problem }]);
    }
  });

  it('never stands in the way when there is no useful answer', async () => {
    for (const answer of [
      () => Promise.reject(new TypeError('Failed to fetch')),
      async () => new Response('Busy', { status: 429 }),
      async () => new Response('Trouble', { status: 500 }),
      async () => new Response('<html>'),
      async () => Response.json({ title: 7 }),
    ]) {
      answers(answer);
      expect(await askYouTube(`youtube:${ID}`)).toEqual({ name: '', problem: null });
    }
  });
});
