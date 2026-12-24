/**
 * Trying again won't help: bad input, no allowance left, or a rejected key.
 * Every other error in a job is treated as temporary and retried by the queue.
 */
export class PermanentError extends Error {}
