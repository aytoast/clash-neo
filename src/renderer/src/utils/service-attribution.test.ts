import { describe, expect, it } from 'vitest'
import type { GeoSiteCategory } from './geosite'
import { createServiceMatcher } from './service-attribution'

const category = (name: string, value: string, type = 2): GeoSiteCategory => ({
  name,
  entries: [{ type, value, attrs: [] }]
})

describe('Activity service attribution', () => {
  it('identifies Douyin media within overlapping publisher lists without absorbing sibling services', () => {
    for (const domain of [
      'douyin.com',
      'douyinvod.com',
      'douyincdn.com',
      'douyinpic.com',
      'douyinstatic.com',
      'amemv.com',
      'iesdouyin.com'
    ]) {
      const lists = [category('BYTEDANCE', domain), category('DOUYIN', domain)]
      for (const resolve of [
        createServiceMatcher(lists),
        createServiceMatcher([...lists].reverse()),
        createServiceMatcher([])
      ]) {
        expect(resolve('v1.' + domain)).toMatchObject({
          id: 'douyin',
          name: '抖音',
          routable: true
        })
      }
    }
    const resolve = createServiceMatcher([
      category('BYTEDANCE', 'byteimg.com'),
      category('BYTEDANCE', 'snssdk.com'),
      category('TIKTOK', 'tiktok.com')
    ])
    expect(resolve('v5.byteimg.com')?.id).toBe('bytedance')
    expect(resolve('api.snssdk.com')?.id).toBe('bytedance')
    expect(resolve('v5.byteimg.com', 'com.ss.android.ugc.aweme')).toMatchObject({
      id: 'douyin',
      routable: false
    })
    expect(resolve('v5.tiktok.com', 'com.ss.android.ugc.aweme')?.id).toBe('tiktok')
    expect(resolve('douyin.com.invalid')).toBeUndefined()
    expect(resolve('fake-douyinvod.com')).toBeUndefined()
    expect(resolve('cdn.unknown.net', undefined, 'p3.douyinpic.com')).toMatchObject({
      id: 'douyin',
      routable: false
    })
  })
  const match = createServiceMatcher([
    category('CN', 'lilithgames.com'),
    category('OPENAI', 'openai.com'),
    category('GEOLOCATION-!CN', 'example.org'),
    category('CATEGORY-AI-CHAT-!CN', 'example.org'),
    category('GFW', 'example.org'),
    category('FOO', 'needle', 0),
    category('BAR', '^foo.*', 1)
  ])

  it('keeps a service together across domains, browsers and native clients', () => {
    for (const host of [
      'CHATGPT.com.',
      'ws.chatgpt.com',
      'chat.openai.com',
      'cdn.oaistatic.com',
      'files.oaiusercontent.com'
    ]) {
      expect(match(host, 'Chrome.exe')).toMatchObject({
        id: 'chatgpt',
        name: 'ChatGPT',
        routable: true
      })
    }
    expect(match('api.openai.com', 'Code.exe')).toMatchObject({
      id: 'openai-api',
      name: 'OpenAI API'
    })
    expect(match('api.openai.com', 'C:\\Apps\\ChatGPT.exe')).toMatchObject({
      id: 'chatgpt',
      routable: false
    })
    expect(match('openai.com')?.name).toBe('OpenAI')
  })

  it('covers missing or geographic-only entries even when GeoSite is unavailable', () => {
    for (const resolve of [match, createServiceMatcher([])]) {
      for (const host of ['chat.lilith.games', 'track.lilithgames.com', 'lilithgames.com'])
        expect(resolve(host)?.name).toBe('Lilith Games')
      for (const host of ['xiaohongshu.com', 'sns-webpic-qc.xhscdn.com', 'xhslink.com'])
        expect(resolve(host)?.name).toBe('小红书')
    }
  })

  it('uses exact GeoSite domains before suffixes, ignoring keywords and broad lists', () => {
    const resolve = createServiceMatcher([
      category('SPOTIFY', 'scdn.test'),
      category('PLAYER', 'play.scdn.test', 3)
    ])
    expect(resolve('play.scdn.test')?.id).toBe('player')
    expect(resolve('a.play.scdn.test')).toEqual({
      id: 'spotify',
      name: 'Spotify',
      evidence: 'GeoSite · scdn.test',
      routable: true
    })
    expect(match('foo-needle.example.org', 'Chrome')).toBeUndefined()
  })

  it('does not guess from a browser, a substring, an invalid hostname or an IP', () => {
    for (const host of [
      'sync.edge.example',
      'chatgpt.com.evil.test',
      'fakechatgpt.com',
      '.chatgpt.com',
      'bad..chatgpt.com',
      'https://chatgpt.com',
      '127.0.0.1',
      '::1',
      ''
    ])
      expect(match(host, 'chrome.exe')).toBeUndefined()
  })

  it('resolves a brand over its owner, leaving ambiguous services unattributed in either order', () => {
    const sites = [
      category('META', 'instagram.com'),
      category('INSTAGRAM', 'instagram.com'),
      category('FIRST', 'common.example'),
      category('SECOND', 'common.example')
    ]
    for (const order of [sites, [...sites].reverse()]) {
      const resolve = createServiceMatcher(order)
      expect(resolve('www.instagram.com')?.name).toBe('Instagram')
      expect(resolve('common.example')).toBeUndefined()
    }
  })

  it('keeps shared infrastructure out of service routes even with a GeoSite hit', () => {
    const resolve = createServiceMatcher([
      category('AMAZON', 'cloudfront.net'),
      category('GITHUB', 'blob.core.windows.net'),
      category('CATEGORY-CDN-CN', 'cdn.example'),
      category('APP', 'edge.cdn.example', 3)
    ])
    for (const host of ['d123.cloudfront.net', 'files.blob.core.windows.net', 'edge.cdn.example']) {
      expect(resolve(host, 'Chrome')).toBeUndefined()
      expect(resolve(host, 'ChatGPT.exe')).toMatchObject({ id: 'chatgpt', routable: false })
      expect(resolve(host, 'com.xingin.xhs')).toMatchObject({ id: 'xiaohongshu', routable: false })
    }
  })

  it('keeps sniff-only and conflicting destinations out of domain overrides', () => {
    expect(match('198.18.1.1', 'Chrome', 'chatgpt.com')).toMatchObject({
      id: 'chatgpt',
      routable: false
    })
    expect(match('chatgpt.com', 'Chrome', 'youtube.com')?.routable).toBe(false)
    expect(match('chatgpt.com', 'Chrome', 'CHATGPT.COM.')?.routable).toBe(true)
    expect(match('github.com', 'ChatGPT.exe')?.id).toBe('github')
  })
})
