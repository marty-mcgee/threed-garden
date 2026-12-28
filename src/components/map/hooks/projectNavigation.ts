/** Same-document navigation can leave a Scene without firing beforeunload. */
export function guardProjectNavigation(
  pending: () => boolean,
  allowLeave: () => boolean,
  restoreProject: (projectId: string | null) => void,
) {
  let current = new URL(location.href);
  let state = history.state;
  let approved: string | undefined;
  const navigation = (window as Window & { navigation?: EventTarget }).navigation;
  const remember = () => {
    current = new URL(location.href);
    state = history.state;
  };
  const leavesProject = (url: URL) => url.pathname !== current.pathname
    || url.searchParams.get('projectId') !== current.searchParams.get('projectId')
    || url.searchParams.get('support') !== current.searchParams.get('support');
  const unload = (event: BeforeUnloadEvent) => {
    if (!pending()) return;
    event.preventDefault();
    event.returnValue = '';
  };
  const click = (event: MouseEvent) => {
    const link = (event.target as Element | null)?.closest?.('a[href]');
    if (!(link instanceof HTMLAnchorElement) || link.target === '_blank' || link.hasAttribute('download')
      || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = new URL(link.href);
    if (target.origin !== location.origin || !leavesProject(target) || allowLeave()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const traverse = (event: Event) => {
    const { navigationType, destination } = event as Event & {
      navigationType: string;
      destination: { url: string; sameDocument: boolean };
    };
    if (navigationType !== 'traverse' || !destination.sameDocument || !event.cancelable) return;
    remember();
    approved = undefined;
    if (!leavesProject(new URL(destination.url))) return;
    if (allowLeave()) approved = destination.url;
    else event.preventDefault();
  };
  const pop = (event: PopStateEvent) => {
    const destination = new URL(location.href);
    const allowed = approved === destination.href;
    approved = undefined;
    if (leavesProject(destination)) {
      if (!allowed && !allowLeave()) {
        // Legacy browsers expose the destination only after the entry changed.
        event.stopImmediatePropagation();
        history.pushState(state, '', current.href);
        return;
      }
      if (destination.pathname === current.pathname && !destination.searchParams.has('support')) {
        restoreProject(destination.searchParams.get('projectId'));
      }
    }
    remember();
  };
  window.addEventListener('beforeunload', unload);
  document.addEventListener('click', click, true);
  navigation?.addEventListener('navigate', traverse);
  window.addEventListener('popstate', pop, true);
  return () => {
    window.removeEventListener('beforeunload', unload);
    document.removeEventListener('click', click, true);
    navigation?.removeEventListener('navigate', traverse);
    window.removeEventListener('popstate', pop, true);
  };
}
