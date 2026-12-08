const DEFAULT_API_BASE_URL = 'https://dummyjson.com'

function resolveBaseUrl(rawValue) {
  if (!rawValue) return DEFAULT_API_BASE_URL

  const match = String(rawValue).trim().match(/https?:\/\/[^\s)\]]+/i)
  if (!match) return DEFAULT_API_BASE_URL

  return match[0].replace(/\/$/, '')
}

export const BASE_URL = resolveBaseUrl(import.meta.env.VITE_API_BASE_URL)

export async function request(path, { method = 'GET', body, token, signal } = {}) {
  const headers = {}

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  })

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const message =
      data?.message || `Permintaan ke server gagal (${response.status}).`
    throw new Error(message)
  }

  return data
}
