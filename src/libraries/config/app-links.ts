// Shared demo destination for Home, Learn and Dashboard.
// Opens the existing public Garden Project in the App workspace.
export const APP_DEMO_HREF: `/${string}` = '/dashboard/scene?projectId=20&view=design';

export const FIRST_PROJECT_INTENT = 'first-project';
export const FIRST_PROJECT_START_HREF = `/dashboard?start=${FIRST_PROJECT_INTENT}` as const;
export const FIRST_PROJECT_SIGN_UP_HREF = `/auth/sign-up?from=${FIRST_PROJECT_INTENT}` as const;
export const FIRST_PROJECT_SIGN_IN_HREF = `/auth/sign-in?from=${FIRST_PROJECT_INTENT}` as const;
export const FIRST_PROJECT_WALKTHROUGH_HREF = '/learn/first-project#walkthrough';
export const FIRST_PROJECT_VIDEO_POSTER = '/learn/videos/first-project-experience.webp';
