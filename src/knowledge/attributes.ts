/**
 * Mason Core attributes of common courses that an audit cannot tell us (a course the student only registered for).
 * Codes are the bracket codes Stellic prints ("Literature [ULIT]"). Add only what the catalog states.
 * Source: https://catalog.gmu.edu/mason-core/ (checked 2026-12-07): ENGH 201 is an approved Literature course.
 */
export const KNOWN_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  'ENGH 201': ['ULIT'],
}
