// App-wide switch for public signup and Admin-created accounts.
// Shared by the UI and every App-owned account creation boundary.
export const registrationEnabled: boolean = true;
export const registrationPausedMessage = 'New account registration is temporarily unavailable. Please check back later. Existing users can still sign in.';

export class RegistrationPaused extends Error {
  constructor() {
    super(registrationPausedMessage);
    this.name = 'RegistrationPaused';
  }
}

export function assertRegistrationEnabled() {
  if (!registrationEnabled) throw new RegistrationPaused();
}
