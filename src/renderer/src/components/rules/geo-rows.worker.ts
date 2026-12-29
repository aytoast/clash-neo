import { GeoRows, type GeoInput, type GeoOutput } from './geo-rows'

let rows: GeoRows
const send = (message: GeoOutput): void => self.postMessage(message)
self.onmessage = ({ data }: MessageEvent<GeoInput>) => {
  try {
    switch (data.task) {
      case 'load':
        rows = new GeoRows(data.source, data.bytes)
        return
      case 'routes':
        rows.setRoutes(data.rules, data.active)
        return
      case 'query':
        send({ id: data.id, page: rows.query(data.query, data.start) })
        return
      case 'page':
        send({ id: data.id, page: rows.page(data.start) })
    }
  } catch (error) {
    send({ error: String(error) })
  }
}
