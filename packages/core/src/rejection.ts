// An expected, user-facing refusal. `reason` is a stable code clients can localize.
export class Rejection extends Error {
  constructor(
    readonly reason: string,
    message: string = reason,
    // Set when retrying the same start will not change the outcome (signed out, incompatible CLI).
    readonly permanent = false
  ) {
    super(message)
    this.name = 'Rejection'
  }
}
