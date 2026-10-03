/**
 * Join class names, dropping anything falsy.
 *
 * NativeWind merges `className` and `style`, so primitives pass their own
 * classes through here and let a caller append theirs via `className`.
 */
export function cx(
  ...parts: Array<string | false | null | undefined>
): string {
  return parts.filter(Boolean).join(" ");
}

export default cx;