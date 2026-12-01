import { expect, test } from '@playwright/test'
import { login } from './helpers'

test('dashboard does not create page-level horizontal scroll on a narrow viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 272, height: 638 })
  await login(page)
  await page.getByRole('tab', { name: /animales/i }).click()

  await expect.poll(async () =>
    page.evaluate(() => ({
      document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      body: document.body.scrollWidth - document.body.clientWidth,
    })),
  ).toEqual({ document: 0, body: 0 })
})

test('Empadres adapta la navegación al espacio disponible en tablet', async ({ page }) => {
  await page.setViewportSize({ width: 795, height: 1282 })
  await login(page)
  const nav = page.locator('[data-bottom-navigation] > .tabs-scrollbar-shell')
  await nav.getByRole('tab', { name: /Empadres/i }).click()
  for (const width of [756, 795, 1024, 1348]) {
    await page.setViewportSize({ width, height: 1087 })
    await expect(nav).toHaveCSS('position', width < 1100 ? 'fixed' : 'sticky')
    const tab = nav.getByRole('tab', { name: /Empadres/i })
    await expect(tab).toBeInViewport({ ratio: 1 })
    await expect.poll(() => page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )).toBe(0)
  }
})
