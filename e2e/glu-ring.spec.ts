import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

/** Glu 3D resta nel suo cerchio: ogni fotogramma si confronta il suo riquadro con il posto prenotato nell'anello. */

const VERSION = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version
const DEV_USER = '00000000-0000-4000-8000-00000000de00'

// Dipende dalla pagina, non dal modello: bastano un telefono grande e due piccoli (uno col testo grande).
const PHONES = ['Pixel 7', '320×640', '320×640 testo 130%']

test.beforeEach(async ({ browserName, page }, testInfo) => {
  test.skip(browserName !== 'chromium', 'Glu 3D si prova solo su Chromium')
  test.skip(!PHONES.includes(testInfo.project.name), 'misure già coperte')
  await page.route(/open-meteo\.com/, (route) => route.fulfill({ json: { daily: { temperature_2m_max: [31] } } }))
  await page.addInitScript(
    ({ user, version }) => {
      localStorage.setItem(`dev.bere.onboarded.${user}`, 'true')
      localStorage.setItem('bere.seenVersion', version)
      localStorage.setItem('bere.newsRead', version)
      localStorage.setItem('dev.bere.glu3dCheck', JSON.stringify({ result: 'ok', version }))
    },
    { user: DEV_USER, version: VERSION },
  )
  await page.goto('./#/home')
  await expect(page.getByTestId('glu-3d')).toBeVisible()
  await expect(page.getByRole('button', { name: /Ho bevuto/ })).toBeVisible()
})

/** Distanza massima tra Glu e il suo posto, in px. */
const gap = (page: Page) =>
  page.evaluate(() => {
    const a = document.querySelector('.glu-stage-box')!.getBoundingClientRect()
    const b = document.querySelector('.glu-ring-slot')!.getBoundingClientRect()
    return Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top), Math.abs(a.width - b.width))
  })

async function expectInRing(page: Page, why: string) {
  await page.waitForTimeout(400)
  expect(await gap(page), why).toBeLessThanOrEqual(1.5)
}

test('appena aperta la Home', async ({ page }) => {
  await expectInRing(page, 'Glu fuori dal cerchio')
})

test('dopo le bevute (compare «Annulla») e l’annullamento', async ({ page }) => {
  await page.getByRole('button', { name: /Ho bevuto/ }).click()
  await expect(page.getByRole('button', { name: "Annulla l'ultima" })).toBeVisible()
  await expectInRing(page, 'dopo la bevuta')
  await page.locator('.caffeine-tile').click()
  await expectInRing(page, 'dopo il caffè')
  await page.locator('.workout-tile').click()
  await expectInRing(page, 'dopo l’allenamento')
  await page.getByRole('button', { name: "Annulla l'ultima" }).click()
  await expectInRing(page, 'dopo l’annullamento')
})

test('quando il contenuto sopra o sotto cambia altezza', async ({ page }) => {
  for (const [where, px] of [['.home-head', 90], ['.home-tiles', 160], ['.home-head', 0], ['.home-tiles', 0]] as const) {
    await page.evaluate(({ where, px }) => ((document.querySelector(where) as HTMLElement).style.paddingBottom = `${px}px`), { where, px })
    await expectInRing(page, `${where} +${px}px`)
  }
})

test('mentre la pagina scorre, nello stesso fotogramma', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 })
  await expectInRing(page, 'prima di scorrere')
  const worst = await page.evaluate(() => {
    const body = document.querySelector('.shell-body')!
    const glu = document.querySelector('.glu-stage-box')!
    const slot = document.querySelector('.glu-ring-slot')!
    let max = 0
    for (let y = 0; y <= 200; y += 25) {
      body.scrollTop = y
      max = Math.max(max, Math.abs(glu.getBoundingClientRect().top - slot.getBoundingClientRect().top))
    }
    return max
  })
  expect(worst).toBeLessThanOrEqual(1.5)
  // Scorrendo, Glu passa sotto le azioni e non copre la barra.
  for (const s of ['.home-actions .drink', '.tabs a']) {
    const covered = await page.evaluate((s) => {
      const r = document.querySelector(s)!.getBoundingClientRect()
      return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.glu-stage-box')
    }, s)
    expect(covered, s).toBe(false)
  }
})

test('girando il telefono e cambiando misura', async ({ page }) => {
  for (const [width, height] of [[844, 390], [320, 568], [430, 932], [768, 1024]]) {
    await page.setViewportSize({ width, height })
    await expectInRing(page, `${width}×${height}`)
  }
})

test('cambiando scheda in fretta e tornando', async ({ page }) => {
  test.slow() // ogni cambio di scheda col 3D simulato costa circa un secondo
  const tab = (name: string) => page.getByRole('navigation', { name: 'Sezioni' }).getByRole('link', { name }).click()
  for (const pause of [0, 250]) {
    for (const name of ['Storico', 'Oggi', 'Profilo', 'Oggi']) {
      await tab(name)
      await page.waitForTimeout(pause)
    }
    await page.waitForTimeout(900)
    await expectInRing(page, `pausa ${pause} ms`)
  }
  await expect(page.getByTestId('glu-3d')).toHaveCount(1)
})

test('dopo la chat con Glu', async ({ page }) => {
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Glu, chiedi aiuto' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Glu, chiedi aiuto' })).toBeFocused()
  await expectInRing(page, 'chiusa la chat')
})
