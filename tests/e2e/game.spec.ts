import { devices, expect, test, type Page } from '@playwright/test';

interface Snap {
  match: { phase: string; tick: number; aliveCount: number };
  players: { id: string; isHuman: boolean; x: number; y: number; alive: boolean; dashCooldown: number }[];
}

type DebugWindow = Window & { __BUMP_ROYALE__?: { snapshot: () => unknown } };
const snapshot = (page: Page) =>
  page.evaluate(() => (window as DebugWindow).__BUMP_ROYALE__!.snapshot() as Snap);
const me = async (page: Page) => (await snapshot(page)).players.find((p) => p.isHuman)!;
const appState = (page: Page) =>
  page.evaluate(() => document.querySelector('.app')?.getAttribute('data-state'));

async function waitForState(page: Page, state: string, timeout = 20_000): Promise<void> {
  await expect.poll(() => appState(page), { timeout }).toBe(state);
}

/** Walk away from the arena centre until knocked out (real input, no cheats). */
async function walkOffEdge(page: Page): Promise<void> {
  const deadline = Date.now() + 30_000;
  let held: string[] = [];
  while (Date.now() < deadline) {
    const p = await me(page);
    if (!p.alive) break;
    const keys = [p.x >= 0 ? 'KeyD' : 'KeyA', p.y >= 0 ? 'KeyS' : 'KeyW'];
    for (const k of held) if (!keys.includes(k)) await page.keyboard.up(k);
    for (const k of keys) if (!held.includes(k)) await page.keyboard.down(k);
    held = keys;
    await page.waitForTimeout(150);
  }
  for (const k of held) await page.keyboard.up(k);
  await expect(page.getByTestId('eliminated-overlay')).toBeVisible();
}

test.describe('desktop', () => {
  test('full flow: menu → character → battle → move/dash → result → replay → menu', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    // 1–2. Open site, main menu
    await page.goto('/?debug=1');
    await expect(page.getByTestId('main-menu')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Bump Royale' })).toBeVisible();

    // 3. Choose a character
    await page.getByTestId('menu-characters').click();
    await expect(page.getByTestId('character-select')).toBeVisible();
    await page.getByTestId('char-fox').click();
    await expect(page.getByTestId('char-fox')).toHaveAttribute('aria-selected', 'true');

    // 4. Start a battle
    await page.getByTestId('start-battle').click();
    await expect(page.getByTestId('game-view')).toBeVisible();
    await waitForState(page, 'PLAYING');
    const snap0 = await snapshot(page);
    expect(snap0.players).toHaveLength(8);
    expect(snap0.match.phase).toBe('playing');

    // 5–6. Move and dash: the real game state changes
    const before = await me(page);
    // Head toward the arena centre on both axes so the dash stays on the island.
    const dirs = [before.x >= 0 ? 'KeyA' : 'KeyD', before.y >= 0 ? 'KeyW' : 'KeyS'];
    for (const d of dirs) await page.keyboard.down(d);
    await page.waitForTimeout(100);
    await page.keyboard.press('Space');
    await expect(page.getByTestId('cd-dash')).toHaveAttribute('data-ready', 'false', { timeout: 2000 });
    await page.waitForTimeout(100);
    for (const d of dirs) await page.keyboard.up(d);
    const after = await me(page);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(40);
    expect(after.dashCooldown).toBeGreaterThan(0);
    expect((await snapshot(page)).match.tick).toBeGreaterThan(snap0.match.tick);

    // 7–8. Finish the match → results
    await walkOffEdge(page);
    await page.getByTestId('skip-results').click();
    await expect(page.getByTestId('result-screen')).toBeVisible();
    await expect(page.getByTestId('result-place')).toContainText('#');
    await expect(page.getByTestId('result-title')).toBeVisible();

    // 9. Play again (R key)
    await page.keyboard.press('KeyR');
    await expect(page.getByTestId('game-view')).toBeVisible();
    await waitForState(page, 'PLAYING');

    // Pause + 10. return to main menu
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await waitForState(page, 'PAUSED');
    await page.getByTestId('quit').click();
    await expect(page.getByTestId('main-menu')).toBeVisible();

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('local records persist after a refresh', async ({ page }) => {
    await page.goto('/?debug=1');
    await page.getByTestId('quick-play').click();
    await waitForState(page, 'PLAYING');
    await walkOffEdge(page);
    await page.getByTestId('skip-results').click();
    await expect(page.getByTestId('result-screen')).toBeVisible();
    await page.getByTestId('to-lobby').click();
    await page.reload();
    await page.getByTestId('menu-stats').click();
    await expect(page.getByTestId('stats-screen')).toBeVisible();
    await expect(page.getByTestId('stat-Matches played')).toHaveText('1');
  });

  test('campaign: stage 1 plays, shows its goals and keeps stage 2 locked until cleared', async ({
    page,
  }) => {
    await page.goto('/?debug=1');
    await page.getByTestId('menu-campaign').click();
    await expect(page.getByTestId('campaign')).toBeVisible();
    await expect(page.getByTestId('campaign-progress')).toContainText('0 / 36');
    await page.getByTestId('stage-2').click();
    await expect(page.getByTestId('stage-locked')).toBeVisible();
    await page.getByTestId('stage-1').click();
    await page.getByTestId('stage-start').click();
    await waitForState(page, 'PLAYING');
    await walkOffEdge(page);
    await page.getByTestId('skip-results').click();
    await expect(page.getByTestId('campaign-result')).toBeVisible();
    await expect(page.getByTestId('next-stage')).toHaveCount(0); // walked off: not cleared
    await page.getByTestId('to-campaign').click();
    await expect(page.getByTestId('campaign')).toBeVisible();
  });

  test('closing the page right after a knock-out still saves the match', async ({ page }) => {
    await page.goto('/?debug=1');
    await page.getByTestId('quick-play').click();
    await waitForState(page, 'PLAYING');
    await walkOffEdge(page);
    // No "See results": the player just closes / reloads the tab while the bots keep fighting.
    await page.reload();
    await page.getByTestId('menu-stats').click();
    await expect(page.getByTestId('stats-screen')).toBeVisible();
    await expect(page.getByTestId('stat-Matches played')).toHaveText('1');
  });

  test('language switch (繁中/日本語/한국어) and back, persisted', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('lang-switch').selectOption('zh-TW');
    await expect(page.getByRole('heading', { name: '全民碰碰大亂鬥' })).toBeVisible();
    await expect(page.getByTestId('quick-play')).toContainText('快速開戰');
    await page.reload();
    await expect(page.getByTestId('quick-play')).toContainText('快速開戰');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW');
    await page.getByTestId('lang-switch').selectOption('ja');
    await expect(page.getByTestId('quick-play')).toContainText('クイックプレイ');
    await page.getByTestId('lang-switch').selectOption('ko');
    await expect(page.getByTestId('quick-play')).toContainText('빠른 대전');
    await page.getByTestId('lang-switch').selectOption('en');
    await expect(page.getByTestId('quick-play')).toContainText('Quick Play');
  });

  test('custom battle and daily challenge screens start real matches', async ({ page }) => {
    await page.goto('/?debug=1');
    await page.getByTestId('menu-custom').click();
    await page.getByTestId('bot-slider').fill('3');
    await expect(page.getByTestId('bot-count')).toHaveText('3');
    await page.getByTestId('map-select').getByRole('radio', { name: 'Frozen Lake' }).click();
    await page.getByTestId('custom-start').click();
    await waitForState(page, 'PLAYING');
    expect((await snapshot(page)).players).toHaveLength(4);
    await page.keyboard.press('Escape');
    await page.getByTestId('quit').click();
    await page.getByTestId('menu-daily').click();
    await expect(page.getByTestId('daily-challenge')).toBeVisible();
    await page.getByTestId('daily-start').click();
    await waitForState(page, 'PLAYING');
  });

  test('production build ships a Content-Security-Policy', async ({ page }) => {
    await page.goto('/');
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain("default-src 'self'");
    expect(csp).not.toContain('unsafe-eval');
  });
});

test.describe('mobile', () => {
  const { defaultBrowserType: _ignored, ...pixel } = devices['Pixel 7'];
  test.use({ ...pixel });

  test('portrait layout fits and touch controls work', async ({ page }) => {
    await page.goto('/?debug=1');
    await expect(page.getByTestId('main-menu')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    // Controlled scenario for the touch checks: one easy bot on Grass Island.
    await page.evaluate(() =>
      localStorage.setItem(
        'bump-royale:save',
        JSON.stringify({
          version: 2,
          custom: {
            botCount: 1,
            difficulty: 'easy',
            mapId: 'grass',
            duration: 90,
            itemsEnabled: false,
            shrinkSpeed: 'slow',
          },
        }),
      ),
    );
    await page.reload();
    await page.getByTestId('menu-custom').tap();
    await page.getByTestId('custom-start').tap();
    await waitForState(page, 'PLAYING');
    await expect(page.getByTestId('touch-stick')).toBeVisible();
    await expect(page.getByTestId('touch-dash')).toBeVisible();

    // Drag the virtual joystick with real touch events (multi-touch capable pointer events).
    const box = (await page.getByTestId('touch-stick').boundingBox())!;
    const sx = box.x + box.width * 0.4;
    const sy = box.y + box.height * 0.6;
    const dash = (await page.getByTestId('touch-dash').boundingBox())!;
    const before = await me(page);
    // Unit vector toward the arena centre (keeps the player on the island).
    const len = Math.hypot(before.x, before.y) || 1;
    const tx = -before.x / len;
    const ty = -before.y / len;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: sx, y: sy, id: 1 }],
    });
    for (let i = 1; i <= 5; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: sx + tx * i * 10, y: sy + ty * i * 10, id: 1 }],
      });
    }
    await page.waitForTimeout(150);
    // Second finger taps Dash while the first is still holding the stick (multi-touch).
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: sx + tx * 50, y: sy + ty * 50, id: 1 },
        { x: dash.x + dash.width / 2, y: dash.y + dash.height / 2, id: 2 },
      ],
    });
    // The Dash button switches to its cooldown state as soon as the dash fires.
    await expect(page.getByTestId('touch-dash')).not.toHaveClass(/ready/, { timeout: 1500 });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const after = await me(page);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(30);

    // Releasing the stick resets it (no runaway character): the knob disappears.
    await expect(page.locator('.stick-knob')).toHaveCount(0);
    await expect(page.locator('.stick-hint')).toBeVisible();
  });

  test('landscape phone layout shows the whole arena and HUD', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/?debug=1');
    await page.getByTestId('quick-play').tap();
    await waitForState(page, 'PLAYING');
    await expect(page.getByTestId('hud-timer')).toBeInViewport();
    await expect(page.getByTestId('touch-dash')).toBeInViewport();
    await expect(page.getByTestId('touch-stick')).toBeInViewport();
  });
});
