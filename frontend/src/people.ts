import type { Person } from './api'

// Preserve existing participants when editing a payment, including archived people.
export function splitParticipants(people: Person[], savedIds: number[] = []) {
  return people.filter(person => !person.archived || savedIds.includes(person.id))
}

// Editing an old payment can reopen a balance after someone was archived.
export function showInBalances(person: Person) {
  return !person.archived || person.outstanding !== 0
}
