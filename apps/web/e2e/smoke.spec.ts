import { test, expect } from '@playwright/test';

/**
 * Phase 1 non-negotiable E2E gate:
 * with VITE_MODEL_ENABLED=false the full household → shock → packet → coordinator
 * loop produces useful output via the domain-kernel fallback path.
 */
test('household → shock → packet → coordinator (model disabled)', async ({ page }) => {
  await page.goto('/');

  // Home: 4 big cards, NO text input
  await expect(page.getByTestId('card-prepare')).toBeVisible();
  await expect(page.getByTestId('card-shock')).toBeVisible();
  await expect(page.getByTestId('card-packet')).toBeVisible();
  await expect(page.getByTestId('card-coord')).toBeVisible();
  expect(await page.locator('input').count()).toBe(0);
  expect(await page.locator('textarea').count()).toBe(0);

  // Prepare: minimal household
  await page.getByTestId('card-prepare').click();
  await page.locator('input').first().fill('HH-TEST-01');
  await page.getByRole('button', { name: /Kaydet|Save/ }).click();
  await expect(page.getByTestId('profile-saved')).toBeVisible();

  // Back to home
  await page.goto('/');

  // Shock: tap phase, expect ActionCard
  await page.getByTestId('card-shock').click();
  await page.getByTestId('phase-during_shaking').click();
  await expect(page.getByTestId('action-card')).toBeVisible();
  await expect(page.getByTestId('why-chosen')).toBeVisible();
  await expect(page.getByTestId('observed-facts')).toBeVisible();
  await expect(page.getByTestId('prior-concerns')).toBeVisible();
  await expect(page.getByTestId('unknowns')).toBeVisible();
  await expect(page.getByTestId('source-refs')).toBeVisible();

  // Shock → packet CTA
  await page.getByTestId('create-packet-cta').click();

  // Packet: bump injured so priority > monitor
  await page.getByTestId('people-injured').fill('1');
  await page.getByTestId('packet-hazard-gas').click();

  // Create packet (download the JSON via export)
  await page.getByTestId('create-packet').click();
  await expect(page.getByTestId('latest-packet')).toBeVisible();

  // Grab JSON from displayed <pre>
  const jsonText = await page.locator('[data-testid="latest-packet"] pre').textContent();
  expect(jsonText, 'packet json rendered').not.toBeNull();

  // Coordinator: paste the packet
  await page.goto('/#/coordinator');
  await page.getByTestId('coord-import-textarea').fill(jsonText ?? '');
  await page.getByTestId('coord-import-button').click();

  // See it prioritized
  const row = page.getByTestId('coord-row').first();
  await expect(row).toBeVisible();
  const urgency = await row.getAttribute('data-urgency');
  expect(['urgent', 'act_now']).toContain(urgency);
});
