import { expect, test } from '@playwright/test'

test('la fecha de gestación y el macho caben en el modal estrecho', async ({ page }) => {
  await page.setViewportSize({ width: 282, height: 640 })
  await page.goto('/ui-showcase')
  const trigger = page.getByText('Alta simple de animal', { exact: true })
  await trigger.evaluate((button) => button.closest('details')?.setAttribute('open', ''))
  await expect(async () => {
    await trigger.click({ timeout: 1000 })
    await expect(page.getByRole('dialog', { name: 'Registrar Nuevo Animal' })).toBeVisible({
      timeout: 1500,
    })
  }).toPass({ timeout: 20000 })
  const dialog = page.getByRole('dialog', { name: 'Registrar Nuevo Animal' })
  const birth = dialog.locator('[data-field="birthDate"]')
  await birth.getByText('Año', { exact: true }).click()
  await birth.getByText('2005', { exact: true }).click()
  await dialog.getByRole('combobox', { name: /Etapa o condición/ }).click()
  await page.getByRole('option', { name: /Gestante/ }).click()
  const date = dialog.locator('[data-field="pregnantAt"]')
  for (const width of [272, 282, 320, 390, 768]) {
    await page.setViewportSize({ width, height: 640 })
    for (const label of ['Mes', 'Año', 'Día']) {
      const toggle = date.getByText(label, { exact: true })
      await toggle.click()
      if (label === 'Año') await expect(date.getByText('2005', { exact: true })).toBeVisible()
      if (label === 'Día') await expect(date.getByText('15', { exact: true })).toBeVisible()
      if (label === 'Mes') await expect(date.getByText('Dic', { exact: true })).toBeVisible()
      await expect.poll(() => date.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
      const fits = await dialog.getByPlaceholder('Buscar macho...').evaluate((input) => {
        const rect = input.getBoundingClientRect()
        const bounds = input.closest('form')!.getBoundingClientRect()
        return rect.right <= bounds.right + 1 && rect.left >= bounds.left - 1
      })
      expect(fits).toBe(true)
      await date.getByText('Fecha de gestación').click()
    }
  }
})
