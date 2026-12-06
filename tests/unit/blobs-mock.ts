// In-memory stand-in for @netlify/blobs so server routes can be tested end to end.
type Entry = { data: unknown; metadata?: Record<string, unknown> }
export const stores = new Map<string, Map<string, Entry>>()

export function resetStores() {
  stores.clear()
}

function storeFor(name: string) {
  if (!stores.has(name)) stores.set(name, new Map())
  return stores.get(name)!
}

function toArrayBuffer(data: unknown): ArrayBuffer {
  if (data instanceof ArrayBuffer) return data
  if (ArrayBuffer.isView(data)) return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
  return new TextEncoder().encode(String(data)).buffer as ArrayBuffer
}

export const consistencies: string[] = []

export function getStore(opts: { name: string; consistency?: string }) {
  consistencies.push(opts.consistency ?? 'eventual')
  const s = storeFor(opts.name)
  return {
    async get(key: string, o?: { type?: string }) {
      const e = s.get(key)
      if (!e) return null
      if (o?.type === 'json') return JSON.parse(e.data as string)
      if (o?.type === 'arrayBuffer') return toArrayBuffer(e.data)
      return e.data
    },
    async getWithMetadata(key: string, o?: { type?: string }) {
      const e = s.get(key)
      if (!e) return null
      return { data: o?.type === 'arrayBuffer' ? toArrayBuffer(e.data) : e.data, metadata: e.metadata ?? {} }
    },
    async setJSON(key: string, value: unknown) {
      s.set(key, { data: JSON.stringify(value) })
    },
    async set(key: string, value: unknown, o?: { metadata?: Record<string, unknown> }) {
      s.set(key, { data: value, metadata: o?.metadata })
    },
    async delete(key: string) {
      s.delete(key)
    },
    async list() {
      return { blobs: [...s.keys()].map((key) => ({ key, etag: key })) }
    },
  }
}
