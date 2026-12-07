/**
 * Mason Core attributes of common courses that an audit cannot tell us (a course the student only registered for).
 * Codes are the bracket codes Stellic prints ("Literature [ULIT]"). Add only what the catalog states.
 * Sources:
 *  - https://catalog.gmu.edu/mason-core/ (checked 2026-12-07): ENGH 201 [ULIT], MUSI 301 [UFA]
 *  - https://catalog.gmu.edu/archives/2025-2026/courses/cos/ (checked 2026-12-07): COS 301 [UNSO]
 *  - https://catalog.gmu.edu/colleges-schools/science/computational-data-sciences/computational-data-sciences-bs/: CDS 302 [UWIM]
 */
export const KNOWN_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  'CDS 302': ['UWIM'],
  'COS 301': ['UNSO'],
  'ENGH 201': ['ULIT'],
  'MUSI 301': ['UFA'],
}
