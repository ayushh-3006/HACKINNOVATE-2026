export function resolveLogoDestination({
  isLoaded,
  isSignedIn,
}: {
  isLoaded: boolean;
  isSignedIn: boolean;
}): string | null {
  if (!isLoaded) return null;
  return isSignedIn ? "/dashboard" : "/";
}
