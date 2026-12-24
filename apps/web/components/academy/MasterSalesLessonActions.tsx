'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function MasterSalesLessonActions({
  lessonId,
  initialCompleted,
}: {
  lessonId: string
  initialCompleted: boolean
}) {
  const router = useRouter()
  const [completed, setCompleted] = useState(initialCompleted)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function markComplete() {
    if (completed || saving) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/lessons/${lessonId}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ watchTimeSeconds: 0, completed: true }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(data.error ?? 'Could not mark complete')
      }
      setCompleted(true)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark complete')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mss-complete">
      <button type="button" className="mss-btn" onClick={markComplete} disabled={completed || saving}>
        {completed ? 'Completed' : saving ? 'Saving' : 'Mark complete'}
      </button>
      {error ? <p className="mss-error" role="alert">{error}</p> : null}
    </div>
  )
}
