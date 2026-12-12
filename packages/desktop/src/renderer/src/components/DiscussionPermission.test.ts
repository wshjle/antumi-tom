import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { DiscussionPermission } from './DiscussionPermission'

it('shows the default discussion mode and the selected permission even when switching is disabled', () => {
  const props = { agent: 'codex' as const, model: undefined, disabled: false, onChange() {} }
  const render = (value?: 'ask' | 'bypass', disabled = false) =>
    renderToStaticMarkup(createElement(DiscussionPermission, { ...props, value, disabled }))
  expect(render()).toContain('权限模式：只读')
  expect(render('ask')).toContain('权限模式：逐项确认')
  expect(render('bypass', true)).toMatch(/<button(?=[^>]*disabled)[^>]*aria-label="权限模式：全部放行"/)
})
