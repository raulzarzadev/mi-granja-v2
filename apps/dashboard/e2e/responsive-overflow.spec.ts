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

test('Empadres mantiene el desplazamiento horizontal dentro de la tabla y adapta la navegación', async ({ page }) => {
  await page.setViewportSize({ width: 795, height: 1282 })
  await login(page)
  const nav = page.locator('[data-bottom-navigation] > .tabs-scrollbar-shell')
  await nav.getByRole('tab', { name: /Empadres/i }).click()
  await page.getByTitle('Vista de tabla', { exact: true }).click()
  const table = page.getByRole('table').filter({ hasText: 'Consang.' })
  await expect(table).toBeVisible()
  for (const width of [294, 360, 390, 402, 756, 795, 1024, 1348]) {
    await page.setViewportSize({ width, height: 1087 })
    await expect(nav).toHaveCSS('position', width < 1100 ? 'fixed' : 'sticky')
    if (width < 1100) {
      await table.evaluate((element) => {
        const scroller = element.parentElement!
        scroller.scrollLeft = scroller.scrollWidth
        window.scrollTo(0, document.body.scrollHeight)
      })
      await expect(nav.getByRole('tab', { name: /Historial/i })).toBeInViewport({ ratio: 1 })
      await expect.poll(() => nav.evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return [rect.left, rect.right - innerWidth, rect.bottom - innerHeight, element.scrollWidth - element.clientWidth]
      })).toEqual([0, 0, 0, 0])
      const search = page.locator('[data-dashboard-search]')
      await expect(search).toHaveCSS('position', 'fixed')
      await expect.poll(async () => {
        const bar = await search.boundingBox()
        const navigation = await nav.boundingBox()
        return bar && navigation && Math.round(bar.y + bar.height - navigation.y)
      }).toBe(0)
    }
    if (width < 640) {
      await expect(page.getByRole('group', { name: 'Vistas de empadres' })).toBeVisible()
    }
    const tab = nav.getByRole('tab', { name: /Empadres/i })
    await expect(tab).toBeInViewport({ ratio: 1 })
    await expect.poll(() => page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )).toBe(0)
  }
})
