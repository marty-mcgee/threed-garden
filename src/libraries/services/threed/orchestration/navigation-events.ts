// Client-only intent/status bridge. No action-completion event or persistence is emitted.
export const NAVIGATION_REQUEST = 'threed-character-navigation-request';
export const NAVIGATION_STATUS = 'threed-character-navigation-status';
export type NavigationRequest = {
  actorMarkerId: string;
  requestId: string;
  targetMarkerId: string;
  command: 'walk' | 'run' | 'stop' | 'teleport';
  /** Only a Run immediately followed by a contact kick requests a striking position. */
  kickingFoot?: 'left-foot' | 'right-foot' | 'either';
  /** The mapped contact clip supplies the ready pose if the shared ball is busy. */
  kickAnimation?: string;
  /** Scoped Stop leaves a newer manual/navigation request alone. */
  cancelRequestId?: string;
};
