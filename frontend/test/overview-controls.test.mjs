import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement as element } from 'react'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createTestServer } from './test-server.mjs'

const vite = await createTestServer()
after(() => vite.close())
const { Segmented, SearchField, DetailAction } = await vite.ssrLoadModule('/src/components/ui.tsx')
const { CategoryList, SpendCalendar } = await vite.ssrLoadModule('/src/components/charts.tsx')

test('each view can be selected and only one is marked active', () => {
  const options = ['All', 'Stocks', 'Funds'].map(label => ({ label, value: label }))
  for (const { value } of options) {
    const html = render(element(Segmented, { value, options, onChange() {} }))
    assert.equal(html.match(/aria-pressed="true"/g)?.length, 1)
    assert.equal(html.match(/aria-pressed="false"/g)?.length, 2)
    const selected = html.split('</button>').find(button => button.includes('aria-pressed="true"'))
    // The sliding highlight must never intercept taps on the options it crosses.
    assert.match(selected, /<span class="[^"]*pointer-events-none\b/)
    assert.ok(selected.endsWith(value + '</span>'))
  }
})

test('search offers a separate clear action only when there is text', () => {
  const field = value => render(element(SearchField, { label: 'Search transactions', value, onChange() {} }))
  assert.match(field(''), /aria-label="Search transactions"/)
  assert.doesNotMatch(field(''), /Clear search/)
  assert.match(field('rent'), /aria-label="Clear search"/)
})

test('secondary actions advertise a dialog and leave the detail out of the overview', () => {
  const html = render(element(DetailAction, { title: 'Bill breakdown' }, 'Example detail'))
  assert.match(html, /aria-haspopup="dialog"/)
  assert.match(html, /Bill breakdown/)
  assert.doesNotMatch(html, /Example detail|<summary/)
})

test('category previews use the full total and restore the full list on Back', () => {
  const items = ['Food', 'Rent', 'Travel'].map((name, i) => ({ name, count: 1, total: [50, 30, 20][i] }))
  const list = url => render(element(MemoryRouter, { initialEntries: [url] }, element(CategoryList, { items, kind: 'expense', limit: 2 })))
  const preview = list('/reports')
  assert.match(preview, /50%/)
  assert.match(preview, /See all categories/)
  assert.doesNotMatch(preview, /Travel|1 more/)
  const all = list('/reports?expenseCategories=1')
  assert.match(all, /Travel/)
  assert.doesNotMatch(all, /See all categories/)
})

test('the monthly calendar exposes leap day and its exact spending', () => {
  const selected = '2024-02-29'
  const html = render(element(SpendCalendar, { month: '2024-02', selected, daily: [{ day: selected, expense: 123.45 }], onSelect() {} }))
  assert.equal(html.match(/<button/g)?.length, 29)
  assert.match(html, /aria-pressed="true" aria-label="29: ₹123.45 spent"/)
})

test('pending save keeps the same button disabled and exposes progress', async () => {
  const { Button, Notice } = await vite.ssrLoadModule('/src/components/ui.tsx')
  const button = render(element(Button, { pending: true, disabled: false }, 'Record payment'))
  assert.match(button, /disabled=""/)
  assert.match(button, /aria-busy="true"/)
  assert.match(button, /Saving…/)
  assert.match(render(element(Notice, null, 'Saved')), /role="status"/)
})

test('meters render the actual amount immediately and clamp the fill to the track', async () => {
  const { Meter } = await vite.ssrLoadModule('/src/components/ui.tsx')
  for (const [pct, scale, tone] of [[-3, 0, 'positive'], [40, 0.4, 'attention'], [75, 0.75, 'negative'], [140, 1, 'negative']]) {
    const html = render(element(Meter, { pct, status: true }))
    assert.ok(html.includes(`scaleX(${scale})`))
    assert.ok(html.includes(`var(--${tone})`))
  }
})

test('period bars keep labels and selection independent of visual scaling', async () => {
  const { PeriodBars } = await vite.ssrLoadModule('/src/components/charts.tsx')
  const items = [{ key: 'a', label: 'Mon', value: 50 }, { key: 'b', label: 'Tue', value: 100 }]
  const html = render(element(PeriodBars, { items, selected: 'a', onSelect() {} }))
  const [first, second] = html.split('</button>')
  assert.match(first, /aria-pressed="true"/)
  assert.match(first, /Mon: ₹50.00 spent/)
  assert.match(first, /scaleY\(0.5\)/)
  assert.match(second, /aria-pressed="false"/)
  assert.match(second, /scaleY\(1\)/)
})

test('a list can skip its entrance without hiding any rows', async () => {
  const { List } = await vite.ssrLoadModule('/src/components/ui.tsx')
  const list = animate => render(element(List, { animate }, element('button', null, 'Entry')))
  assert.match(list(true), /motion-safe:list-enter/)
  assert.doesNotMatch(list(false), /list-enter/)
  assert.match(list(false), /<button>Entry<\/button>/)
})
