export function seesAllUnits(role) {
  return role === 'central_admin' || role === 'coordinator'
}

export function canManagePlants(role) {
  return role === 'central_admin' || role === 'unit_admin' || role === 'coordinator'
}

export function canSeeUsers(role) {
  return role === 'central_admin' || role === 'unit_admin'
}

export function canSeeAudit(role) {
  return role !== 'coordinator'
}

export function roleHasNoUnit(role) {
  return role === 'central_admin' || role === 'coordinator'
}
