// The KometaThemes page against the mock API, in a Jellyfin-like shell.
const { test, expect } = require('@playwright/test');

const KAGUYA = 'a0000000-0000-0000-0000-000000000001';
const FRIEREN = 'a0000000-0000-0000-0000-000000000002';
const UNRESOLVED = 'a0000000-0000-0000-0000-000000000003';

async function open(page, query) {
  await page.request.get('/__reset' + (query && query.reset ? '?' + query.reset : ''));
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const params = new URLSearchParams(Object.entries(query || {}).filter(([key]) => key !== 'reset'));
  await page.goto('/web/host.html' + (params.toString() ? '?' + params : ''));
  await page.waitForFunction(() => window.__ktReady === true);
  await expect(page.locator('#ktRoot')).not.toHaveAttribute('aria-busy', 'true');
  return errors;
}

test('the library lists anime with their state and filters them', async ({ page }) => {
  const errors = await open(page);

  await expect(page.getByRole('heading', { name: 'Anime themes' })).toBeVisible();
  await expect(page.locator('.kt-row')).toHaveCount(24);
  await expect(page.locator('.kt-row', { hasText: 'Kaguya-sama' })).toContainText('4 openings, 6 endings');
  await expect(page.locator('.kt-row', { hasText: 'Il prisma' })).toContainText('Find a match');

  await page.getByRole('button', { name: /Needs attention/ }).click();
  await expect(page.locator('.kt-row')).toHaveCount(1);

  await page.getByRole('button', { name: /^All/ }).click();
  await page.getByRole('searchbox', { name: 'Search your anime' }).fill('chainsaw');
  await expect(page.locator('.kt-row')).toHaveCount(1);
  await page.getByRole('searchbox', { name: 'Search your anime' }).fill('nothing like this');
  await expect(page.locator('.kt-empty')).toContainText('No anime matches');
  expect(errors).toEqual([]);
});

test('an anime page shows songs, episodes and each season', async ({ page }) => {
  const errors = await open(page, { item: KAGUYA });

  await expect(page.getByRole('heading', { name: 'Kaguya-sama: Love Is War' })).toBeVisible();
  await expect(page.locator('.kt-track')).toHaveCount(3);
  await expect(page.locator('.kt-track').first()).toContainText('Love Dramatic feat. Rikka Ihara');
  await expect(page.locator('.kt-track').nth(1)).toContainText('Episodes 2, 4–12');
  await expect(page.locator('.kt-map-bar')).toHaveCount(4);

  // The series tab lists how every season plays its themes.
  await expect(page.locator('.kt-plan-row')).toHaveCount(2);
  await expect(page.locator('.kt-plan-row').nth(1)).toContainText('own themes');

  await page.getByRole('tab', { name: 'Series', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: /^Season 1/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.kt-match')).toContainText('Plays the series themes');

  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.kt-match')).toContainText('Matched to this season');
  await expect(page.locator('.kt-track').first()).toContainText('DADDY! DADDY! DO!');
  await expect(page.locator('.kt-track').nth(1)).toContainText('Episodes 2–4, 6–11');

  await page.getByRole('button', { name: 'Library' }).click();
  await expect(page.locator(`.kt-row[data-id="${KAGUYA}"]`)).toBeFocused();
  expect(errors).toEqual([]);
});

test('turning a song off sends the choice and updates the page', async ({ page }) => {
  await open(page, { item: KAGUYA });
  const toggle = page.locator('.kt-track').first().getByRole('button', { name: /^Song of OP1/ });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  const request = page.waitForRequest((r) => r.method() === 'PUT' && r.url().includes(`/Items/${KAGUYA}/Themes/`));
  await toggle.click();
  expect((await request).postDataJSON()).toEqual({ change: 'audio', audio: false });

  await expect(page.locator('.kt-track').first().getByRole('button', { name: /^Song of OP1/ })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.kt-toast')).toContainText('Removed the song of OP1');
  await expect(page.locator('.kt-track').first().getByRole('button', { name: /^Song of OP1/ })).toBeFocused();
});

test('an unmatched anime is matched from the dialog', async ({ page }) => {
  await open(page, { item: UNRESOLVED });
  await expect(page.locator('.kt-note--warn')).toContainText('No match on animethemes.moe yet');

  await page.getByRole('button', { name: 'Find a match' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('searchbox').fill('kaguya');
  await dialog.getByRole('button', { name: 'Search' }).click();
  await expect(dialog.locator('.kt-result')).not.toHaveCount(0);

  await dialog.locator('.kt-result').first().getByRole('button', { name: /^Preview/ }).click();
  await expect(dialog.locator('.kt-result-pick')).toContainText('Love Dramatic');
  const put = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith(`/Items/${UNRESOLVED}/Match`));
  await dialog.getByRole('button', { name: 'Use this entry' }).click();
  expect((await put).postDataJSON()).toEqual({ animeId: 1386 });

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.kt-match')).toContainText('Matched by you');
  await expect(page.getByRole('button', { name: 'Use the automatic match' })).toBeVisible();
});

test('an anime animethemes.moe does not have gets its song from a YouTube link', async ({ page }) => {
  const errors = await open(page, { item: UNRESOLVED });

  await page.getByRole('button', { name: 'Add from YouTube' }).first().click();
  const link = page.getByLabel('Video link');
  await expect(link).toBeFocused();
  const search = page.getByRole('link', { name: 'Search on YouTube' });
  await expect(search).toHaveAttribute('href', 'https://www.youtube.com/results?search_query=' + encodeURIComponent('Il prisma dell’amore opening'));
  await page.getByLabel('Kind').selectOption('ED');
  await expect(search).toHaveAttribute('href', /ending$/);
  await page.getByLabel('Kind').selectOption('OP');

  await link.fill('https://youtu.be/dQw4w9WgXcQ');
  await page.getByLabel('Song title').fill('First Light');
  const request = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/YouTube'));
  await page.locator('form').getByRole('button', { name: 'Add from YouTube' }).click();
  expect((await request).postDataJSON()).toMatchObject({ url: 'https://youtu.be/dQw4w9WgXcQ', type: 'OP', sequence: 1, title: 'First Light', format: 'audio' });

  // Nothing is left to do for it, and the next opening is number 2.
  await expect(page.getByRole('heading', { name: 'Plays the songs you added' })).toBeVisible();
  await expect(page.getByLabel('Number')).toHaveValue('2');
  await page.getByRole('button', { name: 'Library' }).click();
  await expect(page.getByRole('button', { name: /^Il prisma dell’amore/ })).toHaveAccessibleName(/1 opening\. Ready$/);
  expect(errors).toEqual([]);
});

test('YouTube links are turned on from the page of the anime, after saying what it means', async ({ page }) => {
  await open(page, { item: UNRESOLVED, reset: 'youTube=0' });
  await expect(page.getByText('Add a song from YouTube')).toHaveCount(0);

  await page.getByRole('button', { name: 'Add from YouTube' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add songs from YouTube links?' });
  await expect(dialog).toContainText('may not be allowed');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByLabel('Video link')).toHaveCount(0);

  await page.getByRole('button', { name: 'Add from YouTube' }).click();
  const request = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/Settings'));
  await dialog.getByRole('button', { name: 'Turn on and continue' }).click();
  const sent = (await request).postDataJSON();
  expect(sent.youTube).toBe(true);
  expect(sent.libraryIds).toHaveLength(1);
  await expect(page.getByLabel('Video link')).toBeFocused();

  // Settings knows too, with nothing left to save.
  await page.getByRole('tab', { name: 'Settings' }).click();
  await expect(page.getByLabel(/Allow adding songs from YouTube links/)).toBeChecked();
  await expect(page.getByRole('button', { name: 'Save' })).toBeHidden();
});

test('the dialog closes with Escape, stops the preview and gives focus back', async ({ page }) => {
  await open(page, { item: KAGUYA });
  await page.getByRole('button', { name: 'Exclude' }).click();
  await expect(page.getByRole('dialog', { name: 'Exclude this anime?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Exclude' })).toBeFocused();

  await page.evaluate(() => {
    HTMLMediaElement.prototype.play = function () { window.__playing = true; return Promise.resolve(); };
    HTMLMediaElement.prototype.pause = function () { window.__playing = false; };
  });
  await page.getByRole('button', { name: 'Change match' }).click();
  await page.getByRole('dialog').locator('.kt-result').first().getByRole('button', { name: /^Preview/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Preview OP1/ }).click();
  expect(await page.evaluate(() => window.__playing)).toBe(true);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.__playing)).toBe(false);
});

test('a problem inside a dialog is shown in it', async ({ page }) => {
  await open(page, { item: UNRESOLVED });
  await page.route('**/Match', (route) => route.fulfill({ status: 502, json: { error: 'animethemes.moe is not answering.' } }));
  await page.getByRole('button', { name: 'Find a match' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('.kt-result').first().getByRole('button', { name: /^Preview/ }).click();
  await dialog.getByRole('button', { name: 'Use this entry' }).click();
  await expect(dialog.getByRole('alert')).toContainText('animethemes.moe is not answering.');
  await expect(dialog.getByRole('button', { name: 'Use this entry' })).toBeEnabled();
});

test('excluding keeps or deletes files, and can be undone', async ({ page }) => {
  await open(page, { item: KAGUYA });
  await page.getByRole('button', { name: 'Exclude' }).click();
  const put = page.waitForRequest((r) => r.method() === 'PUT' && r.url().includes('/Excluded'));
  await page.getByRole('button', { name: 'Exclude, keep its files' }).click();
  expect(new URL((await put).url()).searchParams.get('deleteFiles')).toBeNull();
  await expect(page.locator('.kt-note')).toContainText('KometaThemes leaves this anime alone');

  await page.getByRole('button', { name: 'Manage it again' }).click();
  await expect(page.getByRole('button', { name: 'Check again' })).toBeVisible();
});

test('settings save only when changed, and can be discarded', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: 'Settings' }).click();
  await expect(page.locator('legend', { hasText: 'Libraries' })).toBeVisible();
  await expect(page.locator('.kt-savebar')).toBeHidden();

  await page.getByLabel('Theme songs volume').fill('70');
  await expect(page.locator('.kt-savebar')).toBeVisible();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await expect(page.getByLabel('Theme songs volume')).toHaveValue('50');

  await page.getByLabel('Anime Movies').check();
  const post = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/KometaThemes/Settings'));
  await page.getByRole('button', { name: 'Save' }).click();
  const body = (await post).postDataJSON();
  expect(body.libraryIds).toContain('c0000000-0000-0000-0000-000000000002');
  expect(body.audio.volume).toBe(50);
  await expect(page.locator('.kt-savebar')).toContainText('Settings saved');

  // A second change is offered to be saved too, and is the one that is sent.
  await page.getByLabel('Theme songs volume').fill('30');
  await expect(page.locator('.kt-savebar')).toContainText('unsaved changes');
  const second = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/KometaThemes/Settings'));
  await page.getByRole('button', { name: 'Save' }).click();
  expect((await second).postDataJSON().audio.volume).toBe(30);

  await expect(page.getByRole('button', { name: 'Later' })).toBeVisible();
  await page.locator('.kt-savebar').getByRole('button', { name: 'Check now' }).click();
  await expect(page.locator('.kt-savebar')).toBeHidden();
  await expect(page.getByRole('progressbar', { name: 'Check progress' })).toBeAttached();
});

test('a failed save says so, stays on screen and can be tried again', async ({ page }) => {
  await open(page, { tab: 'settings' });
  await page.route('**/KometaThemes/Settings', (route) => route.fulfill({ status: 500, json: { error: 'The settings file cannot be written.' } }));
  await page.getByLabel('Theme songs volume').fill('70');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toContainText('The settings file cannot be written.');
  await page.waitForTimeout(4700);
  await expect(page.getByRole('alert')).toBeVisible();

  await page.unroute('**/KometaThemes/Settings');
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.kt-savebar')).toContainText('Settings saved');
});

test('numbers are brought back in range, and choices of a kind turned off are out of reach', async ({ page }) => {
  await open(page, { tab: 'settings' });
  const most = page.getByLabel('Most openings and most endings per folder');
  await most.fill('900');
  await most.blur();
  await expect(most).toHaveValue('50');
  await most.fill('');
  await most.blur();
  await expect(most).toHaveValue('50');

  await page.getByLabel('Theme videos', { exact: true }).uncheck();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.closest('[inert]') === null && document.activeElement.closest('.kt-group') === null)).toBe(true);
});

test('a new install goes through the setup and starts the first check', async ({ page }) => {
  await open(page, { reset: 'setup=1' });
  await expect(page.getByRole('heading', { name: 'Set up KometaThemes' })).toBeVisible();
  await expect(page.getByLabel('Anime', { exact: true })).toBeChecked();
  await expect(page.getByLabel('TV Shows')).not.toBeChecked();

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Theme songs', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('.kt-group')).toContainText('Anime');

  const check = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/KometaThemes/Check'));
  await page.getByRole('button', { name: 'Save and start the first check' }).click();
  await check;
  await expect(page.getByRole('tab', { name: /Library/ })).toBeVisible();
  await expect(page.locator('.kt-check')).toContainText(/Checking|Matching/);
});

test('a running check shows progress and can be stopped', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Check now' }).click();
  await expect(page.getByRole('progressbar', { name: 'Check progress' })).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.locator('.kt-toast')).toContainText('stops after the anime in progress');
});

test('names are shown as text, never as markup', async ({ page }) => {
  await page.route('**/KometaThemes/Library', async (route) => {
    const response = await route.fetch();
    const rows = await response.json();
    rows[0].name = '<img src=x onerror="window.__xss=1">Evil';
    await route.fulfill({ response, json: rows });
  });
  await open(page);
  await expect(page.locator('.kt-row').first()).toContainText('<img src=x onerror="window.__xss=1">Evil');
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
});

test('a server error is explained and can be retried', async ({ page }) => {
  let fail = true;
  await page.route('**/KometaThemes/Library', async (route) => {
    if (fail) {
      await route.fulfill({ status: 500, json: { error: 'The library is being scanned. Try again in a minute.' } });
      return;
    }
    await route.continue();
  });
  await open(page);
  await expect(page.locator('.kt-note--error')).toContainText('The library is being scanned');
  fail = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.kt-row')).toHaveCount(24);
});

test('activity links back to the anime', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: 'Activity' }).click();
  await expect(page.locator('.kt-act')).toHaveCount(5);
  await page.locator('.kt-act').nth(1).getByRole('button', { name: 'Kaguya-sama: Love Is War' }).click();
  await expect(page.getByRole('heading', { name: 'Kaguya-sama: Love Is War' })).toBeVisible();

  // Back goes to the list it was opened from.
  await page.getByRole('button', { name: 'Activity' }).click();
  await expect(page.getByRole('tab', { name: 'Activity' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.kt-act').nth(1).getByRole('button')).toBeFocused();
  await page.getByRole('button', { name: /^Problems/ }).click();
  await expect(page.locator('.kt-act')).toHaveCount(1);
  await page.getByRole('button', { name: /^Files/ }).click();
  await expect(page.locator('.kt-act')).toHaveCount(3);
});

test('an outage is announced, touches nothing, and is over when the site answers', async ({ page }) => {
  const errors = await open(page, { reset: 'down=1' });
  const banner = page.locator('.kt-note--warn').first();
  await expect(banner).toContainText('animethemes.moe is not answering');
  await expect(banner).toContainText('not touched');
  await expect(banner).toContainText('2 days ago');

  // A check started meanwhile ends as failed, and says why.
  await page.getByRole('button', { name: 'Check now' }).click();
  await expect(page.getByRole('alert')).toContainText('Your files are untouched', { timeout: 8000 });
  await expect(page.locator('.kt-row')).toHaveCount(24);

  await banner.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.kt-toast')).toContainText('Still no answer');
  await page.locator('.kt-note--warn').first().getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('animethemes.moe is not answering')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Check now' })).toBeFocused();
  expect(errors).toEqual([]);
});

test('when the site has changed its answers, the page points to an update', async ({ page }) => {
  await open(page, { reset: 'down=1&needsUpdate=1' });
  await expect(page.locator('.kt-note--warn').first()).toContainText('a KometaThemes update is probably needed');
  await expect(page.getByRole('link', { name: 'Releases' })).toHaveAttribute('href', /github\.com\/iCosiSenpai\/KometaThemes\/releases/);
});

test('the end of a check does not take away unsaved settings', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Check now' }).click();
  await page.getByRole('tab', { name: 'Settings' }).click();
  await page.getByLabel('Theme songs volume').fill('70');
  await expect(page.locator('.kt-check')).toContainText('Last check', { timeout: 25000 });
  await expect(page.getByLabel('Theme songs volume')).toHaveValue('70');
  await expect(page.locator('.kt-savebar')).toContainText('unsaved changes');

  // The section in use is not opened again, which discarded the changes too.
  await page.getByRole('tab', { name: 'Settings' }).click();
  await expect(page.getByLabel('Theme songs volume')).toHaveValue('70');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('tab', { name: 'Library' }).click();
  await expect(page.getByLabel('Theme songs volume')).toHaveValue('70');
});

test('anime that need attention can all be tried again', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: /Needs attention/ }).click();
  await expect(page.getByRole('button', { name: /Needs attention/ })).toBeFocused();
  const post = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/KometaThemes/Check'));
  await page.getByRole('button', { name: 'Try all again' }).click();
  expect((await post).postDataJSON()).toEqual({ retryProblems: true });
});

test('the search ignores accents and word order, and the empty ones have a filter', async ({ page }) => {
  await open(page);
  const search = page.getByRole('searchbox', { name: 'Search your anime' });
  await search.fill('evolutions pokemon');
  await expect(page.locator('.kt-row')).toHaveCount(1);
  await expect(page.locator('.kt-row')).toHaveAccessibleName('Pokémon Évolutions, 2021, 1 season. No theme fits your settings. No themes');
  await search.fill('');
  await page.getByRole('button', { name: /^No themes/ }).click();
  await expect(page.locator('.kt-row')).toHaveCount(1);
});

test('a slow answer for one anime does not replace the next one', async ({ page }) => {
  await open(page);
  await page.route(`**/KometaThemes/Items/${KAGUYA}`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.locator('.kt-row', { hasText: 'Kaguya-sama' }).click();
  await page.getByRole('tab', { name: 'Library' }).click();
  await page.locator('.kt-row', { hasText: 'Frieren' }).click();
  await expect(page.locator('.kt-side h2')).toContainText('Frieren');
  await page.waitForTimeout(900);
  await expect(page.locator('.kt-side h2')).toContainText('Frieren');
});

test('the open anime survives a reload', async ({ page }) => {
  await page.request.get('/__reset');
  await page.goto('/web/host.html#/configurationpage?name=KometaThemes');
  await page.locator('.kt-row', { hasText: 'Frieren' }).click();
  await expect(page.locator('.kt-side h2')).toContainText('Frieren');
  expect(page.url()).toContain('item=a0000000-0000-0000-0000-000000000002');
  await page.reload();
  await expect(page.locator('.kt-side h2')).toContainText('Frieren');

  await page.getByRole('tab', { name: 'Activity' }).click();
  await expect(page.locator('.kt-act')).toHaveCount(5);
  expect(page.url()).toMatch(/name=KometaThemes&tab=activity$/);
});

test('songs that share episodes are drawn on their own lines, and the own file is recognised', async ({ page }) => {
  await open(page, { item: FRIEREN });
  // Three lines: openings, the main ending, and the ending of the first episode over it.
  await expect(page.locator('.kt-map-line')).toHaveCount(3);
  const boxes = await page.locator('.kt-map-bar').evaluateAll((bars) => bars.map((bar) => bar.getBoundingClientRect()).map((r) => [r.left, r.right, r.top]));
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) expect(a[2] !== b[2] || a[1] <= b[0] || b[1] <= a[0]).toBe(true);
  }

  const song = page.locator('.kt-track').first().getByRole('button', { name: /^Song of/ });
  await expect(song).toContainText('Song: yours');
  const put = page.waitForRequest((r) => r.method() === 'PUT' && r.url().includes('/Themes/'));
  await song.click();
  expect((await put).postDataJSON()).toEqual({ change: 'audio', audio: true });
});

test('themes that never ended reach the last episode', async ({ page }) => {
  await page.route(`**/KometaThemes/Items/${KAGUYA}`, async (route) => {
    const response = await route.fetch();
    const detail = await response.json();
    detail.folders[0].themes[0].ranges = [[1, 1], [3, null]];
    await route.fulfill({ response, json: detail });
  });
  await open(page, { item: KAGUYA });
  await expect(page.locator('.kt-track').first()).toContainText('Episodes 1, 3 onwards');
  const [bar, ruler] = await Promise.all([page.locator('.kt-map-bar').nth(1).boundingBox(), page.locator('.kt-map-ruler').boundingBox()]);
  expect(Math.abs(bar.x + bar.width - (ruler.x + ruler.width))).toBeLessThan(5);
});

test('deleting a file needs two presses and keeps the list open', async ({ page }) => {
  await open(page, { item: KAGUYA });
  await page.locator('summary', { hasText: 'Files in this folder' }).click();
  const files = page.locator('.kt-file');
  await expect(files).toHaveCount(7);
  await files.first().getByRole('button').click();
  await expect(files.first().getByRole('button')).toHaveText('Delete?');
  // Going elsewhere cancels.
  await page.locator('summary', { hasText: 'Files in this folder' }).focus();
  await expect(files.first().getByRole('button', { name: /^Delete OP1/ })).toBeVisible();
  await files.first().getByRole('button').click();
  await files.first().getByRole('button').click();
  await expect(files).toHaveCount(6);
  await expect(page.locator('summary', { hasText: 'Files in this folder' })).toBeFocused();
});

test('the news note goes away for good', async ({ page }) => {
  const errors = await open(page);
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByText('What’s new in KometaThemes 2.2')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Activity' }).click();
  await page.getByRole('tab', { name: 'Library' }).click();
  await expect(page.locator('.kt-row')).toHaveCount(24);
  await expect(page.getByText('What’s new in KometaThemes 2.2')).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const width of [320, 390, 768, 1280]) {
  test(`no horizontal scrolling at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, { item: KAGUYA });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: 'Library' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}
