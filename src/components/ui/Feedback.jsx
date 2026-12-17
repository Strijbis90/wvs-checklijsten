export function Feedback({ error, notice }) {
  if (!error && !notice) return null
  return (
    <p role={error ? 'alert' : 'status'} className={error ? 'message error' : 'message ok'}>
      {error || notice}
    </p>
  )
}
