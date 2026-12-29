import { expect, it } from 'vitest'
import { redactError } from './redact-error'

it('removes profile credentials before the notification can display or copy them', () => {
  expect(
    redactError('Download failed https://user:pwd@host/path/key?token=private\nHTTP://host/key')
  ).toBe('Download failed [URL]\n[URL]')
  expect(redactError('token=private&retry=true')).toBe('token=[redacted]&retry=true')
  expect(redactError('Subscription request returned 404')).toBe('Subscription request returned 404')
})
