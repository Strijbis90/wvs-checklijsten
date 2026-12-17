export function StatusBadge({ active }) {
  return <span className={active ? 'badge on' : 'badge off'}>{active ? 'Actief' : 'Inactief'}</span>
}
