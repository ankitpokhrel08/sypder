// Typed client for the SPYDER FastAPI backend. Mirrors the Pydantic response models.

export interface Health {
  status: string
  version: string
  device: string
  model: string
  threshold: number | null
  target_fpir: number
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`/api${path}`)
  if (!response.ok) {
    throw new Error(`${path} failed with ${response.status}`)
  }
  return response.json() as Promise<T>
}

export const api = {
  health: () => getJson<Health>('/health'),
}
