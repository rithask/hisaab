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
