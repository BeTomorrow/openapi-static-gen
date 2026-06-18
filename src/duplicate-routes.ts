import type { ControllerRoute } from './types.js'

export function shouldPreferRoute(
  candidate: ControllerRoute,
  incumbent: ControllerRoute,
  preferredApiVersion?: string,
): boolean {
  if (preferredApiVersion) {
    if (candidate.version === preferredApiVersion && incumbent.version !== preferredApiVersion) {
      return true
    }

    if (incumbent.version === preferredApiVersion && candidate.version !== preferredApiVersion) {
      return false
    }
  }

  if (candidate.version && !incumbent.version) {
    return true
  }

  if (!candidate.version && incumbent.version) {
    return false
  }

  return false
}

function formatRouteHandler(route: ControllerRoute): string {
  return `${route.operationId}${route.version ? ` v${route.version}` : ''}`
}

function formatRouteLabel(route: ControllerRoute): string {
  const versionSuffix = route.version ? ` (API v${route.version})` : ''
  return `${route.operationId}${versionSuffix}`
}

export function duplicateRouteSkipReason(
  skipped: ControllerRoute,
  kept: ControllerRoute,
  preferredApiVersion?: string,
): string {
  if (preferredApiVersion) {
    if (kept.version === preferredApiVersion && skipped.version !== preferredApiVersion) {
      return `kept ${formatRouteLabel(kept)} per preferredApiVersion "${preferredApiVersion}"`
    }

    if (skipped.version === preferredApiVersion && kept.version !== preferredApiVersion) {
      return `replaced ${formatRouteLabel(kept)} with ${formatRouteLabel(skipped)} per preferredApiVersion "${preferredApiVersion}"`
    }
  }

  if (kept.version && !skipped.version) {
    return `kept versioned ${formatRouteLabel(kept)} over unversioned ${formatRouteLabel(skipped)}`
  }

  if (!kept.version && skipped.version) {
    return `kept unversioned ${formatRouteLabel(kept)} over versioned ${formatRouteLabel(skipped)}`
  }

  return `kept ${formatRouteLabel(kept)} (first seen in controller scan order)`
}

export function formatSkippedDuplicateRoute(
  skipped: ControllerRoute,
  kept: ControllerRoute,
  preferredApiVersion?: string,
): string {
  const methodPath = `${skipped.method.toUpperCase()} ${skipped.path}`
  const handler = formatRouteHandler(skipped)
  const reason = duplicateRouteSkipReason(skipped, kept, preferredApiVersion)

  return `${methodPath} (${handler}): duplicate path/method; ${reason}`
}
